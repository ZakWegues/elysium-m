package expo.modules.bolha

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.os.SystemClock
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

/**
 * A bolinha da Ely: o planeta do ícone, com o anel inclinado que passa atrás e na frente. 23/12: o
 * MESMO desenho do app (camadas em PNG de `scripts/gerar-planeta.mjs`), com as nuvens correndo pelo
 * corpo. Parada, o anel abre e fecha de leve e o halo respira; ouvindo (`energia`), tudo anda mais
 * rápido e o halo cresce. Os toques e o arrastar continuam no serviço.
 */
@SuppressLint("ViewConstructor")
internal class OrbeView(ctx: Context, var cor: Int, var cor2: Int) : View(ctx) {
  private val tras = figura(R.drawable.elysium_pl_tras)
  private val corpo = figura(R.drawable.elysium_pl_corpo)
  private val nuvens = figura(R.drawable.elysium_pl_nuvens)
  private val sombra = figura(R.drawable.elysium_pl_sombra)
  private val frente = figura(R.drawable.elysium_pl_frente)
  private val tinta = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private val halo = Paint(Paint.ANTI_ALIAS_FLAG)
  private val caixa = RectF()
  private val bola = Path()
  private var t = 0f
  private var fase = 0f
  private var volta = 0f
  private var antes = 0L
  /** 0 = parada; 1 = ouvindo (o anel gira mais rápido e o halo cresce). */
  var energia = 0f
    set(v) { field = v; invalidate() }
  // Só dá o compasso: o tempo de verdade vem do relógio, para não saltar quando o ciclo recomeça.
  private val gira = ValueAnimator.ofFloat(0f, 1f).apply {
    duration = 1000; repeatCount = ValueAnimator.INFINITE; interpolator = LinearInterpolator()
    addUpdateListener {
      val agora = SystemClock.uptimeMillis()
      val dt = min(0.05f, (agora - antes) / 1000f); antes = agora
      t += dt; fase += dt * (0.9f + 2.4f * energia); volta = (volta + dt * (0.05f + 0.16f * energia)) % 1f
      invalidate()
    }
  }

  private fun figura(id: Int): Bitmap = BitmapFactory.decodeResource(resources, id)

  override fun onAttachedToWindow() { super.onAttachedToWindow(); antes = SystemClock.uptimeMillis(); gira.start() }
  override fun onDetachedFromWindow() { gira.cancel(); super.onDetachedFromWindow() }

  override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) {
    val meio = min(w, h) / 2f
    halo.shader = RadialGradient(w / 2f, h / 2f, meio, intArrayOf(Color.parseColor("#FFB45A"), comAlfa(Color.parseColor("#FFB45A"), 70), 0x00FFB45A), floatArrayOf(0.45f, 0.7f, 1f), Shader.TileMode.CLAMP)
    bola.reset(); bola.addCircle(w / 2f, h / 2f, RAIO * lado(w, h) * 0.99f, Path.Direction.CW)
  }

  /** O quadro do desenho: o anel (0,96 dele) fica com folga mesmo inclinado. */
  private fun lado(w: Int = width, h: Int = height) = min(w, h) * 0.94f

  override fun onDraw(c: Canvas) {
    val cx = width / 2f; val cy = height / 2f
    val l = lado(); val r = l * RAIO
    halo.alpha = (70 + 25 * sin(t * 1.4f) + 90 * energia).toInt().coerceIn(0, 255)
    c.drawCircle(cx, cy, min(width, height) / 2f, halo)
    val inclina = 20f + 5f * sin(t * 0.45f)
    val abre = (1f + 0.2f * sin(fase)) + 0.15f * energia
    caixa.set(cx - l / 2, cy - l / 2, cx + l / 2, cy + l / 2)
    c.save(); c.rotate(inclina, cx, cy); c.scale(1f, abre, cx, cy); c.drawBitmap(tras, null, caixa, tinta); c.restore()
    c.drawBitmap(corpo, null, caixa, tinta)
    // As nuvens: uma faixa de três diâmetros que se repete a cada dois; recortada no corpo.
    c.save(); c.clipPath(bola); c.rotate(20f, cx, cy)
    val x = cx - r - (1f - volta) * r * 4f
    caixa.set(x, cy - r, x + r * 6f, cy + r)
    c.drawBitmap(nuvens, null, caixa, tinta)
    c.restore()
    caixa.set(cx - r, cy - r, cx + r, cy + r); c.drawBitmap(sombra, null, caixa, tinta)
    caixa.set(cx - l / 2, cy - l / 2, cx + l / 2, cy + l / 2)
    c.save(); c.rotate(inclina, cx, cy); c.scale(1f, abre, cx, cy); c.drawBitmap(frente, null, caixa, tinta); c.restore()
  }

  /** Raio do corpo no quadro do desenho (`RAIO_DO_CORPO` do app). */
  private companion object { const val RAIO = 49f / 184f }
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
