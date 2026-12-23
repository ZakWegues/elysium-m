package expo.modules.notificacoes

import android.content.BroadcastReceiver
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Color
import android.media.AudioManager
import android.media.AudioPlaybackConfiguration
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
    // O aviso do próprio Spotify ("Transmissão do status do dispositivo") só troca o nome quando a
    // FAIXA dele chegou depois da faixa da sessão. 22/12: antes valia a hora de qualquer aviso; o
    // "começou a tocar" vinha com o nome da música anterior e ela ficava no widget até pausar.
    val a = aviso
    if (a != null && mc.packageName in SPOTIFY && a.titulo.isNotBlank() && a.faixaEm > faixaDaSessaoEm && a.titulo != titulo) {
      titulo = a.titulo; artista = a.artista; album = a.album
      if (a.duracaoMs > 0) duracao = a.duracaoMs
      if (a.em >= (st?.lastPositionUpdateTime ?: 0L)) {
        tocando = a.tocando
        posicao = a.posicaoMs + if (a.tocando) SystemClock.elapsedRealtime() - a.em else 0L
      }
    }
    if (titulo.isBlank()) return null
    val bruta = md.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: md.getBitmap(MediaMetadata.METADATA_KEY_ART) ?: md.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
    return Faixa(titulo.take(120), artista.take(120), album.take(120), nomeDoApp(c, mc.packageName), mc.packageName, tocando, bruta?.let(::legivel), duracao.coerceAtLeast(0), posicao.coerceIn(0, if (duracao > 0) duracao else Long.MAX_VALUE))
  }

  /** Tocando (ou carregando) mas ainda sem o nome da faixa: ela chega já, não é hora de perguntar ao PC. */
  fun comecando(c: Context): Boolean {
    val mc = escolhida(c) ?: return false
    val s = mc.playbackState?.state
    return mc.metadata?.getString(MediaMetadata.METADATA_KEY_TITLE).isNullOrBlank() && (s == PlaybackState.STATE_PLAYING || s in TRANSICAO)
  }

  /** A posição de agora: a última informada + o tempo que passou × a velocidade. */
  private fun posicaoAgora(st: PlaybackState?): Long {
    if (st == null) return 0L
    if (st.state != PlaybackState.STATE_PLAYING || st.lastPositionUpdateTime <= 0) return st.position.coerceAtLeast(0)
    return (st.position + (SystemClock.elapsedRealtime() - st.lastPositionUpdateTime) * st.playbackSpeed).toLong().coerceAtLeast(0)
  }

  // ── o aviso do Spotify (Configurações → "Transmissão do status do dispositivo") ──────

  private class Aviso(val titulo: String, val artista: String, val album: String, val duracaoMs: Long, val posicaoMs: Long, val tocando: Boolean, val em: Long, val faixaEm: Long)
  @Volatile private var aviso: Aviso? = null
  /** Quando a sessão disse a faixa dela pela última vez. */
  @Volatile private var faixaDaSessaoEm = 0L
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
            i.getIntExtra("length", 0).toLong(), i.getIntExtra("playbackPosition", 0).toLong(), i.getBooleanExtra("playing", antes?.tocando ?: true), agora, agora,
          )
          "com.spotify.music.playbackstatechanged" -> antes?.let {
            Aviso(it.titulo, it.artista, it.album, it.duracaoMs, i.getIntExtra("playbackPosition", it.posicaoMs.toInt()).toLong(), i.getBooleanExtra("playing", it.tocando), agora, it.faixaEm)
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
      "posMs" to f.posicaoMs.toDouble(),
      "durMs" to f.duracaoMs.toDouble(),
    )
  }

  fun controlar(c: Context, op: String, tudo: Boolean = false): Boolean {
    val mc = escolhida(c, tudo) ?: return false
    val t = mc.transportControls
    // 23/12: "ir:<ms>", da barra arrastada no app.
    if (op.startsWith("ir:")) { t.seekTo((op.drop(3).toLongOrNull() ?: return false).coerceAtLeast(0)); return true }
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

  @Volatile private var marcado = false
  private val redesenhar = Runnable { marcado = false; ultimoContexto?.let { MusicaWidget.atualizar(it) } }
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
    // 22/12: o primeiro redesenho não é adiado pelos avisos seguintes (no começo da música vêm vários).
    if (!marcado) { marcado = true; principal.postDelayed(redesenhar, 120) }
    principal.removeCallbacks(redesenharDeNovo); principal.removeCallbacks(redesenharPorFim)
    principal.postDelayed(redesenharDeNovo, 1500)
    principal.postDelayed(redesenharPorFim, 4000)
  }

  private fun acompanhar(c: Context, controles: List<MediaController>) {
    for ((mc, cb) in callbacks) runCatching { mc.unregisterCallback(cb) }
    callbacks.clear()
    for (mc in controles.filter { it.packageName in SPOTIFY }) {
      val cb = object : MediaController.Callback() {
        override fun onMetadataChanged(metadata: MediaMetadata?) { faixaDaSessaoEm = SystemClock.elapsedRealtime(); avisarWidget(c) }
        override fun onPlaybackStateChanged(state: PlaybackState?) = avisarWidget(c)
        override fun onSessionDestroyed() = conferir(c)
      }
      runCatching { mc.registerCallback(cb, principal); callbacks[mc] = cb }
    }
    vista = retrato(controles)
    avisarWidget(c)
  }

  // ── o reforço (22/12, "detectar na hora e estar sempre pronto") ─────────────────────

  /** O que o Spotify mostrava na última conferida: sessão, estado e faixa. */
  private var vista = ""
  private fun retrato(l: List<MediaController>) = l.filter { it.packageName in SPOTIFY }.joinToString("|") {
    "${it.sessionToken.hashCode()}:${it.playbackState?.state}:${it.metadata?.getString(MediaMetadata.METADATA_KEY_TITLE)}"
  }

  /** Relê as sessões; se algo mudou sem aviso, volta a acompanhar e redesenha. */
  private fun conferir(c: Context) {
    val l = sessoes(c)
    if (retrato(l) != vista) acompanhar(c, l)
  }

  /** Qualquer som que começa ou para no aparelho faz conferir o Spotify, mesmo sem aviso da sessão. */
  private var som: AudioManager.AudioPlaybackCallback? = null
  private fun ouvirSom(c: Context) {
    if (som != null) return
    val confere = Runnable { conferir(c) }
    val cb = object : AudioManager.AudioPlaybackCallback() {
      override fun onPlaybackConfigChanged(configs: MutableList<AudioPlaybackConfiguration>?) {
        principal.removeCallbacks(confere)
        principal.postDelayed(confere, 300)
      }
    }
    runCatching { (c.getSystemService(Context.AUDIO_SERVICE) as AudioManager).registerAudioPlaybackCallback(cb, principal); som = cb }
  }

  /** Desbloqueou: a música se confere na hora e o clima se renova se a leitura passou de 20 min. */
  private var desbloqueio: BroadcastReceiver? = null
  private var climaEm = 0L
  private fun ouvirDesbloqueio(c: Context) {
    if (desbloqueio != null) return
    val r = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context, i: Intent) {
        MusicaWidget.atualizar(c)
        val agora = SystemClock.elapsedRealtime()
        if (climaEm == 0L || agora - climaEm > 20 * 60_000) { climaEm = agora; renovarClima(c) }
      }
    }
    val f = IntentFilter(Intent.ACTION_USER_PRESENT)
    runCatching {
      if (Build.VERSION.SDK_INT >= 33) c.registerReceiver(r, f, Context.RECEIVER_NOT_EXPORTED) else c.registerReceiver(r, f)
      desbloqueio = r
    }
  }

  /** O widget de clima é do app (JS): pede a ele a atualização que o Android só daria de hora em hora. */
  private fun renovarClima(c: Context) {
    val alvo = ComponentName(c.packageName, "${c.packageName}.widget.Clima")
    val ids = runCatching { AppWidgetManager.getInstance(c).getAppWidgetIds(alvo) }.getOrNull() ?: return
    if (ids.isEmpty()) return
    runCatching { c.sendBroadcast(Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).setComponent(alvo).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)) }
  }

  fun ligar(c: Context) {
    if (ouvindo == null) runCatching {
      val msm = c.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
      val l = MediaSessionManager.OnActiveSessionsChangedListener { lista -> acompanhar(c, lista ?: emptyList()) }
      msm.addOnActiveSessionsChangedListener(l, ComponentName(c, Escuta::class.java), principal)
      ouvindo = l
      acompanhar(c, sessoes(c))
    }
    ouvirSpotify(c)
    ouvirSom(c)
    ouvirDesbloqueio(c)
  }

  fun desligar(c: Context) {
    ouvindo?.let { l -> runCatching { (c.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager).removeOnActiveSessionsChangedListener(l) } }
    ouvindo = null
    for ((mc, cb) in callbacks) runCatching { mc.unregisterCallback(cb) }
    callbacks.clear()
    pararDeOuvirSpotify(c)
    som?.let { runCatching { (c.getSystemService(Context.AUDIO_SERVICE) as AudioManager).unregisterAudioPlaybackCallback(it) } }
    som = null
    desbloqueio?.let { runCatching { c.unregisterReceiver(it) } }
    desbloqueio = null
  }
}
