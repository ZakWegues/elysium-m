package expo.modules.lume

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.Drawable
import android.view.View
import android.view.animation.LinearInterpolator
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.min
import kotlin.math.sin

/** dp → px */
internal fun Context.dp(v: Float) = v * resources.displayMetrics.density

/** A cor com outra transparência (0–255). */
internal fun comAlfa(cor: Int, a: Int) = Color.argb(a, Color.red(cor), Color.green(cor), Color.blue(cor))

/** As cores do design escolhido no app (Galático, Básico ou Colorido). */
internal class Pele(c: Context) {
  val ceu = intArrayOf(Config.cor(c, "ceu0"), Config.cor(c, "ceu1"), Config.cor(c, "ceu2"))
  val selo0 = Config.cor(c, "selo0"); val selo1 = Config.cor(c, "selo1"); val seta = Config.cor(c, "seta")
  val texto = Config.cor(c, "texto"); val fraco = Config.cor(c, "fraco"); val borda = Config.cor(c, "borda"); val campo = Config.cor(c, "campo")
  val destaque = Config.cor(c, "destaque"); val sobre = Config.cor(c, "sobre")
  /** Transparente = sem estrelas. */
  val estrelas = Config.cor(c, "estrelas")
}

/**
 * O ícone do Lume: a seta no disco. Trabalhando ou ouvindo (`energia`), uma cauda de cometa dá a
 * volta nele. Parado não anima nada (bateria). Os toques ficam no serviço.
 */
@SuppressLint("ViewConstructor")
internal class LumeView(ctx: Context, private var pele: Pele) : View(ctx) {
  private val cheio = Paint(Paint.ANTI_ALIAS_FLAG)
  private val traco = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
  private val seta = Path()
  private val arco = RectF()
  private var giro = 0f
  private val gira = ValueAnimator.ofFloat(0f, 360f).apply {
    duration = 1500; repeatCount = ValueAnimator.INFINITE; interpolator = LinearInterpolator()
    addUpdateListener { giro = it.animatedValue as Float; invalidate() }
  }
  var energia = 0f
    set(v) { field = v; animar() }

  fun vestir(p: Pele) { pele = p; onSizeChanged(width, height, 0, 0); invalidate() }
  private fun animar() { if (energia > 0f && isAttachedToWindow) { if (!gira.isStarted) gira.start() } else gira.cancel(); invalidate() }
  override fun onAttachedToWindow() { super.onAttachedToWindow(); animar() }
  override fun onDetachedFromWindow() { gira.cancel(); super.onDetachedFromWindow() }
  override fun onVisibilityAggregated(v: Boolean) { super.onVisibilityAggregated(v); if (v) animar() else gira.cancel() }

  override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) {
    val u = min(w, h) / 48f
    cheio.shader = LinearGradient(0f, 0f, w.toFloat(), h.toFloat(), pele.selo0, pele.selo1, Shader.TileMode.CLAMP)
    // A mesma seta do app (24×24), no meio do disco.
    fun x(v: Float) = w / 2f + (v - 11.6f) * 1.08f * u
    fun y(v: Float) = h / 2f + (v - 11.2f) * 1.08f * u
    seta.reset(); seta.moveTo(x(4f), y(3f)); seta.lineTo(x(20f), y(10f)); seta.lineTo(x(13f), y(12.5f)); seta.lineTo(x(10f), y(20f)); seta.close()
  }

  override fun onDraw(c: Canvas) {
    val cx = width / 2f; val cy = height / 2f; val u = min(width, height) / 48f
    c.drawCircle(cx, cy, 20.5f * u, cheio)
    traco.shader = null; traco.color = pele.borda; traco.strokeWidth = 1.2f * u
    c.drawCircle(cx, cy, 20.5f * u, traco)
    if (Color.alpha(pele.estrelas) > 0) {
      ponto.color = comAlfa(Color.WHITE, 220); c.drawCircle(cx + 10.5f * u, cy - 9.5f * u, 1.4f * u, ponto)
      ponto.color = comAlfa(Color.WHITE, 170); c.drawCircle(cx - 11.5f * u, cy + 8.5f * u, 1.1f * u, ponto)
    }
    ponto.color = pele.seta; c.drawPath(seta, ponto)
    traco.color = pele.seta; traco.strokeWidth = 1.6f * u; c.drawPath(seta, traco)
    if (energia <= 0f) return
    val r = 22.4f * u
    arco.set(cx - r, cy - r, cx + r, cy + r)
    traco.color = comAlfa(pele.destaque, 105); traco.strokeWidth = 1.5f * u; c.drawArc(arco, giro - 150f, 62f, false, traco)
    traco.color = pele.destaque; traco.strokeWidth = 2.8f * u; c.drawArc(arco, giro - 90f, 88f, false, traco)
  }
  private val ponto = Paint(Paint.ANTI_ALIAS_FLAG)
}

/**
 * A barrinha no canto de baixo, à esquerda, acompanhando a curva da tela. Parada, não anima nada.
 * Tocar nela traz a bolota.
 */
