package expo.modules.bolha

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.SweepGradient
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

/**
 * O sinal do canto: um arquinho curto que acompanha a curva do canto arredondado da tela, na cor do
 * tema. 01/12 (o dono: "diminua muito a hitbox, bem grudadinho no canto"): a view tem ~26 dp e o
 * desenho é parado — nada de animação rodando o tempo todo (bateria). `raioDoCanto` é o raio do
 * canto da tela (WindowInsets.getRoundedCorner); sem ele, um raio padrão.
 */
@SuppressLint("ViewConstructor")
internal class CantoView(ctx: Context, var cor: Int, var cor2: Int, private val raioDoCanto: Float) : View(ctx) {
  private val traco = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeWidth = ctx.dp(4f) }
  private val brilho = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeWidth = ctx.dp(6f); maskFilter = BlurMaskFilter(ctx.dp(3f), BlurMaskFilter.Blur.NORMAL) }
  private val oval = RectF()

  init { setLayerType(LAYER_TYPE_SOFTWARE, null) }

  override fun onDraw(c: Canvas) {
    val w = width.toFloat(); val h = height.toFloat()
    val folga = context.dp(3f)
    val raio = raioDoCanto.coerceAtLeast(context.dp(20f))
    val r = raio - folga
    // O círculo do canto da tela tem centro em (raio, h − raio). Só o trecho que cabe na view, com
    // margem para a ponta redonda e o brilho não baterem na borda.
    val k = ((raio - min(w, h) + context.dp(5f)) / r).coerceIn(0f, 0.66f)
    val de = Math.toDegrees(asin(k.toDouble())).toFloat()
    val ate = Math.toDegrees(acos(k.toDouble())).toFloat()
    oval.set(raio - r, h - raio - r, raio + r, h - raio + r)
    // Ângulo do canvas: 90° = para baixo, 180° = para a esquerda; φ conta a partir de 90°.
    val gradiente = LinearGradient(0f, h, w, 0f, cor, cor2, Shader.TileMode.CLAMP)
    traco.shader = gradiente; brilho.shader = gradiente
    brilho.alpha = 120; traco.alpha = 235
    c.drawArc(oval, 90f + de, ate - de, false, brilho)
    c.drawArc(oval, 90f + de, ate - de, false, traco)
  }
}

/** A bolinha da Ely: uma esfera de luz na cor do tema, sempre girando, com um halo que pulsa. */
@SuppressLint("ViewConstructor")
internal class OrbeView(ctx: Context, var cor: Int, var cor2: Int) : View(ctx) {
  private val corpo = Paint(Paint.ANTI_ALIAS_FLAG)
  private val luz = Paint(Paint.ANTI_ALIAS_FLAG)
  // 01/12 (o dono: "fica um quadrado em volta da bolinha"): o halo + o desfoque passavam da borda da
  // view e eram cortados reto. Agora o raio é fixo e a view tem folga para o halo inteiro (r + 16 dp).
  private val halo = Paint(Paint.ANTI_ALIAS_FLAG).apply { maskFilter = BlurMaskFilter(ctx.dp(7f), BlurMaskFilter.Blur.NORMAL) }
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
    val r = min(min(width, height) / 2f - context.dp(18f), context.dp(28f))
    halo.color = comAlfa(cor, (60 + 70 * pulso + 80 * energia).toInt().coerceAtMost(255))
    c.drawCircle(cx, cy, r + context.dp(2f) + context.dp(3f) * min(pulso + energia, 2f), halo)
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
