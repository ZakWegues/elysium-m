package expo.modules.lume

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.hypot
import kotlin.math.min

/**
 * O que aparece na tela enquanto o Lume mexe nos apps: o cursor com cauda de cometa e a pílula com o
 * que ele faz, Parar, Sim/Não e o campo para responder. Só existe durante a tarefa. Tudo na linha
 * principal.
 */
@SuppressLint("ClickableViewAccessibility")
internal class CamadaDoLume(private val c: Context, private val pele: Pele, private val aoParar: () -> Unit, private val aoResponder: (Boolean) -> Unit, private val aoDizer: (String) -> Unit, private val aoTocarFora: () -> Unit) {
  private val wm = c.getSystemService(Context.WINDOW_SERVICE) as WindowManager
  val cursor = CursorView(c)
  private val pilula = LinearLayout(c)
  private val icone = LumeView(c, pele)
  private val texto = rotulo("Começando", 15f, pele.texto).apply { maxLines = 3; ellipsize = TextUtils.TruncateAt.END }
  private val parar = botao("Parar", Color.parseColor("#E5484D"), Color.WHITE) { aoParar() }
  private val simNao = LinearLayout(c)
  private val campo = EditText(c)
  private var emCima = true
  private var pedindo = "" // a pergunta aberta: o toque fora não conta e o campo aparece
  private val params = WindowManager.LayoutParams(
    min(c.dp(380f).toInt(), c.resources.displayMetrics.widthPixels - c.dp(20f).toInt()), ViewGroup.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT,
  )

  private fun rotulo(t: String, tam: Float, cor: Int, forte: Boolean = false) = TextView(c).apply {
    text = t; setTextColor(cor); setTextSize(TypedValue.COMPLEX_UNIT_SP, tam); if (forte) setTypeface(typeface, Typeface.BOLD)
  }
  private fun botao(t: String, fundo: Int, cor: Int, toque: () -> Unit) = rotulo(t, 15f, cor, true).apply {
    gravity = Gravity.CENTER; setPadding(c.dp(18f).toInt(), 0, c.dp(18f).toInt(), 0); contentDescription = t
    background = GradientDrawable().apply { cornerRadius = c.dp(22f); setColor(fundo) }
    setOnClickListener { toque() }
  }

  fun por() {
    val tudo = WindowManager.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
    if (android.os.Build.VERSION.SDK_INT >= 28) tudo.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    wm.addView(cursor, tudo)

    val pad = c.dp(10f).toInt()
    pilula.apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad); background = CeuDrawable(pele, c.dp(28f), c.dp(1f)); clipToOutline = true }
    val linha = LinearLayout(c).apply { gravity = Gravity.CENTER_VERTICAL }
    linha.addView(icone, LinearLayout.LayoutParams(c.dp(36f).toInt(), c.dp(36f).toInt()))
    linha.addView(texto, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginStart = pad; marginEnd = pad })
    linha.addView(parar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, c.dp(44f).toInt()))
    pilula.addView(linha)
    simNao.visibility = View.GONE
    simNao.addView(botao("Não", pele.campo, pele.texto) { aoResponder(false) }, LinearLayout.LayoutParams(0, c.dp(48f).toInt(), 1f).apply { marginEnd = pad })
    simNao.addView(botao("Sim, pode", pele.destaque, pele.sobre) { aoResponder(true) }, LinearLayout.LayoutParams(0, c.dp(48f).toInt(), 1f))
    pilula.addView(simNao, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = pad })
    campo.apply {
      visibility = View.GONE; hint = "Responder"; setHintTextColor(pele.fraco); setTextColor(pele.texto); setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      isSingleLine = true; inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES; imeOptions = EditorInfo.IME_ACTION_SEND
      background = GradientDrawable().apply { cornerRadius = c.dp(24f); setColor(pele.campo) }; setPadding(c.dp(18f).toInt(), 0, c.dp(18f).toInt(), 0)
      setOnEditorActionListener { _, _, _ -> val t = text.toString().trim(); if (t.isNotEmpty()) { setText(""); aoDizer(t) }; true }
    }
    pilula.addView(campo, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, c.dp(48f).toInt()).apply { topMargin = pad })
    pilula.setOnTouchListener { _, e -> if (e.actionMasked == MotionEvent.ACTION_OUTSIDE && pedindo.isEmpty()) aoTocarFora(); false }
    lugar()
    wm.addView(pilula, params)
    icone.energia = 1f
  }
  private fun lugar() {
    params.gravity = (if (emCima) Gravity.TOP else Gravity.BOTTOM) or Gravity.CENTER_HORIZONTAL
    params.y = c.dp(if (emCima) 40f else 64f).toInt()
  }

  fun mostrar(agora: String, pergunta: String, confirma: String) {
    val pede = confirma.ifEmpty { pergunta }
    texto.text = if (confirma.isNotEmpty()) "Posso? $confirma" else pergunta.ifEmpty { agora.ifEmpty { "Começando" } }
    simNao.visibility = if (confirma.isNotEmpty()) View.VISIBLE else View.GONE
    val escreve = pergunta.isNotEmpty() && confirma.isEmpty()
    if (pede == pedindo) return
    pedindo = pede
    campo.visibility = if (escreve) View.VISIBLE else View.GONE
    // Só segura o teclado enquanto ele responde; fora disso, o teclado é do app de baixo.
    params.flags = if (escreve) params.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv() else params.flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
    if (escreve) { emCima = true; lugar() }
    runCatching { wm.updateViewLayout(pilula, params) }
  }
  /** Acabou: o resultado fica um pouco e a pílula sai com um toque. */
  fun terminar(fim: String) {
    texto.maxLines = 8 // o fim é para ler inteiro
    mostrar(fim, "", ""); cursor.sumir(); icone.energia = 0f; pedindo = "fim"
    parar.text = "Fechar"; parar.contentDescription = "Fechar"; (parar.background as GradientDrawable).setColor(pele.campo); parar.setTextColor(pele.texto)
  }
  fun lugarDaPilula(): Rect? {
    if (!pilula.isAttachedToWindow) return null
    val o = IntArray(2); pilula.getLocationOnScreen(o)
    return Rect(o[0], o[1], o[0] + pilula.width, o[1] + pilula.height)
  }
  /** O toque ia cair na pílula: ela troca de ponta. Diz se mudou. */
  fun desviar(x: Int, y: Int): Boolean {
    val r = lugarDaPilula() ?: return false
    r.inset(-c.dp(10f).toInt(), -c.dp(10f).toInt())
    if (!r.contains(x, y)) return false
    emCima = !emCima; lugar(); runCatching { wm.updateViewLayout(pilula, params) }
    return true
  }
  fun tirar() { cursor.parar(); icone.energia = 0f; for (v in listOf(cursor, pilula)) runCatching { wm.removeView(v) } }
}