@SuppressLint("ViewConstructor")
internal class CantoView(ctx: Context, private var pele: Pele, private val raioDoCanto: Float) : View(ctx) {
  private val traco = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeWidth = ctx.dp(4f) }
  private val brilho = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeWidth = ctx.dp(6f); maskFilter = BlurMaskFilter(ctx.dp(3f), BlurMaskFilter.Blur.NORMAL) }
  private val oval = RectF()

  init { setLayerType(LAYER_TYPE_SOFTWARE, null) }
  fun vestir(p: Pele) { pele = p; invalidate() }

  override fun onDraw(c: Canvas) {
    val w = width.toFloat(); val h = height.toFloat()
    val raio = raioDoCanto.coerceAtLeast(context.dp(20f))
    val r = raio - context.dp(3f)
    // O círculo do canto da tela tem centro em (raio, h − raio). Só o trecho que cabe na view, com
    // margem para a ponta redonda e o brilho não baterem na borda.
    val k = ((raio - min(w, h) + context.dp(5f)) / r).coerceIn(0f, 0.66f)
    val de = Math.toDegrees(asin(k.toDouble())).toFloat()
    val ate = Math.toDegrees(acos(k.toDouble())).toFloat()
    oval.set(raio - r, h - raio - r, raio + r, h - raio + r)
    val cores = LinearGradient(0f, 0f, w, h, pele.destaque, pele.selo1, Shader.TileMode.CLAMP)
    traco.shader = cores; brilho.shader = cores
    brilho.alpha = 120; traco.alpha = 235
    c.drawArc(oval, 90f + de, ate - de, false, brilho)
    c.drawArc(oval, 90f + de, ate - de, false, traco)
  }
}

/** O fundo do painel: o céu do design, com poucas estrelas nas beiradas, longe do texto. */
internal class CeuDrawable(private val pele: Pele, private val raio: Float, private val dp: Float) : Drawable() {
  private val fundo = Paint(Paint.ANTI_ALIAS_FLAG)
  private val linha = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = dp; color = pele.borda }
  private val ponto = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = comAlfa(pele.estrelas, if (Color.alpha(pele.estrelas) > 0) 140 else 0) }
  private val caixa = RectF()
  override fun onBoundsChange(b: Rect) {
    caixa.set(b); caixa.inset(dp / 2, dp / 2)
    fundo.shader = LinearGradient(b.left.toFloat(), b.top.toFloat(), b.right.toFloat(), b.bottom.toFloat(), pele.ceu, null, Shader.TileMode.CLAMP)
  }
  override fun draw(c: Canvas) {
    c.drawRoundRect(caixa, raio, raio, fundo)
    if (ponto.alpha > 0) for ((x, y, r) in ESTRELAS) c.drawCircle(caixa.left + caixa.width() * x, caixa.top + caixa.height() * y, r * dp, ponto)
    c.drawRoundRect(caixa, raio, raio, linha)
  }
  override fun getOutline(o: Outline) { o.setRoundRect(bounds, raio) }
  override fun setAlpha(a: Int) {}
  override fun setColorFilter(f: ColorFilter?) {}
  @Deprecated("exigido pelo Drawable") override fun getOpacity() = PixelFormat.TRANSLUCENT
  private companion object { val ESTRELAS = listOf(Triple(0.035f, 0.1f, 2f), Triple(0.62f, 0.07f, 2.4f), Triple(0.97f, 0.47f, 1.8f), Triple(0.02f, 0.58f, 1.6f), Triple(0.96f, 0.93f, 2f)) }
}

/** As ondas de quando ela está ouvindo: barrinhas que seguem o volume da voz. */
@SuppressLint("ViewConstructor")
internal class OndaView(ctx: Context, var cor: Int) : View(ctx) {
  private val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeCap = Paint.Cap.ROUND; strokeWidth = ctx.dp(4f) }
  private val alturas = FloatArray(9) { 0.15f }
  private var t = 0f
  private var nivel = 0f
  private val anda = ValueAnimator.ofFloat(0f, 1f).apply {
    duration = 1000; repeatCount = ValueAnimator.INFINITE; interpolator = LinearInterpolator()
    addUpdateListener { t += 0.12f; for (i in alturas.indices) alturas[i] = (0.18f + nivel * (0.5f + 0.5f * sin(t + i * 0.8f).toFloat())).coerceIn(0.12f, 1f); invalidate() }
  }
  /** 0 = silêncio, 1 = voz alta. */
  fun volume(v: Float) { nivel = v.coerceIn(0f, 1f) }
  override fun onAttachedToWindow() { super.onAttachedToWindow(); anda.start() }
  override fun onDetachedFromWindow() { anda.cancel(); super.onDetachedFromWindow() }
  override fun onDraw(c: Canvas) {
    val passo = width / (alturas.size + 1f)
    val meio = height / 2f
    for (i in alturas.indices) {
      val x = passo * (i + 1)
      val h = alturas[i] * height / 2f
      p.color = comAlfa(cor, (150 + 100 * alturas[i]).toInt().coerceAtMost(255))
      c.drawLine(x, meio - h, x, meio + h, p)
    }
  }
}
