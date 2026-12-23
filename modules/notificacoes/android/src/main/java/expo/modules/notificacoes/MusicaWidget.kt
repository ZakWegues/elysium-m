package expo.modules.notificacoes

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * O widget de música nativo (01/12; refeito em 02/12). O dono: "só identifica que troquei a música
 * se eu pausar e despausar; o texto não fica num carrosselzinho; não tem animaçãozinha nenhuma".
 *
 * Três tamanhos, cada um com o seu layout (escolhido pelo tamanho que o launcher informa):
 *  - 2×1 (`elysium_musica`): capa, carrossel nome ↔ artista, tempo e play;
 *  - 4×1 (`elysium_musica_largo`): + "1:23 / 3:45" e anterior/próxima;
 *  - 4×2 (`elysium_musica_grande`): capa grande, barra de progresso e os controles maiores.
 *
 * Animações (todas param quando pausa): o carrossel é um ViewFlipper que alterna o nome e
 * "artista · álbum" a cada 3,5 s (o marquee dependia de foco, que a tela do POCO não segura); a capa
 * cruza com a nova quando a faixa troca (ViewFlipper de duas capas); o tempo anda sozinho
 * (Chronometer) e a barra se acerta a cada 10 s com a tela ligada.
 *
 * A faixa: o Spotify do celular (`Midia.faixa`, com o aviso do próprio Spotify por cima); sem nada
 * nele, a conta Spotify pelo PC (pedido assinado como o do app, com o token guardado para a bolha).
 */
class MusicaWidget : AppWidgetProvider() {
  companion object {
    private const val ACAO = "expo.modules.notificacoes.MUSICA"
    private const val PREFS = "elysium_widget_musica"
    private val fio = Executors.newSingleThreadExecutor()
    private val principal = Handler(Looper.getMainLooper())
    @Volatile private var capaDoPc: Pair<String, Bitmap?>? = null
    @Volatile private var contextoDoRelogio: Context? = null

    /** Redesenha todos os widgets de música (fora da linha principal). `fim` avisa que o desenho saiu. */
    fun atualizar(c: Context, fim: (() -> Unit)? = null) {
      val app = c.applicationContext
      fio.execute { try { runCatching { desenharTodos(app) } } finally { fim?.invoke() } }
    }

    // 22/12: a pergunta ao PC anda numa linha própria. Antes ela segurava a fila do desenho (com o PC
    // desligado, até dezenas de segundos) e a música que começou no celular só aparecia depois.
    private val rede = Executors.newSingleThreadExecutor()
    private val perguntando = AtomicBoolean(false)
    @Volatile private var noPc: Tocando? = null
    @Volatile private var noPcEm = 0L

    private fun desenharTodos(c: Context) {
      val am = AppWidgetManager.getInstance(c)
      val ids = am.getAppWidgetIds(ComponentName(c, MusicaWidget::class.java))
      if (ids.isEmpty()) { pararRelogio(); return }
      Escuta.religar(c)
      val aqui = Midia.faixa(c)?.let { Tocando(it.titulo, it.artista, it.album, it.tocando, it.arte, "celular", it.duracaoMs, it.posicaoMs) }
      // A faixa está chegando: os próximos avisos desenham, e o que está no widget fica até lá.
      if (aqui == null && Midia.comecando(c)) return
      val idade = SystemClock.elapsedRealtime() - noPcEm
      val la = noPc?.takeIf { idade < 45_000 }?.let { if (it.tocando) it.copy(posicaoMs = it.posicaoMs + idade) else it }
      // Quem está tocando vale mais; parado nos dois, o celular.
      val agora = if (aqui?.tocando != true && la?.tocando == true) la else aqui ?: la
      val vaiPerguntar = aqui?.tocando != true && (noPcEm == 0L || idade > 10_000)
      if (agora != null || !vaiPerguntar) {
        val prefs = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        for (id in ids) runCatching { am.updateAppWidget(id, desenhar(c, id, am.getAppWidgetOptions(id), agora, prefs)) }
      }
      if (vaiPerguntar) perguntarAoPc(c)
      if (agora?.tocando == true) ligarRelogio(c) else pararRelogio()
    }

    private fun perguntarAoPc(c: Context) {
      if (!perguntando.compareAndSet(false, true)) return
      rede.execute {
        try { noPc = runCatching { doPc(c) }.getOrNull(); noPcEm = SystemClock.elapsedRealtime() } finally { perguntando.set(false) }
        atualizar(c)
      }
    }

    private data class Tocando(
      val titulo: String, val artista: String, val album: String, val tocando: Boolean, val arte: Bitmap?,
      val fonte: String, val duracaoMs: Long, val posicaoMs: Long,
    )

    private enum class Tamanho(val layout: Int, val capaDp: Int, val temControles: Boolean, val temTotal: Boolean, val temBarra: Boolean) {
      PEQUENO(R.layout.elysium_musica, 44, false, false, false),
      LARGO(R.layout.elysium_musica_largo, 48, true, true, false),
      GRANDE(R.layout.elysium_musica_grande, 112, true, true, true),
    }

    private fun tamanho(largDp: Int, altDp: Int) = when {
      altDp >= 100 && largDp >= 200 -> Tamanho.GRANDE
      largDp >= 220 -> Tamanho.LARGO
      else -> Tamanho.PEQUENO
    }

    // ── desenho ──────────────────────────────────────────────────────────────

    private fun desenhar(c: Context, id: Int, op: Bundle, t: Tocando?, prefs: android.content.SharedPreferences): RemoteViews {
      val d = c.resources.displayMetrics.density
      val largDp = op.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 180).coerceAtLeast(110)
      val altDp = op.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 60).coerceIn(40, 260)
      val tam = tamanho(largDp, altDp)
      val cores = coresDaCapa(t?.arte?.let(Midia::corDominante), t?.arte?.let(Midia::coresDominantes))
      val rv = RemoteViews(c.packageName, tam.layout)

