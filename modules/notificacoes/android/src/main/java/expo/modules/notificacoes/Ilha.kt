package expo.modules.notificacoes

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import org.json.JSONArray
import org.json.JSONObject

/**
 * 07/12 — a Hyper Island da HyperOS (o dono: "mais integração do ELYSIUM com a Hyper Island, parceira
 * dos outros aplicativos"). Uma notificação viva por assunto (a Ely trabalhando, um timer, um
 * lembrete chegando, um arquivo indo/vindo), em três modos — escolhidos nos Ajustes para testar:
 *
 *  - "auto": a ilha nativa da Xiaomi (`miui.focus.param`, o JSON montado em `src/lib/ilha.ts`, com a
 *    esfera em `miui.focus.pics` e os botões em `miui.focus.actions`) + o pedido de Live Update do
 *    Android 16/17 (notificação promovida). Sem a liberação da Xiaomi, sai a notificação normal.
 *  - "hyperbridge": a notificação bem-formada SEM o JSON da Xiaomi — o HyperBridge (que o dono usa)
 *    monta a ilha pelo tradutor do ELYSIUM (canal por assunto, progresso, contagem, botões).
 *  - "simples": notificação viva comum.
 *
 * Os botões voltam por `IlhaReceptor`: "parar" vai ao JS (para a resposta da Ely), "cancelar" para o
 * timer no PC, "pronto"/"adiar" mexem no lembrete aqui mesmo.
 *
 * 08/12 (o dono: "tudo isso pra Hyper Island, até notificação normal"): a Ely falando (Pausar/Parar),
 * montando tela, ouvindo (o tempo correndo), o PC ligando, o PC trabalhando e o pulo rápido dos
 * avisos. Cada uma pode trazer o próprio link do toque, um prazo para sumir e um cronômetro que sobe.
 */
internal object Ilha {
  const val ACAO = "expo.modules.notificacoes.ILHA_ACAO"
  const val ALARME = "expo.modules.notificacoes.ILHA_ALARME"
  /** Outro módulo do app (a bolha) pede uma ilha por broadcast explícito. */
  const val EXTERNA = "expo.modules.notificacoes.ILHA_EXTERNA"
  private const val PREFS = "elysium_ilha"

  /** O JS escuta os botões que precisam dele ("parar"). */
  @Volatile var aoAcao: ((id: String, chave: String) -> Unit)? = null

  data class Dados(
    val id: String, val assunto: String, val titulo: String, val texto: String, val curto: String,
    val progresso: Int?, val fimEm: Long?, val acoes: List<Pair<String, String>>, val cor: Int,
    val modo: String, val foco: String?,
    /** 08/12: o deep link do toque, o prazo para sumir sozinha e o início do cronômetro que sobe. */
    val link: String? = null, val duracaoMs: Long? = null, val inicioEm: Long? = null,
  ) {
    fun json(): String = JSONObject().put("id", id).put("assunto", assunto).put("titulo", titulo).put("texto", texto).put("curto", curto)
      .put("progresso", progresso ?: JSONObject.NULL).put("fimEm", fimEm ?: JSONObject.NULL)
      .put("acoes", JSONArray(acoes.map { JSONObject().put("chave", it.first).put("rotulo", it.second) }))
      .put("cor", String.format("#%06X", 0xFFFFFF and cor)).put("modo", modo).put("foco", foco ?: JSONObject.NULL)
      .put("link", link ?: JSONObject.NULL).put("duracaoMs", duracaoMs ?: JSONObject.NULL).put("inicioEm", inicioEm ?: JSONObject.NULL).toString()

    companion object {
      fun de(j: JSONObject) = Dados(
        j.getString("id"), j.optString("assunto", "ely"), j.optString("titulo"), j.optString("texto"), j.optString("curto"),
        if (j.isNull("progresso")) null else j.optInt("progresso"),
        if (j.isNull("fimEm")) null else j.optLong("fimEm"),
        (j.optJSONArray("acoes") ?: JSONArray()).let { a -> (0 until a.length()).map { a.getJSONObject(it).let { o -> o.optString("chave") to o.optString("rotulo") } } },
        runCatching { Color.parseColor(j.optString("cor")) }.getOrDefault(Color.parseColor("#C9A25B")),
        j.optString("modo", "auto"), if (j.isNull("foco")) null else j.optString("foco"),
        if (j.isNull("link")) null else j.optString("link").takeIf { it.startsWith("elysium://") },
        if (j.isNull("duracaoMs")) null else j.optLong("duracaoMs").takeIf { it > 0 },
        if (j.isNull("inicioEm")) null else j.optLong("inicioEm").takeIf { it > 0 },
      )
      fun de(m: Map<String, Any?>) = de(JSONObject(m))
    }
  }

