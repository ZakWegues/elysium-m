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
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.StyleSpan
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.util.concurrent.Executors
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * 01/12 — o widget de música, agora nativo. O dono: "o nome da música e o artista; em vez de cortar,
 * ir andando devagarinho pro lado". O widget feito em JS vira uma imagem parada (não dá para o
 * texto andar); este é um RemoteViews de verdade: o título anda (marquee), os botões falam direto
 * com o player do celular e nada acorda o JS a cada troca de faixa (bateria).
 *
 * Toca o que está no celular (sessões de mídia, pela `Escuta`); sem nada nele, o Spotify do PC
 * (pedido assinado como o do app, com os endereços e o token que o app guarda para a bolha).
 */
class MusicaWidget : AppWidgetProvider() {
  companion object {
    private const val ACAO = "expo.modules.notificacoes.MUSICA"
    private val fio = Executors.newSingleThreadExecutor()
    private val principal = Handler(Looper.getMainLooper())
    @Volatile private var capaDoPc: Pair<String, Bitmap?>? = null

    /** Redesenha todos os widgets de música (fora da linha principal). */
    fun atualizar(c: Context) {
      val app = c.applicationContext
      fio.execute { runCatching { desenharTodos(app) } }
    }

    private fun desenharTodos(c: Context) {
      val am = AppWidgetManager.getInstance(c)
      val ids = am.getAppWidgetIds(ComponentName(c, MusicaWidget::class.java))
      if (ids.isEmpty()) return
      // A escuta de notificações caiu (o Android derruba às vezes): pede para religar.
      if (Escuta.atual == null) runCatching { android.service.notification.NotificationListenerService.requestRebind(ComponentName(c, Escuta::class.java)) }
      val agora = Midia.faixa(c)?.let { Tocando(it.titulo, it.artista, it.app, it.tocando, it.arte, "celular", it.pacote) } ?: doPc(c)
      for (id in ids) runCatching { am.updateAppWidget(id, desenhar(c, am.getAppWidgetOptions(id), agora)) }
    }

    private data class Tocando(val titulo: String, val artista: String, val app: String, val tocando: Boolean, val arte: Bitmap?, val fonte: String, val pacote: String?)

    // ── desenho ──────────────────────────────────────────────────────────────

    private fun desenhar(c: Context, op: Bundle, t: Tocando?): RemoteViews {
      val d = c.resources.displayMetrics.density
      val largDp = op.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 180).coerceAtLeast(110)
      val altDp = op.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 60).coerceIn(40, 140)
      val cores = coresDaCapa(t?.arte?.let(Midia::corDominante))
      val rv = RemoteViews(c.packageName, R.layout.elysium_musica)
      // 02/12 (o dono: "muitas vezes não reconhece a música"): o fundo no tamanho real do widget
      // largo passava de 1 MB e o Android recusava a atualização inteira, calado. Agora o degradê vai
      // pequeno (até 360 px de largura, mesma proporção) e a tela estica — degradê não perde nada.
      val escala = minOf(1f, 360f / (largDp * d))
      rv.setImageViewBitmap(R.id.em_fundo, fundo((largDp * d * escala).toInt(), (altDp * d * escala).toInt(), 24 * d * escala, cores))

      if (t?.arte != null) rv.setImageViewBitmap(R.id.em_capa, arredondada(t.arte, (46 * d).toInt(), 12 * d))
      else { rv.setImageViewResource(R.id.em_capa, R.drawable.elysium_m_nota); rv.setInt(R.id.em_capa, "setBackgroundResource", R.drawable.elysium_circulo_fraco) }

