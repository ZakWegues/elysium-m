package expo.modules.audioaovivo

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.Icon
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject

/**
 * 13/12 — o ao vivo em segundo plano (o dono: "quero que esse modo ao vivo possa se manter em
 * segundo plano mas ficar na Hyper Island enquanto isso, comigo podendo silenciar, desligar ou
 * pausar… um preview de texto muito funcional ao abrir a ilha, arrastando pra baixo pra terminar
 * de ler").
 *
 * A sessão mora neste serviço em primeiro plano (tipo microfone): sair do app ou apagar a tela não
 * corta mais o microfone. A notificação do serviço É a ilha:
 *  - fechada: o planeta e "Ao vivo" com o tempo correndo;
 *  - aberta: a última fala e os botões Silenciar, Pausar e Desligar;
 *  - puxada para baixo: a conversa inteira das últimas falas (BigText).
 * No modo "auto" da ilha vai o JSON da Xiaomi (`miui.focus.param`) e o pedido de Live Update.
 */
class AoVivoServico : Service() {
  companion object {
    const val INICIAR = "expo.modules.audioaovivo.INICIAR"
    const val MUDO = "expo.modules.audioaovivo.MUDO"
    const val PAUSA = "expo.modules.audioaovivo.PAUSA"
    const val PARAR = "expo.modules.audioaovivo.PARAR"
    private const val CANAL = "elysium_ao_vivo"
    private const val NUMERO = 7290

    @Volatile var sessao: Sessao? = null
    /** O módulo escuta (estado, fala, controle) e repassa ao JS. */
    @Volatile var ouvinte: ((evento: String, dados: Map<String, Any?>) -> Unit)? = null

    /** O planeta da logo, pequeno (a figura da ilha e da notificação). */
    fun planeta(t: Int = 96): Bitmap {
      val b = Bitmap.createBitmap(t, t, Bitmap.Config.ARGB_8888)
      val c = Canvas(b)
      val meio = t / 2f
      val r = t * 0.3f
      val anel = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = t * 0.035f; color = Color.parseColor("#F3D58F"); strokeCap = Paint.Cap.ROUND }
      val oval = RectF(meio - t * 0.46f, meio - t * 0.075f, meio + t * 0.46f, meio + t * 0.075f)
      c.save(); c.rotate(18f, meio, meio); c.drawArc(oval, 180f, 180f, false, anel); c.restore()
      val corpo = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = RadialGradient(meio - r * 0.35f, meio - r * 0.45f, r * 1.5f,
          intArrayOf(Color.parseColor("#F7ECD2"), Color.parseColor("#DCB77A"), Color.parseColor("#AD7A30")), floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)
      }
      c.drawCircle(meio, meio, r, corpo)
      c.save(); c.rotate(18f, meio, meio); c.drawArc(oval, 0f, 180f, false, anel); c.restore()
      return b
    }
  }

  private val principal = Handler(Looper.getMainLooper())
  private var inicio = 0L
  private var modoIlha = "auto"
  private var estado = "conectando"
  private val falas = ArrayDeque<Pair<String, String>>()
  private var parcialEu = ""
  private var parcialEla = ""
  private var ultimaNotificacao = 0L
  private var notificacaoPendente = false

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      INICIAR -> iniciar(intent)
      MUDO -> sessao?.let { it.mudo = !it.mudo; avisarControle(); notificar(true) }
      PAUSA -> sessao?.let { it.pausar(!it.pausada); avisarControle(); notificar(true) }
      PARAR -> { val s = sessao; sessao = null; s?.parar(); encerrar() }
    }
    return START_NOT_STICKY
  }

  private fun iniciar(i: Intent) {
    val velha = sessao
    sessao = null
    velha?.parar()
    inicio = System.currentTimeMillis()
    modoIlha = i.getStringExtra("modoIlha") ?: "auto"
    estado = "conectando"
    falas.clear(); parcialEu = ""; parcialEla = ""
    val n = montar()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(NUMERO, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
    else startForeground(NUMERO, n)
    val audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
    // Os avisos de uma sessão velha (trocada por outra) não podem derrubar a nova.
    lateinit var nova: Sessao
    val minha = { sessao === nova || sessao == null }
    nova = Sessao(audio, i.getStringExtra("chave") ?: "", i.getStringExtra("modelo") ?: "", i.getStringExtra("sistema") ?: "", i.getStringExtra("voz") ?: "Kore", i.getStringExtra("ferramentas") ?: "",
      aoEstado = { e, detalhe ->
        principal.post {
          if (!minha()) return@post
          if (e != "fim") estado = e
          ouvinte?.invoke("estado", mapOf("estado" to e, "detalhe" to detalhe))
          if (e == "fim" || e == "erro") { if (e == "erro") estado = "erro"; encerrar() } else notificar(true)
        }
      },
      aoFalar = { quem, texto, fim ->
        principal.post {
          if (sessao !== nova) return@post
          ouvinte?.invoke("fala", mapOf("quem" to quem, "texto" to texto, "fim" to fim))
          if (quem == "eu") { parcialEu = if (fim) "" else texto } else { parcialEla = if (fim) "" else texto }
          if (fim && texto.isNotBlank()) { falas.addLast(quem to texto.trim()); while (falas.size > 12) falas.removeFirst() }
          notificar(fim)
        }
      },
      aoPedir = { pedidos -> principal.post { if (sessao === nova) ouvinte?.invoke("pedido", mapOf("pedidos" to pedidos)) } },
    )
    sessao = nova
    nova.iniciar()
  }

  private fun avisarControle() {
    val s = sessao ?: return
    ouvinte?.invoke("controle", mapOf("mudo" to s.mudo, "pausado" to s.pausada))
  }

  private fun encerrar() {
    principal.removeCallbacksAndMessages(null)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE) else @Suppress("DEPRECATION") stopForeground(true)
    stopSelf()
  }

  override fun onDestroy() {
    sessao?.parar(); sessao = null
    super.onDestroy()
  }

  /** No máximo 2× por segundo (a transcrição chega em pedacinhos). */
  private fun notificar(agora: Boolean) {
    val falta = 500 - (System.currentTimeMillis() - ultimaNotificacao)
    if (!agora && falta > 0) {
      if (!notificacaoPendente) { notificacaoPendente = true; principal.postDelayed({ notificacaoPendente = false; notificar(true) }, falta) }
      return
    }
    ultimaNotificacao = System.currentTimeMillis()
    if (sessao == null) return
    runCatching { getSystemService(NotificationManager::class.java).notify(NUMERO, montar()) }
  }

  private fun linhaDoEstado(): String {
    val s = sessao
    return when {
      s?.pausada == true -> "Pausado"
      s?.mudo == true -> "Microfone mudo"
      estado == "falando" -> "Ely falando · pode falar por cima"
      estado == "retomando" -> "Reconectando…"
      estado == "conectando" -> "Ligando…"
      else -> "Ouvindo · pode falar"
    }
  }

  private fun conversa(): String {
    val linhas = falas.map { (q, t) -> "${if (q == "eu") "Você" else "Ely"}: $t" }.toMutableList()
    if (parcialEu.isNotBlank()) linhas.add("Você: $parcialEu…")
    if (parcialEla.isNotBlank()) linhas.add("Ely: $parcialEla…")
    return linhas.takeLast(10).joinToString("\n")
  }

  private fun acao(acao: String, rotulo: String, icone: Int): Notification.Action {
    val pi = PendingIntent.getService(this, acao.hashCode(), Intent(this, AoVivoServico::class.java).setAction(acao), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    return Notification.Action.Builder(Icon.createWithResource(this, icone), rotulo, pi).build()
  }

  private fun montar(): Notification {
    val nm = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CANAL) == null) {
      nm.createNotificationChannel(NotificationChannel(CANAL, "Ely ao vivo", NotificationManager.IMPORTANCE_DEFAULT).apply {
        setSound(null, null); enableVibration(false); setShowBadge(false)
        description = "A conversa ao vivo em segundo plano (aparece na Hyper Island)."
      })
    }
    val icone = resources.getIdentifier("elysium_ilha", "drawable", packageName).takeIf { it != 0 } ?: android.R.drawable.ic_btn_speak_now
    val s = sessao
    val linha = linhaDoEstado()
    val ultima = parcialEla.ifBlank { parcialEu.ifBlank { falas.lastOrNull()?.let { (q, t) -> "${if (q == "eu") "Você" else "Ely"}: $t" } ?: linha } }
    val conversa = conversa()
    val abrir = PendingIntent.getActivity(this, NUMERO, Intent(Intent.ACTION_VIEW, Uri.parse("elysium://chat")).setPackage(packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val acoes = listOf(
      "mudo" to acao(MUDO, if (s?.mudo == true) "Ativar mic" else "Silenciar", android.R.drawable.ic_lock_silent_mode),
      "pausa" to acao(PAUSA, if (s?.pausada == true) "Continuar" else "Pausar", android.R.drawable.ic_media_pause),
      "parar" to acao(PARAR, "Desligar", android.R.drawable.ic_menu_close_clear_cancel),
    )
    val b = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CANAL) else @Suppress("DEPRECATION") Notification.Builder(this))
      .setSmallIcon(icone)
      .setLargeIcon(planeta())
      .setColor(Color.parseColor("#C9A25B"))
      .setContentTitle("Ely ao vivo · $linha")
      .setContentText(ultima)
      .setStyle(Notification.BigTextStyle().bigText(if (conversa.isBlank()) linha else conversa).setSummaryText(linha))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setWhen(inicio).setShowWhen(true).setUsesChronometer(true)
      .setCategory(Notification.CATEGORY_CALL)
      .setContentIntent(abrir)
    acoes.forEach { b.addAction(it.second) }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)

    if (modoIlha == "auto") {
      val extras = Bundle()
      extras.putBoolean("android.requestPromotedOngoing", true)
      chamar(b, "setRequestPromotedOngoing", true)
      chamar(b, "setShortCriticalText", if (s?.pausada == true) "Pausa" else "Ao vivo")
      extras.putString("miui.focus.param", foco(linha, ultima))
      extras.putBundle("miui.focus.pics", Bundle().apply { putParcelable("miui.focus.pic_ely", Icon.createWithBitmap(planeta())) })
      extras.putBundle("miui.focus.actions", Bundle().apply { acoes.forEach { (chave, a) -> putParcelable("miui.focus.action_$chave", a) } })
      b.addExtras(extras)
    }
    return b.build()
  }

  /** O JSON da ilha da Xiaomi (o mesmo protocolo de `src/lib/ilha.ts`): tempo correndo e dois botões. */
  private fun foco(linha: String, ultima: String): String {
    val agora = System.currentTimeMillis()
    val pic = JSONObject().put("type", 1).put("pic", "miui.focus.pic_ely")
    val grande = JSONObject()
      .put("imageTextInfoLeft", JSONObject().put("type", 1).put("picInfo", pic).put("textInfo", JSONObject().put("title", if (sessao?.pausada == true) "Pausado" else "Ao vivo")))
      .put("sameWidthDigitInfo", JSONObject().put("timerInfo", JSONObject().put("timerType", 1).put("timerWhen", inicio).put("timerTotal", inicio).put("timerSystemCurrent", agora)))
    val param = JSONObject()
      .put("protocol", 1).put("business", "ao_vivo").put("updatable", true)
      .put("ticker", "Ely ao vivo · $linha".take(40))
      .put("enableFloat", false).put("timeout", 720)
      .put("param_island", JSONObject().put("islandProperty", 1).put("bigIslandArea", grande).put("smallIslandArea", JSONObject().put("picInfo", pic)))
      .put("baseInfo", JSONObject().put("type", 2).put("title", "Ely ao vivo · $linha").put("content", ultima.take(160)))
      .put("actions", JSONArray()
        .put(JSONObject().put("type", 2).put("action", "miui.focus.action_mudo").put("actionTitle", if (sessao?.mudo == true) "Ativar mic" else "Silenciar").put("actionIntentType", 3))
        .put(JSONObject().put("type", 2).put("action", "miui.focus.action_parar").put("actionTitle", "Desligar").put("actionIntentType", 3)))
    return JSONObject().put("param_v2", param).toString()
  }

  /** Chama um método do Builder que só existe no Android 16+ (compila em qualquer SDK). */
  private fun chamar(b: Notification.Builder, metodo: String, valor: Any) {
    runCatching {
      val tipo = if (valor is Boolean) Boolean::class.javaPrimitiveType else CharSequence::class.java
      b.javaClass.getMethod(metodo, tipo).invoke(b, valor)
    }
  }
}