      // O fundo na cor da capa vai pequeno (até 360 px de largura, mesma proporção) e a tela estica:
      // no tamanho real ele passava do limite do Android e a atualização inteira era recusada.
      val escala = minOf(1f, 360f / (largDp * d))
      rv.setImageViewBitmap(R.id.em_fundo, fundo((largDp * d * escala).toInt(), (altDp * d * escala).toInt(), 26 * d * escala, cores))

      // A capa cruza com a nova quando a faixa troca: vai no lado escondido do ViewFlipper.
      val chave = t?.let { "${it.titulo}\u0000${it.artista}" } ?: ""
      val trocou = prefs.getString("faixa_$id", null) != chave
      var lado = prefs.getInt("lado_$id", 0)
      if (trocou) lado = 1 - lado
      val alvo = if (lado == 0) R.id.em_capa_a else R.id.em_capa_b
      if (t?.arte != null) {
        rv.setImageViewBitmap(alvo, arredondada(t.arte, (tam.capaDp * d).toInt().coerceAtMost(260), (if (tam == Tamanho.GRANDE) 18 else 12) * d))
        rv.setInt(alvo, "setBackgroundResource", 0)
      } else {
        rv.setImageViewResource(alvo, R.drawable.elysium_m_nota)
        rv.setInt(alvo, "setBackgroundResource", R.drawable.elysium_circulo_fraco)
      }
      rv.setDisplayedChild(R.id.em_capas, lado)
      prefs.edit().putString("faixa_$id", chave).putInt("lado_$id", lado).apply()

      // O carrossel: nome ↔ "artista · álbum". Faixa nova ou pausado, volta para o nome.
      rv.setTextViewText(R.id.em_titulo, t?.titulo ?: "Nada tocando")
      rv.setTextViewText(R.id.em_artista, when {
        t == null -> "dê play no Spotify"
        t.album.isNotBlank() && tam != Tamanho.PEQUENO -> "${t.artista} · ${t.album}"
        else -> t.artista.ifBlank { "Spotify" }
      })
      val girando = t?.tocando == true
      rv.setInt(R.id.em_textos, "setFlipInterval", if (girando) 3500 else 3_600_000)
      if (trocou || !girando) rv.setDisplayedChild(R.id.em_textos, 0)