      // Título e artista numa linha só, que anda quando não cabe.
      val linha = SpannableStringBuilder()
      if (t != null) {
        linha.append(t.titulo, StyleSpan(Typeface.BOLD), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        if (t.artista.isNotBlank()) linha.append("  ·  ").append(t.artista, ForegroundColorSpan(Color.argb(235, Color.red(cores.acento), Color.green(cores.acento), Color.blue(cores.acento))), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      } else linha.append("Nada tocando", StyleSpan(Typeface.BOLD), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      rv.setTextViewText(R.id.em_titulo, linha)
      rv.setTextViewText(R.id.em_sub, when {
        t == null -> "dê play em algum app"
        t.fonte == "pc" -> "no PC · ${t.app}"
        else -> t.app
      })
      rv.setOnClickPendingIntent(R.id.em_texto, abrir(c, t))
      rv.setOnClickPendingIntent(R.id.em_capa, abrir(c, t))

      val tem = t != null
      rv.setViewVisibility(R.id.em_play, if (tem) View.VISIBLE else View.GONE)
      val largo = tem && largDp >= 180
      rv.setViewVisibility(R.id.em_ant, if (largo) View.VISIBLE else View.GONE)
      rv.setViewVisibility(R.id.em_prox, if (largo) View.VISIBLE else View.GONE)
      if (t != null) {
        rv.setImageViewResource(R.id.em_play, if (t.tocando) R.drawable.elysium_m_pause else R.drawable.elysium_m_play)
        rv.setInt(R.id.em_play, "setColorFilter", cores.para)
        rv.setOnClickPendingIntent(R.id.em_play, botao(c, "play", t.fonte, 1))
        rv.setOnClickPendingIntent(R.id.em_ant, botao(c, "previous", t.fonte, 2))
        rv.setOnClickPendingIntent(R.id.em_prox, botao(c, "skip", t.fonte, 3))
      }
      return rv
    }

    private fun abrir(c: Context, @Suppress("UNUSED_PARAMETER") t: Tocando?): PendingIntent {
      // 02/12 (o dono): o widget abre o player de música do ELYSIUM (o do celular ou o do PC).
      val i = Intent(Intent.ACTION_VIEW, Uri.parse("elysium://musica")).setPackage(c.packageName)
      return PendingIntent.getActivity(c, 10, i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    private fun botao(c: Context, op: String, fonte: String, codigo: Int): PendingIntent =
      PendingIntent.getBroadcast(c, codigo, Intent(c, MusicaWidget::class.java).setAction(ACAO).putExtra("op", op).putExtra("fonte", fonte),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    private class Cores(val de: Int, val para: Int, val acento: Int)

    /** A cor da capa "acesa" (a mesma conta do `coresDaCapa` de src/widgets/icones.ts). */
    private fun coresDaCapa(hex: String?): Cores {
      val base = runCatching { Color.parseColor(hex) }.getOrNull()
        ?: return Cores(Color.parseColor("#5B3FD6"), Color.parseColor("#1A1240"), Color.parseColor("#B9A6FF"))
      val hsv = FloatArray(3).also { Color.colorToHSV(base, it) }
      val h = hsv[0]
      val s = (hsv[1] * 1.25f).coerceIn(0.45f, 0.9f)
      return Cores(
        Color.HSVToColor(floatArrayOf(h, s, 0.62f)),
        Color.HSVToColor(floatArrayOf((h + 28f) % 360f, minOf(1f, s + 0.1f), 0.2f)),
        Color.HSVToColor(floatArrayOf(h, minOf(0.55f, s), 1f)),
      )
    }

    private fun fundo(w: Int, h: Int, raio: Float, cores: Cores): Bitmap {
      val b = Bitmap.createBitmap(w.coerceAtLeast(1), h.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
      val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = LinearGradient(0f, 0f, w.toFloat(), h.toFloat(), cores.de, cores.para, Shader.TileMode.CLAMP) }
      Canvas(b).drawRoundRect(RectF(0f, 0f, w.toFloat(), h.toFloat()), raio, raio, p)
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

    private val aleatorio = SecureRandom()
    private fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }

    private fun rpc(c: Context, metodo: String, params: JSONObject = JSONObject()): JSONObject? {
      val prefs = c.getSharedPreferences("elysium_bolha", Context.MODE_PRIVATE)
      val token = prefs.getString("token", "") ?: ""
      val enderecos = (prefs.getString("enderecos", "") ?: "").split("\n").filter { it.isNotBlank() }
      if (token.isEmpty()) return null
      val corpo = JSONObject().put("method", metodo).put("params", params).toString().toByteArray()
      for (base in enderecos) {
        val con = runCatching { URL(base.trimEnd('/') + "/api/rpc").openConnection() as HttpURLConnection }.getOrNull() ?: continue
        try {
          con.connectTimeout = 3000; con.readTimeout = 8000
          con.requestMethod = "POST"; con.doOutput = true
          val s = System.currentTimeMillis() / 1000
          val n = ByteArray(8).also { aleatorio.nextBytes(it) }.let(::hex)
          val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(token.toByteArray(), "HmacSHA256")) }
          con.setRequestProperty("X-Elysium-Assinatura", "v1:$s:$n:${hex(mac.doFinal("POST\n/api/rpc\n$s\n$n".toByteArray()))}")
          con.setRequestProperty("Content-Type", "application/json")
          con.setFixedLengthStreamingMode(corpo.size)
          con.outputStream.use { it.write(corpo) }
          if (con.responseCode == 200) return JSONObject(con.inputStream.bufferedReader().readText()).optJSONObject("result")
          if (con.responseCode == 401) return null
        } catch (_: Exception) {
          // o próximo endereço
        } finally {
          con.disconnect()
        }
      }
      return null
    }

    private fun doPc(c: Context): Tocando? {
      val np = rpc(c, "spotify.nowPlaying")?.optJSONObject("nowPlaying") ?: return null
      val faixa = np.optString("track")
      if (faixa.isBlank()) return null
      val url = np.optString("albumArt").takeIf { it.startsWith("https://") }
      val capa = if (url == null) null else capaDoPc?.takeIf { it.first == url }?.second ?: baixar(url).also { capaDoPc = url to it }
      return Tocando(faixa, np.optString("artist"), "Spotify", np.optBoolean("isPlaying"), capa, "pc", null)
    }

    private fun baixar(url: String): Bitmap? = runCatching {
      val con = URL(url).openConnection() as HttpURLConnection
      con.connectTimeout = 4000; con.readTimeout = 6000
      try {
        val o = BitmapFactory.Options().apply { inSampleSize = 4 }
        con.inputStream.use { BitmapFactory.decodeStream(it, null, o) }
      } finally { con.disconnect() }
    }.getOrNull()
  }

  override fun onUpdate(c: Context, am: AppWidgetManager, ids: IntArray) = atualizar(c)

  override fun onAppWidgetOptionsChanged(c: Context, am: AppWidgetManager, id: Int, novas: Bundle) = atualizar(c)

  override fun onReceive(c: Context, intent: Intent) {
    super.onReceive(c, intent)
    if (intent.action != ACAO) return
    val op = intent.getStringExtra("op") ?: "play"
    val app = c.applicationContext
    if (intent.getStringExtra("fonte") == "celular") {
      Midia.controlar(app, op)
      // Os callbacks da sessão redesenham; este é o reforço se o app de música demorar.
      principal.postDelayed({ atualizar(app) }, 700)
      return
    }
    val fim = goAsync()
    fio.execute {
      try { rpc(app, "media.control", JSONObject().put("operation", op)) } finally { fim.finish() }
      principal.postDelayed({ atualizar(app) }, 1200)
    }
  }
}