  private val CANAIS = mapOf(
    "ely" to ("elysium_ilha_ely" to "Ely trabalhando"),
    "timer" to ("elysium_ilha_timer" to "Timers"),
    "lembrete" to ("elysium_ilha_lembrete" to "Lembretes chegando"),
    "arquivo" to ("elysium_ilha_arquivo" to "Arquivos PC ↔ celular"),
    "fala" to ("elysium_ilha_fala" to "Ely falando"),
    "tela" to ("elysium_ilha_tela" to "Telas da Ely"),
    "ouvindo" to ("elysium_ilha_ouvindo" to "Ely ouvindo"),
    "pc" to ("elysium_ilha_pc" to "PC"),
    "aviso" to ("elysium_ilha_aviso" to "Avisos rápidos"),
  )

  private fun canal(c: Context, assunto: String): String {
    val (id, nome) = CANAIS[assunto] ?: CANAIS.getValue("ely")
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = c.getSystemService(NotificationManager::class.java)
      if (nm.getNotificationChannel(id) == null) {
        nm.createNotificationChannel(NotificationChannel(id, nome, NotificationManager.IMPORTANCE_DEFAULT).apply {
          setSound(null, null); enableVibration(false); setShowBadge(false)
          description = "Aparece na Hyper Island (HyperOS) e no topo das notificações."
        })
      }
    }
    return id
  }

  private fun numero(id: String) = 7300 + (id.hashCode() and 0x7FFF)

  /**
   * A figura da ilha. 13/12: o planeta da logo (esfera dourada + anel inclinado), no lugar da esfera
   * lisa na cor do tema. O mesmo desenho do `AoVivoServico` e da bolha.
   */
  @Suppress("UNUSED_PARAMETER")
  private fun esfera(cor: Int): Bitmap {
    val t = 96
    val b = Bitmap.createBitmap(t, t, Bitmap.Config.ARGB_8888)
    val c = Canvas(b)
    val meio = t / 2f
    val r = t * 0.3f
    val anel = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = t * 0.035f; color = Color.parseColor("#F3D58F"); strokeCap = Paint.Cap.ROUND }
    val oval = android.graphics.RectF(meio - t * 0.46f, meio - t * 0.075f, meio + t * 0.46f, meio + t * 0.075f)
    c.save(); c.rotate(18f, meio, meio); c.drawArc(oval, 180f, 180f, false, anel); c.restore()
    val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      shader = RadialGradient(meio - r * 0.35f, meio - r * 0.45f, r * 1.5f,
        intArrayOf(Color.parseColor("#F7ECD2"), Color.parseColor("#DCB77A"), Color.parseColor("#AD7A30")), floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)
    }
    c.drawCircle(meio, meio, r, p)
    c.save(); c.rotate(18f, meio, meio); c.drawArc(oval, 0f, 180f, false, anel); c.restore()
    return b
  }

  private fun acao(c: Context, d: Dados, chave: String, rotulo: String): Notification.Action {
    val i = Intent(c, IlhaReceptor::class.java).setAction(ACAO).putExtra("id", d.id).putExtra("chave", chave).putExtra("dados", d.json())
      .setData(Uri.parse("elysium-ilha://${d.id}/$chave"))
    val pi = PendingIntent.getBroadcast(c, numero(d.id + chave), i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    return Notification.Action.Builder(Icon.createWithResource(c, R.drawable.elysium_ilha), rotulo, pi).build()
  }

  fun mostrar(c: Context, d: Dados): Boolean {
    val nm = c.getSystemService(NotificationManager::class.java)
    val canalId = canal(c, d.assunto)
    val destino = d.link ?: when (d.assunto) { "ely", "fala", "ouvindo", "tela" -> "elysium://chat"; "pc" -> "elysium://pc"; else -> "elysium://hoje" }
    val abrir = PendingIntent.getActivity(c, numero(d.id), Intent(Intent.ACTION_VIEW, Uri.parse(destino)).setPackage(c.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val b = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(c, canalId) else @Suppress("DEPRECATION") Notification.Builder(c))
      .setSmallIcon(R.drawable.elysium_ilha)
      .setLargeIcon(esfera(d.cor))
      .setColor(d.cor)
      .setContentTitle(d.titulo)
      .setContentText(d.texto)
      .setSubText(when (d.assunto) { "ely", "fala", "ouvindo", "tela" -> "Ely"; "pc" -> "PC"; else -> null })
      .setOnlyAlertOnce(true)
      // O pulo do aviso e o "pronto" com prazo saem com o deslizar; o resto fica enquanto vale.
      .setOngoing(d.assunto != "lembrete" && d.assunto != "aviso" && d.duracaoMs == null)
      .setAutoCancel(d.assunto == "aviso" || d.duracaoMs != null)
      .setContentIntent(abrir)
      .setCategory(when (d.assunto) { "arquivo" -> Notification.CATEGORY_PROGRESS; "timer" -> "stopwatch"; "lembrete" -> Notification.CATEGORY_REMINDER; "aviso" -> Notification.CATEGORY_EVENT; else -> Notification.CATEGORY_STATUS })
    if (d.progresso != null) b.setProgress(100, d.progresso.coerceIn(0, 100), d.progresso < 0)
    if (d.fimEm != null) {
      b.setWhen(d.fimEm).setShowWhen(true).setUsesChronometer(true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) b.setChronometerCountDown(true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) b.setTimeoutAfter((d.fimEm - System.currentTimeMillis() + 5_000).coerceAtLeast(5_000))
    } else if (d.inicioEm != null) {
      // O tempo correndo para cima (ouvindo, o PC ligando).
      b.setWhen(d.inicioEm).setShowWhen(true).setUsesChronometer(true)
    }
    val prazo = d.duracaoMs ?: if (d.assunto == "aviso") 6_500L else null
    if (prazo != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) b.setTimeoutAfter(prazo)
    val acoes = d.acoes.map { acao(c, d, it.first, it.second) }
    acoes.forEach { b.addAction(it) }

    val extras = Bundle()
    if (d.modo == "auto") {
      // A Live Update do Android 16+ (a constante é "android.requestPromotedOngoing").
      extras.putBoolean("android.requestPromotedOngoing", true)
      chamar(b, "setRequestPromotedOngoing", true)
      if (d.curto.isNotBlank()) chamar(b, "setShortCriticalText", d.curto.take(7))
      // A ilha nativa da Xiaomi: o JSON + a esfera + os botões.
      if (d.foco != null) {
        extras.putString("miui.focus.param", d.foco)
        extras.putBundle("miui.focus.pics", Bundle().apply { putParcelable("miui.focus.pic_ely", Icon.createWithBitmap(esfera(d.cor))) })
        extras.putBundle("miui.focus.actions", Bundle().apply { d.acoes.forEachIndexed { i, (chave, _) -> putParcelable("miui.focus.action_$chave", acoes[i]) } })
      }
    }
    b.addExtras(extras)
    return runCatching { nm.notify(numero(d.id), b.build()); true }.getOrDefault(false)
  }

  /** Chama um método do Builder que só existe no Android 16+ (compila em qualquer SDK). */
  private fun chamar(b: Notification.Builder, metodo: String, valor: Any) {
    runCatching {
      val tipo = if (valor is Boolean) Boolean::class.javaPrimitiveType else CharSequence::class.java
      b.javaClass.getMethod(metodo, tipo).invoke(b, valor)
    }
  }

  fun encerrar(c: Context, id: String) {
    c.getSystemService(NotificationManager::class.java).cancel(numero(id))
    desagendar(c, id)
  }

  // ── lembrete chegando: a ilha aparece 10 min antes, pelo AlarmManager ──────

  private fun alarme(c: Context, id: String, dados: String?): PendingIntent =
    PendingIntent.getBroadcast(c, numero("alarme:$id"), Intent(c, IlhaReceptor::class.java).setAction(ALARME).putExtra("dados", dados).setData(Uri.parse("elysium-ilha-alarme://$id")),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

  fun agendar(c: Context, d: Dados, quando: Long) {
    if (quando <= System.currentTimeMillis()) { mostrar(c, d); return }
    val am = c.getSystemService(AlarmManager::class.java)
    runCatching { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, alarme(c, d.id, d.json())) }
    c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("agendada:${d.id}", d.json()).apply()
  }

  fun desagendar(c: Context, id: String) {
    runCatching { c.getSystemService(AlarmManager::class.java).cancel(alarme(c, id, null)) }
    c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove("agendada:$id").apply()
  }

  /** As agendadas (para o JS tirar as que não valem mais). */
  fun agendadas(c: Context): List<String> =
    c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).all.keys.filter { it.startsWith("agendada:") }.map { it.removePrefix("agendada:") }

  // ── o diagnóstico (vai para o log do PC pelo JS) ──────────────────────────

  fun diagnostico(c: Context): Map<String, Any?> {
    val nm = c.getSystemService(NotificationManager::class.java)
    val foco = runCatching {
      c.contentResolver.call(Uri.parse("content://miui.statusbar.notification.public"), "canShowFocus", null, Bundle().apply { putString("package", c.packageName) })?.getBoolean("canShowFocus", false)
    }.getOrNull()
    val ilhaNoSistema = runCatching {
      Class.forName("android.os.SystemProperties").getDeclaredMethod("getBoolean", String::class.java, Boolean::class.javaPrimitiveType).invoke(null, "persist.sys.feature.island", false) as Boolean
    }.getOrNull()
    val promover = runCatching { nm.javaClass.getMethod("canPostPromotedNotifications").invoke(nm) as Boolean }.getOrNull()
    return mapOf(
      "fabricante" to Build.MANUFACTURER, "android" to Build.VERSION.SDK_INT,
      "notificacoes" to nm.areNotificationsEnabled(), "focoXiaomi" to foco, "ilhaNoSistema" to ilhaNoSistema, "liveUpdate" to promover,
      "chaveAtalho" to (c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("chave", null) != null),
    )
  }

  fun guardarChave(c: Context, chave: String) {
    c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("chave", chave).apply()
  }

  fun chave(c: Context): String? = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("chave", null)
}

