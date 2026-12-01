package expo.modules.notificacoes

import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.util.Base64
import java.io.ByteArrayOutputStream

/**
 * O que toca NO CELULAR (01/12, widget de música 2×1 "que muda de cor conforme a música"). Lê as
 * sessões de mídia — o Android só deixa quem tem o acesso às notificações (a `Escuta`) — e, quando a
 * faixa ou o play muda, manda o widget "Musica" se redesenhar na hora.
 */
internal object Midia {
  private val principal = Handler(Looper.getMainLooper())
  private var ouvindo: MediaSessionManager.OnActiveSessionsChangedListener? = null
  private val callbacks = mutableMapOf<MediaController, MediaController.Callback>()

  /** 02/12 (o dono: "quero apenas músicas, foque no Spotify"): só as sessões do Spotify contam. */
  val SPOTIFY = setOf("com.spotify.music", "com.spotify.lite")

  private fun sessoes(c: Context): List<MediaController> = runCatching {
    val msm = c.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
    msm.getActiveSessions(ComponentName(c, Escuta::class.java)).filter { it.packageName in SPOTIFY }
  }.getOrDefault(emptyList())

  /** A sessão que importa: a que está tocando; senão a mais recente. */
  private fun escolhida(c: Context): MediaController? {
    val todas = sessoes(c)
    return todas.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: todas.firstOrNull()
  }

  /** A faixa do celular, crua (o widget nativo desenha a capa direto do bitmap). */
  data class Faixa(val titulo: String, val artista: String, val app: String, val pacote: String, val tocando: Boolean, val arte: Bitmap?)

  fun faixa(c: Context): Faixa? {
    val mc = escolhida(c) ?: return null
    val md = mc.metadata ?: return null
    val titulo = md.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty()
    if (titulo.isBlank()) return null
    val artista = md.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: md.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST).orEmpty()
    val bruta = md.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: md.getBitmap(MediaMetadata.METADATA_KEY_ART) ?: md.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
    return Faixa(titulo.take(120), artista.take(120), "Spotify", mc.packageName, mc.playbackState?.state == PlaybackState.STATE_PLAYING, bruta?.let(::legivel))
  }

  /**
   * 02/12 (o dono: "às vezes funciona, às vezes não"): o Android às vezes entrega a capa como bitmap
   * de GPU (Config.HARDWARE) — ler pixel, desenhar no Canvas ou comprimir quebra, e a faixa inteira
   * sumia (o widget ficava em "Nada tocando", o player pulava de tela). Aqui vira um bitmap comum e
   * pequeno (até 300 px), uma vez só.
   */
  private fun legivel(b: Bitmap): Bitmap? = runCatching {
    val comum = if (android.os.Build.VERSION.SDK_INT >= 26 && b.config == Bitmap.Config.HARDWARE) b.copy(Bitmap.Config.ARGB_8888, false) else b
    val lado = maxOf(comum.width, comum.height)
    if (lado > 300) Bitmap.createScaledBitmap(comum, comum.width * 300 / lado, comum.height * 300 / lado, true) else comum
  }.getOrNull()

  fun ler(c: Context): Map<String, Any?>? {
    val f = faixa(c) ?: return null
    return mapOf(
      "titulo" to f.titulo,
      "artista" to f.artista,
      "app" to f.app,
      "pacote" to f.pacote,
      "tocando" to f.tocando,
      "arte" to f.arte?.let(::dataUri),
      "cor" to f.arte?.let(::corDominante),
    )
  }

  fun controlar(c: Context, op: String): Boolean {
    val t = escolhida(c)?.transportControls ?: return false
    when (op) {
      "play" -> { if (escolhida(c)?.playbackState?.state == PlaybackState.STATE_PLAYING) t.pause() else t.play() }
      "skip", "next" -> t.skipToNext()
      "previous" -> t.skipToPrevious()
      else -> return false
    }
    return true
  }

  private fun dataUri(b: Bitmap): String {
    val pequena = Bitmap.createScaledBitmap(b, 144, 144, true)
    val s = ByteArrayOutputStream()
    pequena.compress(Bitmap.CompressFormat.JPEG, 82, s)
    return "data:image/jpeg;base64," + Base64.encodeToString(s.toByteArray(), Base64.NO_WRAP)
  }

  /** A cor que manda na capa: média dos pixels mais saturados (o cinza não pinta o widget). */
  fun corDominante(b: Bitmap): String {
    val p = Bitmap.createScaledBitmap(b, 24, 24, true)
    var r = 0.0; var g = 0.0; var bl = 0.0; var peso = 0.0
    val hsv = FloatArray(3)
    for (x in 0 until p.width) for (y in 0 until p.height) {
      val px = p.getPixel(x, y)
      Color.colorToHSV(px, hsv)
      val w = (hsv[1] * hsv[1] * (0.3f + hsv[2])).toDouble() + 0.02
      r += Color.red(px) * w; g += Color.green(px) * w; bl += Color.blue(px) * w; peso += w
    }
    val cor = Color.rgb((r / peso).toInt(), (g / peso).toInt(), (bl / peso).toInt())
    return String.format("#%06X", 0xFFFFFF and cor)
  }

  // ── o widget acompanha a música ──────────────────────────────────────────

  private var pendente = false
  /** 01/12: o widget é nativo (MusicaWidget) — redesenha direto, sem acordar o JS. */
  fun avisarWidget(c: Context) {
    if (pendente) return
    pendente = true
    principal.postDelayed({ pendente = false; MusicaWidget.atualizar(c) }, 500)
  }

  private fun acompanhar(c: Context, controles: List<MediaController>) {
    for ((mc, cb) in callbacks) runCatching { mc.unregisterCallback(cb) }
    callbacks.clear()
    for (mc in controles) {
      val cb = object : MediaController.Callback() {
        override fun onMetadataChanged(metadata: MediaMetadata?) = avisarWidget(c)
        override fun onPlaybackStateChanged(state: PlaybackState?) = avisarWidget(c)
      }
      runCatching { mc.registerCallback(cb, principal); callbacks[mc] = cb }
    }
    avisarWidget(c)
  }

  fun ligar(c: Context) {
    if (ouvindo != null) return
    runCatching {
      val msm = c.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
      val l = MediaSessionManager.OnActiveSessionsChangedListener { lista -> acompanhar(c, lista ?: emptyList()) }
      msm.addOnActiveSessionsChangedListener(l, ComponentName(c, Escuta::class.java), principal)
      ouvindo = l
      acompanhar(c, sessoes(c))
    }
  }

  fun desligar(c: Context) {
    val l = ouvindo ?: return
    runCatching { (c.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager).removeOnActiveSessionsChangedListener(l) }
    ouvindo = null
    for ((mc, cb) in callbacks) runCatching { mc.unregisterCallback(cb) }
    callbacks.clear()
  }
}