/** O cursor do Lume: a seta na cor escolhida, com a cauda curta enquanto anda. Parado, não desenha de novo. */
internal class CursorView(c: Context) : View(c) {
  private val cheio = Paint(Paint.ANTI_ALIAS_FLAG)
  private val contorno = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = c.dp(1.6f); strokeJoin = Paint.Join.ROUND; color = Color.parseColor("#1B1440") }
  private val cauda = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeCap = Paint.Cap.ROUND; style = Paint.Style.STROKE }
  private val seta = Path()
  private var cor = Color.parseColor("#F0B955")
  private var x0 = 0f; private var y0 = 0f; private var x1 = 0f; private var y1 = 0f
  private var k = 1f; private var onda = 1f; private var visivel = false; private var oculto = false
  private var anda: ValueAnimator? = null; private var bate: ValueAnimator? = null

  fun vestir(nova: Int) { cor = nova; invalidate() }
  fun ir(x: Float, y: Float, ms: Long) {
    if (!visivel) { x1 = resources.displayMetrics.widthPixels / 2f; y1 = resources.displayMetrics.heightPixels / 2f; visivel = true }
    val (ax, ay) = agora(); x0 = ax; y0 = ay; x1 = x; y1 = y
    anda?.cancel()
    anda = ValueAnimator.ofFloat(0f, 1f).apply { duration = ms.coerceIn(80, 1500); interpolator = DecelerateInterpolator(1.4f); addUpdateListener { k = it.animatedValue as Float; invalidate() }; start() }
  }
  fun apertar() { bate?.cancel(); bate = ValueAnimator.ofFloat(0f, 1f).apply { duration = 420; addUpdateListener { onda = it.animatedValue as Float; invalidate() }; start() } }
  fun esconder(v: Boolean) { oculto = v; invalidate() }
  fun sumir() { visivel = false; invalidate() }
  fun parar() { anda?.cancel(); bate?.cancel() }
  private fun agora() = Pair(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k)

  override fun onDraw(c: Canvas) {
    if (!visivel || oculto) return
    // As coordenadas são da tela inteira; a janela pode começar um pouco abaixo.
    val o = IntArray(2); getLocationOnScreen(o); c.translate(-o[0].toFloat(), -o[1].toFloat())
    val d = resources.displayMetrics.density; val (x, y) = agora()
    val longe = hypot(x1 - x0, y1 - y0)
    if (k < 1f && longe > 1f) {
      val comp = min(longe * k, 90 * d); val ux = (x1 - x0) / longe; val uy = (y1 - y0) / longe
      for (i in 1..6) { cauda.color = comAlfa(cor, 150 - i * 22); cauda.strokeWidth = (9 - i) * d; c.drawLine(x - ux * comp * (i - 1) / 6, y - uy * comp * (i - 1) / 6, x - ux * comp * i / 6, y - uy * comp * i / 6, cauda) }
    }
    if (onda < 1f) { cauda.color = comAlfa(cor, (200 * (1 - onda)).toInt()); cauda.strokeWidth = 3 * d; c.drawCircle(x, y, (8 + 26 * onda) * d, cauda) }
    // A ponta da seta é o ponto do toque.
    seta.reset(); seta.moveTo(x, y); seta.lineTo(x + 24 * d, y + 10.5f * d); seta.lineTo(x + 13.5f * d, y + 14.2f * d); seta.lineTo(x + 9 * d, y + 25.5f * d); seta.close()
    cheio.color = cor; c.drawPath(seta, cheio); c.drawPath(seta, contorno)
  }
}
