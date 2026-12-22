package expo.modules.notificacoes

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Color
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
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

  /** 22/12: `tudo` = a Academia mostra o que toca de qualquer app (o widget e o player seguem só no Spotify). */
  private fun sessoes(c: Context, tudo: Boolean = false): List<MediaController> = runCatching {
    val msm = c.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
    msm.getActiveSessions(ComponentName(c, Escuta::class.java)).filter { tudo || it.packageName in SPOTIFY }
  }.getOrDefault(emptyList())

  private val TRANSICAO = setOf(PlaybackState.STATE_BUFFERING, PlaybackState.STATE_CONNECTING, PlaybackState.STATE_SKIPPING_TO_NEXT, PlaybackState.STATE_SKIPPING_TO_PREVIOUS, PlaybackState.STATE_SKIPPING_TO_QUEUE_ITEM)

  /**
   * A sessão que importa. 02/12 (o dono: "só troca a música se eu pausar e despausar"): na troca de
   * faixa o Spotify passa por "carregando/pulando" — antes isso caía em "a primeira da lista" e lia
   * o estado velho. Agora: a que toca; senão a que está trocando; senão a mexida mais recente.
   */
  private fun escolhida(c: Context, tudo: Boolean = false): MediaController? {
    val todas = sessoes(c, tudo)
    return todas.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING }
      ?: todas.firstOrNull { it.playbackState?.state in TRANSICAO }
      ?: todas.maxByOrNull { it.playbackState?.lastPositionUpdateTime ?: 0L }
  }

  /** A faixa do celular, crua (o widget nativo desenha a capa direto do bitmap). Tempos em ms. */
  data class Faixa(
    val titulo: String, val artista: String, val album: String, val app: String, val pacote: String,
    val tocando: Boolean, val arte: Bitmap?, val duracaoMs: Long, val posicaoMs: Long,
  )

  private val APPS = mapOf(
    "com.google.android.youtube" to "YouTube", "com.google.android.apps.youtube.music" to "YouTube Music", "deezer.android.app" to "Deezer",
    "com.amazon.mp3" to "Amazon Music", "com.apple.android.music" to "Apple Music", "com.soundcloud.android" to "SoundCloud", "com.android.chrome" to "Chrome",
  )

  /** O nome do app; o Android pode escondê-lo, e aí fica só o que se conhece. */
  private fun nomeDoApp(c: Context, pacote: String): String = if (pacote in SPOTIFY) "Spotify" else APPS[pacote]
    ?: runCatching { c.packageManager.getApplicationLabel(c.packageManager.getApplicationInfo(pacote, 0)).toString() }.getOrDefault("")

  fun faixa(c: Context, tudo: Boolean = false): Faixa? {
    val mc = escolhida(c, tudo) ?: return null
    val md = mc.metadata ?: return null
    var titulo = md.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty()
    var artista = md.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: md.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST).orEmpty()
    var album = md.getString(MediaMetadata.METADATA_KEY_ALBUM).orEmpty()
    var duracao = md.getLong(MediaMetadata.METADATA_KEY_DURATION)
    val st = mc.playbackState
    var tocando = st?.state == PlaybackState.STATE_PLAYING || st?.state in TRANSICAO
    var posicao = posicaoAgora(st)
    // O aviso do próprio Spotify ("Transmissão do status do dispositivo") é o mais novo: se ele
    // chegou depois da sessão e fala de outra faixa, o nome e o tempo vêm dele (a capa, da sessão).
    val a = aviso
    if (a != null && mc.packageName in SPOTIFY && a.titulo.isNotBlank() && a.em >= (st?.lastPositionUpdateTime ?: 0L) && a.titulo != titulo) {
      titulo = a.titulo; artista = a.artista; album = a.album
      if (a.duracaoMs > 0) duracao = a.duracaoMs
      tocando = a.tocando
      posicao = a.posicaoMs + if (a.tocando) SystemClock.elapsedRealtime() - a.em else 0L
    }
    if (titulo.isBlank()) return null
    val bruta = md.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: md.getBitmap(MediaMetadata.METADATA_KEY_ART) ?: md.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
    return Faixa(titulo.take(120), artista.take(120), album.take(120), nomeDoApp(c, mc.packageName), mc.packageName, tocando, bruta?.let(::legivel), duracao.coerceAtLeast(0), posicao.coerceIn(0, if (duracao > 0) duracao else Long.MAX_VALUE))
  }

  /** A posição de agora: a última informada + o tempo que passou × a velocidade. */
  private fun posicaoAgora(st: PlaybackState?): Long {
    if (st == null) return 0L
    if (st.state != PlaybackState.STATE_PLAYING || st.lastPositionUpdateTime <= 0) return st.position.coerceAtLeast(0)
    return (st.position + (SystemClock.elapsedRealtime() - st.lastPositionUpdateTime) * st.playbackSpeed).toLong().coerceAtLeast(0)
  }

  // ── o aviso do Spotify (Configurações → "Transmissão do status do dispositivo") ──────

  private class Aviso(val titulo: String, val artista: String, val album: String, val duracaoMs: Long, val posicaoMs: Long, val tocando: Boolean, val em: Long)
  @Volatile private var aviso: Aviso? = null
  private var receptor: BroadcastReceiver? = null

  private fun ouvirSpotify(c: Context) {
    if (receptor != null) return
    val r = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context, i: Intent) {
        val agora = SystemClock.elapsedRealtime()
        val antes = aviso
        aviso = when (i.action) {
          "com.spotify.music.metadatachanged" -> Aviso(
            i.getStringExtra("track").orEmpty(), i.getStringExtra("artist").orEmpty(), i.getStringExtra("album").orEmpty(),
            i.getIntExtra("length", 0).toLong(), i.getIntExtra("playbackPosition", 0).toLong(), i.getBooleanExtra("playing", antes?.tocando ?: true), agora,
          )
          "com.spotify.music.playbackstatechanged" -> antes?.let {
            Aviso(it.titulo, it.artista, it.album, it.duracaoMs, i.getIntExtra("playbackPosition", it.posicaoMs.toInt()).toLong(), i.getBooleanExtra("playing", it.tocando), agora)
          } ?: antes
          else -> antes
        }
        avisarWidget(ctx)
      }
    }
    val f = IntentFilter().apply {
      addAction("com.spotify.music.metadatachanged")
      addAction("com.spotify.music.playbackstatechanged")
      addAction("com.spotify.music.queuechanged")
    }
    runCatching {
      if (Build.VERSION.SDK_INT >= 33) c.registerReceiver(r, f, Context.RECEIVER_EXPORTED) else c.registerReceiver(r, f)
      receptor = r
    }
  }

  private fun pararDeOuvirSpotify(c: Context) {
    receptor?.let { runCatching { c.unregisterReceiver(it) } }
    receptor = null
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

  fun ler(c: Context, tudo: Boolean = false): Map<String, Any?>? {
    val f = faixa(c, tudo) ?: return null
    return mapOf(
      "titulo" to f.titulo,
      "artista" to f.artista,
      "app" to f.app,
      "pacote" to f.pacote,
      "tocando" to f.tocando,
      "arte" to f.arte?.let(::dataUri),
      "cor" to f.arte?.let(::corDominante),
      "cores" to f.arte?.let(::coresDominantes),
    )
  }

  fun controlar(c: Context, op: String, tudo: Boolean = false): Boolean {
    val mc = escolhida(c, tudo) ?: return false
    val t = mc.transportControls
    when (op) {
      "play" -> { if (mc.playbackState?.state == PlaybackState.STATE_PLAYING) t.pause() else t.play() }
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

  /**
   * 09/12 — até 4 cores da capa (o gradiente vivo do app e o fundo do widget). A mesma conta do
   * coresDominantes do PC (src/services/corDaCapa.ts): 12 faixas de matiz, cada uma pesa pela
   * vivacidade; as com presença (≥ 7%) viram uma cor cada, da mais forte para a mais fraca.
   */
  fun coresDominantes(b: Bitmap): List<String> {
    val p = Bitmap.createScaledBitmap(b, 24, 24, true)
    val r = DoubleArray(12); val g = DoubleArray(12); val bl = DoubleArray(12); val w = DoubleArray(12)
    var total = 0.0
    val hsv = FloatArray(3)
    for (x in 0 until p.width) for (y in 0 until p.height) {
      val px = p.getPixel(x, y)
      if (Color.alpha(px) < 128) continue
      Color.colorToHSV(px, hsv)
      if (hsv[1] < 0.18f || hsv[2] < 40f / 255f) continue
      val k = (hsv[0] / 30f).toInt().coerceIn(0, 11)
      val peso = (hsv[1] * hsv[1] * (0.3f + hsv[2])).toDouble()
      r[k] += Color.red(px) * peso; g[k] += Color.green(px) * peso; bl[k] += Color.blue(px) * peso; w[k] += peso; total += peso
    }
    if (total <= 0.0) return listOf(corDominante(b))
    return (0 until 12).filter { w[it] / total >= 0.07 }.sortedByDescending { w[it] }.take(4).map {
      String.format("#%06X", 0xFFFFFF and Color.rgb((r[it] / w[it]).toInt(), (g[it] / w[it]).toInt(), (bl[it] / w[it]).toInt()))
    }.ifEmpty { listOf(corDominante(b)) }
  }

  // ── o widget acompanha a música ──────────────────────────────────────────

  private val redesenhar = Runnable { ultimoContexto?.let { MusicaWidget.atualizar(it) } }
  private val redesenharDeNovo = Runnable { ultimoContexto?.let { MusicaWidget.atualizar(it) } }
  private val redesenharPorFim = Runnable { ultimoContexto?.let { MusicaWidget.atualizar(it) } }
  @Volatile private var ultimoContexto: Context? = null

  /**
   * O widget é nativo (MusicaWidget) — redesenha direto, sem acordar o JS. 02/12: em vez de
   * descartar os avisos seguidos (o último, com a faixa nova, se perdia), redesenha logo e de novo
   * em 1,5 s e 4 s — a capa e o nome do Spotify às vezes chegam depois do primeiro aviso.
   */
  fun avisarWidget(c: Context) {
    ultimoContexto = c.applicationContext
    principal.removeCallbacks(redesenhar); principal.removeCallbacks(redesenharDeNovo); principal.removeCallbacks(redesenharPorFim)
    principal.postDelayed(redesenhar, 250)
    principal.postDelayed(redesenharDeNovo, 1500)
    principal.postDelayed(redesenharPorFim, 4000)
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
    ouvirSpotify(c)
  }

  fun desligar(c: Context) {
    val l = ouvindo ?: return
    runCatching { (c.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager).removeOnActiveSessionsChangedListener(l) }
    ouvindo = null
    for ((mc, cb) in callbacks) runCatching { mc.unregisterCallback(cb) }
    callbacks.clear()
    pararDeOuvirSpotify(c)
  }
}
