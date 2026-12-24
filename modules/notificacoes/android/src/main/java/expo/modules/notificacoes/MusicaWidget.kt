package expo.modules.notificacoes

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Rect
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
 * 23/12 ("mediano para baixo"): a capa enche o widget e se desfaz na cor dela, com botões cheios.
 * Cinco tamanhos, cada um com o seu layout (escolhido pelo tamanho que o launcher informa):
 *  - 2×1 (`elysium_musica`): a capa atrás, nome ↔ artista e play;
 *  - 3×1 (`elysium_musica_medio`) e 4×1 (`elysium_musica_largo`): capa à esquerda, barra e os três botões;
 *  - 2×2 (`elysium_musica_quadrado`): capa em cima, nome, artista, barra e os três botões;
 *  - 4×2 (`elysium_musica_grande`): capa à esquerda, com o tempo.
 * O texto encolhe para caber inteiro; sem capa, um disco.
 *
 * Animações (todas param quando pausa): nos de uma linha, nome e artista alternam a cada 3,5 s; a
 * capa cruza com a nova quando a faixa troca; o tempo anda sozinho (Chronometer) e a barra se acerta
 * a cada 10 s com a tela ligada.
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

    /** `capa`: até onde ela vai (do alto no quadrado, da esquerda nos deitados; 1 = o widget inteiro). */
    private enum class Tamanho(val layout: Int, val capa: Float, val emPe: Boolean, val gira: Boolean, val temBarra: Boolean, val temTempo: Boolean) {
      PEQUENO(R.layout.elysium_musica, 1f, false, true, false, false),
      MEDIO(R.layout.elysium_musica_medio, 0.34f, false, true, true, false),
      LARGO(R.layout.elysium_musica_largo, 0.34f, false, true, true, false),
      QUADRADO(R.layout.elysium_musica_quadrado, 0.66f, true, false, true, false),
      GRANDE(R.layout.elysium_musica_grande, 0.56f, false, false, true, true),
    }

    private fun tamanho(largDp: Int, altDp: Int) = when {
      altDp >= 145 && largDp >= 220 -> Tamanho.GRANDE
      altDp >= 128 && largDp < 220 -> Tamanho.QUADRADO
      largDp >= 285 -> Tamanho.LARGO
      largDp >= 200 -> Tamanho.MEDIO
      else -> Tamanho.PEQUENO
    }

    // ── desenho ──────────────────────────────────────────────────────────────

    private fun desenhar(c: Context, id: Int, op: Bundle, t: Tocando?, prefs: android.content.SharedPreferences): RemoteViews {
      val d = c.resources.displayMetrics.density
      val largDp = op.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 180).coerceAtLeast(110)
      val altDp = op.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 60).coerceIn(40, 260)
      val tam = tamanho(largDp, altDp)
      val liso = basico(c)
      val cores = if (liso != null) Cores(liso.fraco, intArrayOf(liso.fundo, liso.fundo))
        else coresDaCapa(t?.arte?.let(Midia::corDominante), t?.arte?.let(Midia::coresDominantes))
      val rv = RemoteViews(c.packageName, tam.layout)

      // O desenho vai menor que o real (até 540 px de largura, mesma proporção) e a tela estica: no
      // tamanho real ele passava do limite do Android e a atualização inteira era recusada.
      val escala = minOf(1f, 540f / (largDp * d))
      val pintura = pintar((largDp * d * escala).toInt(), (altDp * d * escala).toInt(), 26 * d * escala, tam, t?.arte, cores)

      // A capa cruza com a nova quando a faixa troca: vai no lado escondido do ViewFlipper.
      val chave = t?.let { "${it.titulo}\u0000${it.artista}" } ?: ""
      val trocou = prefs.getString("faixa_$id", null) != chave
      var lado = prefs.getInt("lado_$id", 0)
      if (trocou) lado = 1 - lado
      rv.setInt(R.id.em_capas, "setBackgroundResource", 0)
      rv.setImageViewBitmap(if (lado == 0) R.id.em_capa_a else R.id.em_capa_b, pintura)
      rv.setDisplayedChild(R.id.em_capas, lado)
      prefs.edit().putString("faixa_$id", chave).putInt("lado_$id", lado).apply()

      vestirTextos(rv, tam, liso)
      val girando = t?.tocando == true
      rv.setTextViewText(R.id.em_titulo, t?.titulo ?: "Bora de música?")
      rv.setTextViewText(R.id.em_artista, if (t == null) "Toque para escolher" else t.artista.ifBlank { "Spotify" })
      if (tam.gira) {
        // Nome ↔ artista. Faixa nova ou pausado, volta para o nome.
        rv.setInt(R.id.em_textos, "setFlipInterval", if (girando) 3500 else 3_600_000)
        if (trocou || !girando) rv.setDisplayedChild(R.id.em_textos, 0)
      }
      if (tam.temBarra) {
        rv.setViewVisibility(R.id.em_barra, if (t != null && t.duracaoMs > 0) View.VISIBLE else View.GONE)
        rv.setProgressBar(R.id.em_barra, 1000, progresso(t), false)
      }
      if (tam.temTempo) {
        rv.setChronometer(R.id.em_tempo, SystemClock.elapsedRealtime() - (t?.posicaoMs ?: 0L), null, girando)
        rv.setViewVisibility(R.id.em_tempo, if (t != null) View.VISIBLE else View.GONE)
        rv.setTextViewText(R.id.em_total, if (t != null && t.duracaoMs > 0) mmss(t.duracaoMs) else "")
      }

      // Toques: o texto e a capa abrem o player do ELYSIUM; os botões mexem direto no Spotify.
      rv.setOnClickPendingIntent(R.id.em_texto, abrir(c))
      rv.setOnClickPendingIntent(R.id.em_capas, abrir(c))
      rv.setViewVisibility(R.id.em_play, if (t != null) View.VISIBLE else View.GONE)
      if (t != null) {
        rv.setImageViewResource(R.id.em_play, if (t.tocando) R.drawable.elysium_m_pause else R.drawable.elysium_m_play)
        rv.setInt(R.id.em_play, "setColorFilter", if (liso == null) cores.tons[0] else if (liso.claro) Color.WHITE else liso.fundo)
        rv.setOnClickPendingIntent(R.id.em_play, botao(c, "play", t.fonte, 1))
      }
      if (tam != Tamanho.PEQUENO) {
        val vis = if (t != null) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.em_prox, vis)
        rv.setViewVisibility(R.id.em_ant, vis)
        if (t != null) {
          rv.setOnClickPendingIntent(R.id.em_prox, botao(c, "skip", t.fonte, 3))
          rv.setOnClickPendingIntent(R.id.em_ant, botao(c, "previous", t.fonte, 2))
        }
      }
      return rv
    }

    /** As cores das letras, da barra e dos botões. Sempre postas: o layout reaproveitado guarda as do design anterior. */
    private fun vestirTextos(rv: RemoteViews, tam: Tamanho, liso: Basico?) {
      val forte = liso?.texto ?: Color.WHITE
      val fraca = liso?.fraco ?: Color.parseColor("#E6FFFFFF")
      rv.setTextColor(R.id.em_titulo, forte); rv.setTextColor(R.id.em_artista, fraca)
      if (tam.temTempo) { rv.setTextColor(R.id.em_tempo, fraca); rv.setTextColor(R.id.em_total, fraca) }
      if (tam != Tamanho.PEQUENO) { rv.setInt(R.id.em_ant, "setColorFilter", forte); rv.setInt(R.id.em_prox, "setColorFilter", forte) }
      rv.setInt(R.id.em_play, "setBackgroundResource", if (liso?.claro == true) R.drawable.elysium_pilula_escura else R.drawable.elysium_pilula)
      if (tam.temBarra && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        rv.setColorStateList(R.id.em_barra, "setProgressTintList", ColorStateList.valueOf(forte))
        rv.setColorStateList(R.id.em_barra, "setProgressBackgroundTintList", ColorStateList.valueOf(forte))
      }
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
        if (tam.temTempo) rv.setChronometer(R.id.em_tempo, SystemClock.elapsedRealtime() - f.posicaoMs, null, true)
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

    private class Cores(val acento: Int, val tons: IntArray)

    /** 24/12: o design Básico deste widget (superfície do tema, claro ou escuro). Null = Colorido. */
    private class Basico(val fundo: Int, val texto: Int, val fraco: Int) { val claro = luminancia(fundo) > 0.4 }
    private fun basico(c: Context): Basico? = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("basico", null)
      ?.split(",")?.mapNotNull { runCatching { Color.parseColor(it) }.getOrNull() }?.takeIf { it.size == 3 }?.let { Basico(it[0], it[1], it[2]) }

    /** O app avisa quando o design ou o tema muda; vazio = Colorido. */
    fun vestir(c: Context, cores: List<String>) {
      val novo = if (cores.size == 3) cores.joinToString(",") else null
      val p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      if (p.getString("basico", null) == novo) return
      p.edit().putString("basico", novo).apply()
      atualizar(c)
    }

    /** A cor da capa "acesa" (o fundo rico vem dos `tons`, como o `paletaViva` de src/widgets/icones.ts). */
    private fun coresDaCapa(hex: String?, varias: List<String>? = null): Cores {
      val base = runCatching { Color.parseColor(hex) }.getOrNull()
        ?: return Cores(Color.parseColor("#B9A6FF"), intArrayOf(Color.parseColor("#4F2FB0"), Color.parseColor("#7A2F96"), Color.parseColor("#5B3FD6"), Color.parseColor("#1A1240")))
      val hsv = FloatArray(3).also { Color.colorToHSV(base, it) }
      val h = hsv[0]
      val s = (hsv[1] * 1.25f).coerceIn(0.45f, 0.9f)
      return Cores(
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

    /** O widget inteiro: a cor da capa, a capa até a borda se desfazendo nela, e a borda de luz. */
    private fun pintar(larg: Int, alt: Int, raio: Float, tam: Tamanho, arte: Bitmap?, cores: Cores): Bitmap {
      val w = larg.coerceAtLeast(1).toFloat(); val h = alt.coerceAtLeast(1).toFloat()
      val b = Bitmap.createBitmap(w.toInt(), h.toInt(), Bitmap.Config.ARGB_8888)
      val tela = Canvas(b)
      val chao = cores.tons[0]; val fim = cores.tons[1]
      val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
      val tudo = RectF(0f, 0f, w, h)
      fun veu(vararg paradas: Pair<Float, Int>) {
        p.shader = LinearGradient(0f, 0f, if (tam.emPe) 0f else w, if (tam.emPe) h else 0f, paradas.map { it.second }.toIntArray(), paradas.map { it.first }.toFloatArray(), Shader.TileMode.CLAMP)
        tela.drawRect(tudo, p); p.shader = null
      }
      val ate = tam.capa
      if (arte != null) {
        val onde = if (tam.emPe) RectF(0f, 0f, w, h * ate) else RectF(0f, 0f, w * ate, h)
        // Corta o meio da capa na proporção do lugar.
        val prop = onde.width() / onde.height()
        val cw = minOf(arte.width.toFloat(), arte.height * prop); val ch = cw / prop
        val x = (arte.width - cw) / 2; val y = (arte.height - ch) / 2
        tela.drawBitmap(arte, Rect(x.toInt(), y.toInt(), (x + cw).toInt(), (y + ch).toInt()), onde, p)
        // O véu já está cheio antes da borda da capa: não sobra emenda.
        if (ate >= 1f) veu(0f to comAlfa(chao, 205), 1f to comAlfa(chao, 150))
        else veu(0f to comAlfa(chao, 0), ate * 0.25f to comAlfa(chao, 0), ate * 0.65f to comAlfa(chao, 128), ate * 0.93f to chao, 1f to fim)
      } else {
        veu(0f to chao, 1f to fim)
        val r = if (tam.emPe) w * 0.5f else h * (if (tam == Tamanho.GRANDE) 0.6f else 0.85f)
        if (tam.emPe) disco(tela, w - r * 0.55f, r * 0.55f, r, cores.acento, chao) else disco(tela, if (tam == Tamanho.PEQUENO) w * 0.8f else r * 0.55f, h / 2, r, cores.acento, chao)
        if (tam == Tamanho.PEQUENO) veu(0f to comAlfa(chao, 255), 0.5f to comAlfa(chao, 200), 1f to comAlfa(chao, 60))
      }
      // A borda de luz: 1 px por dentro, clara no alto, sumindo embaixo.
      val aro = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeWidth = maxOf(1f, w / 360f)
        shader = LinearGradient(0f, 0f, 0f, h, Color.argb(90, 255, 255, 255), Color.argb(14, 255, 255, 255), Shader.TileMode.CLAMP)
      }
      val m = aro.strokeWidth / 2
      tela.drawRoundRect(RectF(m, m, w - m, h - m), raio - m, raio - m, aro)
      // Os cantos.
      val pronto = Bitmap.createBitmap(b.width, b.height, Bitmap.Config.ARGB_8888)
      Canvas(pronto).drawRoundRect(tudo, raio, raio, Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = BitmapShader(b, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP) })
      return pronto
    }

    /** Sem capa: um disco de vinil com o rótulo na cor. */
    private fun disco(tela: Canvas, x: Float, y: Float, r: Float, claro: Int, escuro: Int) {
      val p = Paint(Paint.ANTI_ALIAS_FLAG)
      p.shader = RadialGradient(x - r * 0.3f, y - r * 0.4f, r * 1.6f, Color.parseColor("#4A4652"), Color.parseColor("#0B0A0E"), Shader.TileMode.CLAMP)
      tela.drawCircle(x, y, r, p); p.shader = null
      p.style = Paint.Style.STROKE; p.strokeWidth = r * 0.014f; p.color = Color.argb(24, 255, 255, 255)
      for (k in 1..5) tela.drawCircle(x, y, r * (0.45f + k * 0.09f), p)
      p.style = Paint.Style.FILL
      p.shader = LinearGradient(x - r * 0.4f, y - r * 0.4f, x + r * 0.4f, y + r * 0.4f, claro, escuro, Shader.TileMode.CLAMP)
      tela.drawCircle(x, y, r * 0.4f, p); p.shader = null
      p.color = Color.parseColor("#0B0A0E"); tela.drawCircle(x, y, r * 0.07f, p)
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