      // O tempo anda sozinho (Chronometer); a barra, no 4×2.
      val pos = t?.posicaoMs ?: 0L
      rv.setChronometer(R.id.em_tempo, SystemClock.elapsedRealtime() - pos, null, girando)
      rv.setViewVisibility(R.id.em_tempo, if (t != null) View.VISIBLE else View.GONE)
      rv.setTextViewText(R.id.em_sub, when {
        t == null -> ""
        t.fonte == "pc" -> "no PC"
        tam == Tamanho.PEQUENO -> ""
        else -> "Spotify"
      })
      if (tam.temTotal) rv.setTextViewText(R.id.em_total, if (t != null && t.duracaoMs > 0) " / ${mmss(t.duracaoMs)}" else "")
      if (tam.temBarra) rv.setProgressBar(R.id.em_barra, 1000, progresso(t), false)

      // Toques: o texto e a capa abrem o player do ELYSIUM; os botões mexem direto no Spotify.
      rv.setOnClickPendingIntent(R.id.em_texto, abrir(c))
      rv.setOnClickPendingIntent(R.id.em_capas, abrir(c))
      rv.setViewVisibility(R.id.em_play, if (t != null) View.VISIBLE else View.GONE)
      if (t != null) {
        rv.setImageViewResource(R.id.em_play, if (t.tocando) R.drawable.elysium_m_pause else R.drawable.elysium_m_play)
        rv.setInt(R.id.em_play, "setColorFilter", cores.para)
        rv.setOnClickPendingIntent(R.id.em_play, botao(c, "play", t.fonte, 1))
      }
      if (tam.temControles) {
        val vis = if (t != null) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.em_ant, vis); rv.setViewVisibility(R.id.em_prox, vis)
        if (t != null) {
          rv.setOnClickPendingIntent(R.id.em_ant, botao(c, "previous", t.fonte, 2))
          rv.setOnClickPendingIntent(R.id.em_prox, botao(c, "skip", t.fonte, 3))
        }
      }
      return rv
    }

    private fun progresso(t: Tocando?): Int =
      if (t == null || t.duracaoMs <= 0) 0 else ((t.posicaoMs * 1000) / t.duracaoMs).toInt().coerceIn(0, 1000)

    private fun mmss(ms: Long): String { val s = ms / 1000; return "${s / 60}:${(s % 60).toString().padStart(2, '0')}" }

    // ── o relógio da barra (só tocando, com a tela ligada) ─────────────────────

    private val tique = object : Runnable {
      override fun run() {
        val c = contextoDoRelogio ?: return
        val pm = c.getSystemService(Context.POWER_SERVICE) as PowerManager
        if (pm.isInteractive) fio.execute { runCatching { acertarBarra(c) } }
        principal.postDelayed(this, 10_000)
      }
    }

    private fun ligarRelogio(c: Context) {
      if (contextoDoRelogio != null) return
      contextoDoRelogio = c.applicationContext
      principal.postDelayed(tique, 10_000)
    }

    private fun pararRelogio() {
      contextoDoRelogio = null
      principal.removeCallbacks(tique)
    }

    /** Só a barra e o tempo (atualização parcial), sem redesenhar o resto. */
    private fun acertarBarra(c: Context) {
      // Tocando no PC: pergunta de novo a cada meio minuto, com a tela ligada.
      val f = Midia.faixa(c)?.takeIf { it.tocando || noPc?.tocando != true }
      if (f == null) { if (noPc?.tocando != true || SystemClock.elapsedRealtime() - noPcEm > 25_000) atualizar(c); return }
      if (!f.tocando) { atualizar(c); return }
      val am = AppWidgetManager.getInstance(c)
      val t = Tocando(f.titulo, f.artista, f.album, true, null, "celular", f.duracaoMs, f.posicaoMs)
      for (id in am.getAppWidgetIds(ComponentName(c, MusicaWidget::class.java))) runCatching {
        val op = am.getAppWidgetOptions(id)
        val tam = tamanho(op.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 180), op.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 60))
        val rv = RemoteViews(c.packageName, tam.layout)
        rv.setChronometer(R.id.em_tempo, SystemClock.elapsedRealtime() - f.posicaoMs, null, true)
        if (tam.temBarra) rv.setProgressBar(R.id.em_barra, 1000, progresso(t), false)
        am.partiallyUpdateAppWidget(id, rv)
      }
    }

    // ── toques ───────────────────────────────────────────────────────────────

    /** O widget abre o player de música do ELYSIUM. */
    private fun abrir(c: Context): PendingIntent {
      val i = Intent(Intent.ACTION_VIEW, Uri.parse("elysium://musica")).setPackage(c.packageName)
      return PendingIntent.getActivity(c, 10, i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    private fun botao(c: Context, op: String, fonte: String, codigo: Int): PendingIntent =
      PendingIntent.getBroadcast(c, codigo, Intent(c, MusicaWidget::class.java).setAction(ACAO).putExtra("op", op).putExtra("fonte", fonte),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    // ── cores e bitmaps ──────────────────────────────────────────────────────

    private class Cores(val de: Int, val para: Int, val acento: Int, val tons: IntArray = intArrayOf(de, para, de, para))

    /** A cor da capa "acesa" (o fundo rico vem dos `tons`, como o `paletaViva` de src/widgets/icones.ts). */
    private fun coresDaCapa(hex: String?, varias: List<String>? = null): Cores {
      val base = runCatching { Color.parseColor(hex) }.getOrNull()
        ?: return Cores(Color.parseColor("#5B3FD6"), Color.parseColor("#1A1240"), Color.parseColor("#B9A6FF"))
      val hsv = FloatArray(3).also { Color.colorToHSV(base, it) }
      val h = hsv[0]
      val s = (hsv[1] * 1.25f).coerceIn(0.45f, 0.9f)
      return Cores(
        Color.HSVToColor(floatArrayOf(h, s, 0.62f)),
        Color.HSVToColor(floatArrayOf((h + 28f) % 360f, minOf(1f, s + 0.1f), 0.2f)),
        Color.HSVToColor(floatArrayOf(h, minOf(0.55f, s), 1f)),
        tons(varias?.mapNotNull { runCatching { Color.parseColor(it) }.getOrNull() }.orEmpty().ifEmpty { listOf(base) }),
      )
    }

    /**
     * 09/12 — os 4 tons fundos do fundo (a mesma conta do `paletaViva` de src/widgets/icones.ts):
     * capa de uma cor só ganha vizinhas pela roda de cores; cada tom escurece até o texto branco
     * ter contraste ≥ 4,5.
     */
    private fun tons(cores: List<Int>): IntArray {
      val hsvs = cores.map { FloatArray(3).also { h -> Color.colorToHSV(it, h) } }.toMutableList()
      val p = hsvs[0]
      for (giro in floatArrayOf(28f, -32f, 58f)) {
        if (hsvs.size >= 4) break
        hsvs.add(floatArrayOf((p[0] + giro + 360f) % 360f, p[1], p[2] * 0.9f))
      }
      return hsvs.take(4).map { c ->
        val s = (c[1] * 1.15f).coerceIn(0.45f, 0.95f)
        var v = c[2].coerceIn(0.3f, 0.62f)
        var cor = Color.HSVToColor(floatArrayOf(c[0], s, v))
        while (luminancia(cor) > 0.18 && v > 0.1f) { v -= 0.03f; cor = Color.HSVToColor(floatArrayOf(c[0], s, v)) }
        cor
      }.toIntArray()
    }

    private fun luminancia(cor: Int): Double {
      fun canal(c: Int): Double { val k = c / 255.0; return if (k <= 0.03928) k / 12.92 else Math.pow((k + 0.055) / 1.055, 2.4) }
      return 0.2126 * canal(Color.red(cor)) + 0.7152 * canal(Color.green(cor)) + 0.0722 * canal(Color.blue(cor))
    }

    private fun comAlfa(cor: Int, a: Int) = Color.argb(a, Color.red(cor), Color.green(cor), Color.blue(cor))

    private fun fundo(w: Int, h: Int, raio: Float, cores: Cores): Bitmap {
      val b = Bitmap.createBitmap(w.coerceAtLeast(1), h.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
      // 09/12: várias paradas da capa em diagonal + dois brilhos radiais + sombra embaixo — rico,
      // mas parado (widget não anima; o app sim).
      val t = cores.tons
      val ret = RectF(0f, 0f, w.toFloat(), h.toFloat())
      val tela = Canvas(b)
      val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = LinearGradient(0f, 0f, w.toFloat(), h.toFloat(), intArrayOf(t[0], t[1], t[3]), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
      }
      tela.drawRoundRect(ret, raio, raio, p)
      val r = maxOf(w, h).toFloat()
      p.shader = RadialGradient(w * 0.85f, h * 0.1f, r * 0.75f, comAlfa(t[2], 190), comAlfa(t[2], 0), Shader.TileMode.CLAMP)
      tela.drawRoundRect(ret, raio, raio, p)
      p.shader = RadialGradient(w * 0.1f, h * 0.95f, r * 0.6f, comAlfa(t[1], 150), comAlfa(t[1], 0), Shader.TileMode.CLAMP)
      tela.drawRoundRect(ret, raio, raio, p)
      p.shader = LinearGradient(0f, h * 0.35f, 0f, h.toFloat(), Color.argb(0, 0, 0, 0), Color.argb(70, 0, 0, 0), Shader.TileMode.CLAMP)
      tela.drawRoundRect(ret, raio, raio, p)
      // 07/12 (HyperOS 4): a borda de luz — 1 px por dentro, clara no alto, sumindo embaixo.
      val aro = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeWidth = maxOf(1f, w / 360f)
        shader = LinearGradient(0f, 0f, 0f, h.toFloat(), Color.argb(80, 255, 255, 255), Color.argb(14, 255, 255, 255), Shader.TileMode.CLAMP)
      }
      val m = aro.strokeWidth / 2
      tela.drawRoundRect(RectF(m, m, w - m, h - m), raio - m, raio - m, aro)
      return b
    }

    private fun arredondada(src: Bitmap, lado: Int, raio: Float): Bitmap {
      val q = Bitmap.createScaledBitmap(src, lado, lado, true)
      val b = Bitmap.createBitmap(lado, lado, Bitmap.Config.ARGB_8888)
      val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = BitmapShader(q, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP) }
      Canvas(b).drawRoundRect(RectF(0f, 0f, lado.toFloat(), lado.toFloat()), raio, raio, p)
      return b
    }

    // ── o PC ─────────────────────────────────────────────────────────────────

    private fun rpc(c: Context, metodo: String, params: JSONObject = JSONObject()): JSONObject? = RedePc.rpc(c, metodo, params)

    private fun doPc(c: Context): Tocando? {
      val np = rpc(c, "spotify.nowPlaying")?.optJSONObject("nowPlaying") ?: return null
      val faixa = np.optString("track")
      if (faixa.isBlank()) return null
      val url = np.optString("albumArt").takeIf { it.startsWith("https://") }
      val capa = if (url == null) null else capaDoPc?.takeIf { it.first == url }?.second ?: baixar(url).also { capaDoPc = url to it }
      return Tocando(faixa, np.optString("artist"), np.optString("album"), np.optBoolean("isPlaying"), capa, "pc", np.optLong("durationMs"), np.optLong("progressMs"))
    }

    private fun baixar(url: String): Bitmap? = runCatching {
      val con = URL(url).openConnection() as HttpURLConnection
      con.connectTimeout = 4000; con.readTimeout = 6000
      try {
        val o = BitmapFactory.Options().apply { inSampleSize = 2 }
        con.inputStream.use { BitmapFactory.decodeStream(it, null, o) }
      } finally { con.disconnect() }
    }.getOrNull()
  }

  /** O Android espera o desenho sair (sem isso ele podia encerrar o app no meio). */
  override fun onUpdate(c: Context, am: AppWidgetManager, ids: IntArray) {
    val fim: PendingResult? = goAsync()
    atualizar(c) { fim?.finish() }
  }

  override fun onAppWidgetOptionsChanged(c: Context, am: AppWidgetManager, id: Int, novas: Bundle) = atualizar(c)

  override fun onReceive(c: Context, intent: Intent) {
    super.onReceive(c, intent)
    if (intent.action != ACAO) return
    val op = intent.getStringExtra("op") ?: "play"
    val app = c.applicationContext
    if (intent.getStringExtra("fonte") == "celular") {
      Midia.controlar(app, op)
      // Os avisos da sessão e do Spotify redesenham; este é o reforço.
      Midia.avisarWidget(app)
      return
    }
    val fim = goAsync()
    fio.execute {
      try { rpc(app, "media.control", JSONObject().put("operation", op)) } finally { fim.finish() }
      principal.postDelayed({ noPcEm = 0L; atualizar(app) }, 1200)
    }
  }
}