/** Os botões da ilha, os alarmes dos lembretes e os pedidos de outros módulos (a bolha). */
class IlhaReceptor : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    val app = c.applicationContext
    when (i.action) {
      Ilha.ALARME -> i.getStringExtra("dados")?.let { runCatching { Ilha.mostrar(app, Ilha.Dados.de(JSONObject(it))) } }
      Ilha.EXTERNA -> {
        val id = i.getStringExtra("id") ?: return
        if (i.getBooleanExtra("encerrar", false)) { Ilha.encerrar(app, id); return }
        val modo = app.getSharedPreferences("elysium_ilha", Context.MODE_PRIVATE).getString("modo", "auto") ?: "auto"
        if (modo == "desligado") return
        Ilha.mostrar(app, Ilha.Dados(id, i.getStringExtra("assunto") ?: "ely", i.getStringExtra("titulo") ?: "Ely", i.getStringExtra("texto") ?: "", i.getStringExtra("curto") ?: "",
          null, null, emptyList(), Color.parseColor("#C9A25B"), modo, i.getStringExtra("foco"),
          inicioEm = i.getLongExtra("inicioEm", 0L).takeIf { it > 0 }))
      }
      Ilha.ACAO -> {
        val id = i.getStringExtra("id") ?: return
        val chave = i.getStringExtra("chave") ?: return
        val d = i.getStringExtra("dados")?.let { runCatching { Ilha.Dados.de(JSONObject(it)) }.getOrNull() }
        when (chave) {
          "pronto" -> Ilha.encerrar(app, id)
          "adiar" -> if (d != null) {
            Ilha.encerrar(app, id)
            val novo = (d.fimEm ?: System.currentTimeMillis()) + 10 * 60_000
            Ilha.agendar(app, d.copy(fimEm = novo), novo - 10 * 60_000)
          }
          "cancelar" -> {
            Ilha.encerrar(app, id)
            val fim = goAsync()
            Thread {
              try { RedePc.rpc(app, "timers.cancel", JSONObject().put("id", id.removePrefix("timer:"))) } finally { fim.finish() }
            }.start()
          }
          else -> Ilha.aoAcao?.invoke(id, chave) ?: run {
            // O JS não está de pé (app fechado): nada a parar — a ilha só sai.
            if (chave == "parar" || chave == "cancelar_escuta" || chave == "enviar") Ilha.encerrar(app, id)
          }
        }
      }
    }
  }
}
