package expo.modules.bolha

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.SweepGradient
import android.view.View
import android.view.animation.LinearInterpolator
import kotlin.math.min
import kotlin.math.sin

/** dp → px */
internal fun Context.dp(v: Float) = v * resources.displayMetrics.density

/** A cor com outra transparência (0–255). */
internal fun comAlfa(cor: Int, a: Int) = Color.argb(a, Color.red(cor), Color.green(cor), Color.blue(cor))

/**
 * A barrinha do canto: um "L" bem curvado que acompanha o canto arredondado da tela, na cor do
 * tema, respirando de leve. `raioDoCanto` é o raio do canto da tela (WindowInsets.getRoundedCorner);
 * sem ele, um raio padrão.
 */
@SuppressLint("ViewConstructor")
internal class CantoView(ctx: Context, var cor: Int, var cor2: Int, private val raioDoCanto: Float) : View(ctx) {
  private val traco = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeWidth = ctx.dp(5f) }
  private val brilho = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeWidth = ctx.dp(9f); maskFilter = BlurMaskFilter(ctx.dp(6f), BlurMaskFilter.Blur.NORMAL) }
  private val caminho = Path()
  private var fase = 0f
  private val respira = ValueAnimator.ofFloat(0f, 1f).apply {
    duration = 2600; repeatCount = ValueAnimator.INFINITE; repeatMode = ValueAnimator.REVERSE
    addUpdateListener { fase = it.animatedValue as Float; invalidate() }
  }

  init { setLayerType(LAYER_TYPE_SOFTWARE, null) }
  override fun onAttachedToWindow() { super.onAttachedToWindow(); respira.start() }
  override fun onDetachedFromWindow() { respira.cancel(); super.onDetachedFromWindow() }

  override fun onDraw(c: Canvas) {
    val w = width.toFloat(); val h = height.toFloat()
    val folga = context.dp(4f)
    val r = (raioDoCanto - folga).coerceIn(context.dp(18f), min(w, h) - context.dp(14f))
    val braco = context.dp(14f)
    caminho.reset()
    // Sobe pela borda esquerda, curva no canto e segue pela borda de baixo.
    caminho.moveTo(folga, h - folga - r - braco)
    caminho.lineTo(folga, h - folga - r)
    caminho.arcTo(folga, h - folga - 2 * r, folga + 2 * r, h - folga, 180f, -90f, false)
    caminho.lineTo(folga + r + braco, h - folga)
    val gradiente = LinearGradient(0f, 0f, w, h, cor, cor2, Shader.TileMode.CLAMP)
    traco.shader = gradiente
    brilho.shader = gradiente
    brilho.alpha = (70 + 80 * fase).toInt()
    traco.alpha = (190 + 65 * fase).toInt()
    c.drawPath(caminho, brilho)
    c.drawPath(caminho, traco)
  }
}

/** A bolinha da Ely: uma esfera de luz na cor do tema, sempre girando, com um halo que pulsa. */
@SuppressLint("ViewConstructor")
internal class OrbeView(ctx: Context, var cor: Int, var cor2: Int) : View(ctx) {
  private val corpo = Paint(Paint.ANTI_ALIAS_FLAG)
  private val luz = Paint(Paint.ANTI_ALIAS_FLAG)
  private val halo = Paint(Paint.ANTI_ALIAS_FLAG).apply { maskFilter = BlurMaskFilter(ctx.dp(10f), BlurMaskFilter.Blur.NORMAL) }
  private var angulo = 0f
  private var pulso = 0f
  /** 0 = parada; 1 = ouvindo (gira mais rápido e o halo cresce). */
  var energia = 0f
    set(v) { field = v; invalidate() }
  private val gira = ValueAnimator.ofFloat(0f, 360f).apply {
    duration = 4200; repeatCount = ValueAnimator.INFINITE; interpolator = LinearInterpolator()
    addUpdateListener { angulo = it.animatedValue as Float; pulso = (sin(Math.toRadians(angulo * 2.0)).toFloat() + 1f) / 2f; invalidate() }
  }

  init { setLayerType(LAYER_TYPE_SOFTWARE, null) }
  override fun onAttachedToWindow() { super.onAttachedToWindow(); gira.start() }
  override fun onDetachedFromWindow() { gira.cancel(); super.onDetachedFromWindow() }

  override fun onDraw(c: Canvas) {
    val cx = width / 2f; val cy = height / 2f
    val r = min(width, height) / 2f - context.dp(10f)
    halo.color = comAlfa(cor, (60 + 70 * pulso + 80 * energia).toInt().coerceAtMost(255))
    c.drawCircle(cx, cy, r + context.dp(3f) + context.dp(4f) * (pulso + energia), halo)
    c.save()
    c.rotate(angulo * (1f + energia), cx, cy)
    corpo.shader = SweepGradient(cx, cy, intArrayOf(cor, cor2, comAlfa(cor, 255), cor2, cor), null)
    c.drawCircle(cx, cy, r, corpo)
    c.restore()
    // O brilho de vidro por cima: luz no alto à esquerda, como uma esfera.
    luz.shader = RadialGradient(cx - r * 0.35f, cy - r * 0.4f, r * 1.1f, intArrayOf(comAlfa(Color.WHITE, 150), comAlfa(Color.WHITE, 0)), floatArrayOf(0f, 1f), Shader.TileMode.CLAMP)
    c.drawCircle(cx, cy, r, luz)
  }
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
  /** rms do reconhecedor (≈ -2 a 10 dB). */
  fun volume(rms: Float) { nivel = ((rms + 2f) / 12f).coerceIn(0f, 1f) }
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
