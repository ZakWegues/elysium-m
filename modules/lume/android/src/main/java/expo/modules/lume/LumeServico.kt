package expo.modules.lume

import android.Manifest
import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.OpenableColumns
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.util.TypedValue
import android.view.GestureDetector
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.view.animation.OvershootInterpolator
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.hypot
import kotlin.math.min
import org.json.JSONObject

/**
 * O Lume por cima dos outros apps (24/12; antes, a Ely flutuante de 01/12).
 *
 *  - BOTÃO: o ícone na borda da tela. 3 s sem tocar, metade dele entra na borda e fica apagadinho,
 *    parado (bateria). Arrasta para qualquer altura, dos dois lados, e lembra o lugar.
 *  - PAINEL: tocar abre já ouvindo; segurar abre para escrever. Pedido de mexer no PC vira tarefa do
 *    Lume: o painel mostra o que ele faz, com Sim/Não, correção no meio e Parar. O resto é conversa
 *    com a Ely, falada pela voz neural do PC.
 *
 * Fica como serviço em primeiro plano (o Android mata serviço em segundo plano) com uma notificação
 * mínima e silenciosa.
 */
class LumeServico : Service() {
  companion object { @Volatile var atual: LumeServico? = null }

  private val wm by lazy { getSystemService(WINDOW_SERVICE) as WindowManager }
  private val principal = Handler(Looper.getMainLooper())
  private val fio = Executors.newSingleThreadExecutor()
  /** O acompanhamento e os botões têm fio próprio: a fala e os arquivos não podem atrasar o Parar. */
  private val olho = Executors.newSingleThreadExecutor()
  private lateinit var pele: Pele

  private var botao: LumeView? = null
  private var botaoParams: WindowManager.LayoutParams? = null
  private var painel: FrameLayout? = null
  private var painelParams: WindowManager.LayoutParams? = null
  private var icone: LumeView? = null
  private var resposta: TextView? = null
  private var status: TextView? = null
  private var onda: OndaView? = null
  private var campo: EditText? = null
  private var acao: ImageView? = null
  private var anexos: View? = null
  private var simNao: View? = null
  private var linha: View? = null
  private var reconhecedor: SpeechRecognizer? = null
  private var tocador: MediaPlayer? = null
  private var pedidoAtual = 0
  private var ouvindo = false
  /** O Lume está mexendo no PC por um pedido (daqui ou de outro lugar). */
  private var trabalhando = false
  /** O endereço que respondeu por último: os próximos pedidos vão direto nele. */
  @Volatile private var base: String? = null
  private val encostar = Runnable { if (painel == null) acomodar() }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    atual = this
    pele = Pele(this)
    primeiroPlano()
    mostrarBotao()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

  override fun onDestroy() {
    atual = null
    principal.removeCallbacksAndMessages(null)
    pararVoz(); pararFala()
    listOfNotNull(botao, painel).forEach { v -> runCatching { wm.removeView(v) } }
    botao = null; painel = null
    fio.shutdownNow(); olho.shutdownNow()
    super.onDestroy()
  }

  /** Girou a tela: o botão volta para a borda dele, na mesma altura proporcional. */
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    if (painel != null) fecharPainel()
    colocarNoLugar(); agendarEncosto()
  }

  /** O design ou o tema mudou no app: redesenha o que está na tela. */
  fun aplicarConfig() = principal.post {
    pele = Pele(this)
    botao?.vestir(pele)
    if (painel != null && !trabalhando && !ouvindo) fecharPainel()
  }

  private fun primeiroPlano() {
    val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.deleteNotificationChannel("elysium_bolha")
      nm.createNotificationChannel(NotificationChannel("elysium_lume", "Lume", NotificationManager.IMPORTANCE_MIN).apply { setShowBadge(false) })
    }
    val abrir = packageManager.getLaunchIntentForPackage(packageName)
    val pi = abrir?.let { android.app.PendingIntent.getActivity(this, 0, it, android.app.PendingIntent.FLAG_IMMUTABLE) }
    val n = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, "elysium_lume") else Notification.Builder(this))
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("Lume")
      .setContentText("Na borda da tela. Desligue em Ajustes › Lume, no ELYSIUM.")
      .setOngoing(true)
      .setContentIntent(pi)
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) startForeground(7101, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    else startForeground(7101, n)
  }

  private fun parametros(w: Int, h: Int, focavel: Boolean = false): WindowManager.LayoutParams {
    val tipo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
    var flags = WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
    // Focável (o campo de texto) sem prender o resto da tela: toque fora vai para o app de baixo.
    flags = if (focavel) flags or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL else flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
    return WindowManager.LayoutParams(w, h, tipo, flags, PixelFormat.TRANSLUCENT).apply {
      gravity = Gravity.TOP or Gravity.START
      x = 0; y = 0
      // 13/12: no Android 11+ a janela por cima dos apps se afasta das barras do sistema por padrão.
      // Zero: a conta do lugar é sobre a tela inteira.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) { fitInsetsTypes = 0; fitInsetsSides = 0 }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
  }

  // ── BOTÃO ────────────────────────────────────────────────────────────────

  private fun tela(): Pair<Int, Int> =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) wm.currentWindowMetrics.bounds.let { it.width() to it.height() }
    else resources.displayMetrics.let { it.widthPixels to it.heightPixels }

  private val tamBotao by lazy { dp(54f).toInt() }

  /** x com o botão inteiro na tela, no lado em que ele mora. */
  private fun xInteiro(direita: Boolean) = if (direita) tela().first - tamBotao - dp(6f).toInt() else dp(6f).toInt()

  private fun colocarNoLugar() {
    val v = botao ?: return; val p = botaoParams ?: return
    val (direita, altura) = Config.lugar(this)
    p.x = xInteiro(direita); p.y = (altura * tela().second).toInt().coerceIn(dp(48f).toInt(), (tela().second - tamBotao - dp(72f).toInt()).coerceAtLeast(dp(48f).toInt()))
    v.alpha = 1f
    runCatching { wm.updateViewLayout(v, p) }
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun mostrarBotao() {
    val v = LumeView(this, pele).apply { contentDescription = "Lume. Toque para falar, segure para escrever" }
    val p = parametros(tamBotao, tamBotao)
    var x0 = 0f; var y0 = 0f; var px = 0; var py = 0; var arrastou = false
    val gestos = GestureDetector(this, object : GestureDetector.SimpleOnGestureListener() {
      override fun onDown(e: MotionEvent) = true
      override fun onSingleTapUp(e: MotionEvent): Boolean { abrirPainel(voz = true); return true }
      override fun onLongPress(e: MotionEvent) { if (!arrastou) { v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); abrirPainel(voz = false) } }
    })
    v.setOnTouchListener { _, e ->
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          principal.removeCallbacks(encostar)
          x0 = e.rawX; y0 = e.rawY; px = p.x; py = p.y; arrastou = false
          v.animate().cancel(); v.alpha = 1f
        }
        MotionEvent.ACTION_MOVE -> if (arrastou || hypot(e.rawX - x0, e.rawY - y0) > dp(10f)) {
          arrastou = true
          p.x = px + (e.rawX - x0).toInt(); p.y = py + (e.rawY - y0).toInt()
          runCatching { wm.updateViewLayout(v, p) }
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
          if (arrastou) {
            Config.lugar(this, p.x + tamBotao / 2 > tela().first / 2, p.y / tela().second.toFloat().coerceAtLeast(1f))
            val (direita, _) = Config.lugar(this)
            deslizar(xInteiro(direita)) { colocarNoLugar() }
          }
          agendarEncosto()
        }
      }
      gestos.onTouchEvent(e)
      true
    }
    // Na borda, o gesto de voltar do Android pegaria o arrastar; aqui não.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) v.addOnLayoutChangeListener { w, _, _, _, _, _, _, _, _ -> w.systemGestureExclusionRects = listOf(Rect(0, 0, w.width, w.height)) }
    v.scaleX = 0.4f; v.scaleY = 0.4f; v.alpha = 0f
    runCatching { wm.addView(v, p) }.onFailure { stopSelf(); return }
    botao = v; botaoParams = p
    colocarNoLugar()
    v.animate().scaleX(1f).scaleY(1f).setDuration(320).setInterpolator(OvershootInterpolator(1.4f)).start()
    agendarEncosto()
  }

  private fun agendarEncosto() { principal.removeCallbacks(encostar); principal.postDelayed(encostar, 3000) }

  /** Metade do botão entra na borda e ele apaga um pouco. Trabalhando no PC, fica inteiro. */
  private fun acomodar() {
    if (trabalhando) { agendarEncosto(); return }
    val (direita, _) = Config.lugar(this)
    deslizar(if (direita) tela().first - tamBotao / 2 else -tamBotao / 2) {}
    botao?.animate()?.alpha(0.55f)?.setDuration(260)?.start()
  }

  private fun deslizar(ate: Int, fim: () -> Unit) {
    val v = botao ?: return; val p = botaoParams ?: return
    ValueAnimator.ofInt(p.x, ate).apply {
      duration = 240; interpolator = DecelerateInterpolator()
      addUpdateListener { p.x = it.animatedValue as Int; if (v.isAttachedToWindow) runCatching { wm.updateViewLayout(v, p) } }
      addListener(object : AnimatorListenerAdapter() { override fun onAnimationEnd(animation: Animator) = fim() })
    }.start()
  }

  // ── PAINEL ───────────────────────────────────────────────────────────────

  private fun rotulo(t: String, tamanho: Float, c: Int, negrito: Boolean = false) = TextView(this).apply {
    text = t; setTextColor(c); setTextSize(TypedValue.COMPLEX_UNIT_SP, tamanho)
    if (negrito) typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
  }

  private fun redondo(desenho: Int, rotuloDoBotao: String, tam: Float, fundoDele: Int, tinta: Int, toque: () -> Unit) = ImageView(this).apply {
    setImageResource(desenho); setColorFilter(tinta); contentDescription = rotuloDoBotao
    val folga = dp(tam * 0.28f).toInt(); setPadding(folga, folga, folga, folga)
    background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(fundoDele) }
    layoutParams = LinearLayout.LayoutParams(dp(tam).toInt(), dp(tam).toInt()).apply { marginStart = dp(8f).toInt() }
    setOnClickListener { toque() }
  }

  private fun pilula(t: String, fundoDele: Int, tinta: Int, toque: () -> Unit) = rotulo(t, 15f, tinta, true).apply {
    gravity = Gravity.CENTER
    background = GradientDrawable().apply { cornerRadius = dp(24f); setColor(fundoDele) }
    setOnClickListener { toque() }
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun abrirPainel(voz: Boolean) {
    if (painel != null) return
    principal.removeCallbacks(encostar)
    colocarNoLugar()
    botao?.visibility = View.GONE
    val largura = min(dp(360f).toInt(), tela().first - dp(24f).toInt())

    val cartao = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      val pad = dp(14f).toInt(); setPadding(pad, pad, pad, pad)
      background = CeuDrawable(pele, dp(28f), dp(1f))
      clipToOutline = true; elevation = dp(12f)
    }
    val topo = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
    val ic = LumeView(this, pele)
    topo.addView(ic, LinearLayout.LayoutParams(dp(38f).toInt(), dp(38f).toInt()))
    val nomes = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(10f).toInt(), 0, 0, 0) }
    nomes.addView(rotulo("Lume", 17f, pele.texto, true))
    val st = rotulo("", 13f, pele.fraco); nomes.addView(st)
    topo.addView(nomes, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    // PC ou celular: só aparece depois que ele liga a permissão.
    if (LumeAcesso.atual != null) {
      val onde = pilula(if (Config.noCelular(this)) "Celular" else "PC", pele.campo, pele.texto) {}
      onde.setPadding(dp(16f).toInt(), 0, dp(16f).toInt(), 0)
      onde.contentDescription = "Onde o Lume mexe"
      onde.setOnClickListener { val v = !Config.noCelular(this); Config.noCelular(this, v); onde.text = if (v) "Celular" else "PC"; arrumar() }
      topo.addView(onde, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40f).toInt()).apply { marginEnd = dp(8f).toInt() })
    }
    topo.addView(redondo(R.drawable.lume_fechar, "Fechar", 40f, pele.campo, pele.texto) { fecharPainel() })
    cartao.addView(topo)

    val rolagem = object : ScrollView(this) {
      override fun onMeasure(l: Int, a: Int) = super.onMeasure(l, MeasureSpec.makeMeasureSpec(dp(230f).toInt(), MeasureSpec.AT_MOST))
    }.apply { isVerticalScrollBarEnabled = false }
    val resp = rotulo("", 16f, pele.texto).apply { setLineSpacing(0f, 1.2f); setPadding(dp(2f).toInt(), dp(12f).toInt(), 0, 0); setTextIsSelectable(true) }
    rolagem.addView(resp)
    cartao.addView(rolagem, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

    val on = OndaView(this, pele.destaque)
    cartao.addView(on, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(46f).toInt()))
    on.visibility = View.GONE

    // 13/12 (o dono: "quero poder enviar arquivos quando estiver com essa partezinha ativa"): um
    // arquivo, a última foto ou o que foi copiado. O que estiver escrito no campo vira a pergunta.
    val an = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(12f).toInt(), 0, 0) }
    listOf(Triple("Arquivo", "arquivo", R.drawable.lume_arquivo), Triple("Último print", "ultima", R.drawable.lume_print), Triple("Colar", "colar", R.drawable.lume_colar)).forEach { (rot, modo, desenho) ->
      an.addView(rotulo(rot, 13f, pele.texto).apply {
        gravity = Gravity.CENTER
        setPadding(dp(11f).toInt(), 0, dp(13f).toInt(), 0)
        getDrawable(desenho)?.mutate()?.let { it.setTint(pele.texto); it.setBounds(0, 0, dp(16f).toInt(), dp(16f).toInt()); setCompoundDrawables(it, null, null, null); compoundDrawablePadding = dp(6f).toInt() }
        background = GradientDrawable().apply { cornerRadius = dp(18f); setColor(pele.campo) }
        setOnClickListener { pedirAnexo(modo) }
      }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(36f).toInt()).apply { marginEnd = dp(8f).toInt() })
    }
    cartao.addView(an)

    val embaixo = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(50f).toInt()).apply { topMargin = dp(12f).toInt() }
    val li = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
    val ed = EditText(this).apply {
      setHintTextColor(pele.fraco); setTextColor(pele.texto); setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      isSingleLine = true
      inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
      imeOptions = EditorInfo.IME_ACTION_SEND
      background = GradientDrawable().apply { cornerRadius = dp(25f); setColor(pele.campo) }
      setPadding(dp(18f).toInt(), 0, dp(18f).toInt(), 0)
      setOnEditorActionListener { _, tecla, ev ->
        if (tecla == EditorInfo.IME_ACTION_SEND || ev?.keyCode == KeyEvent.KEYCODE_ENTER) { enviar(text.toString(), false); true } else false
      }
      // Ouvindo, a janela não segura o teclado: o primeiro toque no campo troca para escrever.
      setOnTouchListener { _, e -> if (e.actionMasked == MotionEvent.ACTION_UP && !escrevendo()) { focarCampo(); true } else false }
      addTextChangedListener(object : TextWatcher {
        override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        override fun afterTextChanged(s: Editable?) = arrumar()
      })
    }
    li.addView(ed, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f))
    val ac = redondo(R.drawable.lume_mic, "Falar", 50f, pele.destaque, pele.sobre) { tocarNaAcao() }
    li.addView(ac)
    cartao.addView(li, embaixo)

    val sn = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; visibility = View.GONE }
    sn.addView(pilula("Não", pele.campo, pele.texto) { responder(false) }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f).apply { marginEnd = dp(10f).toInt() })
    sn.addView(pilula("Sim, pode", pele.destaque, pele.sobre) { responder(true) }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f))
    cartao.addView(sn, LinearLayout.LayoutParams(embaixo))

    val raiz = FrameLayout(this)
    raiz.addView(cartao, FrameLayout.LayoutParams(largura, ViewGroup.LayoutParams.WRAP_CONTENT))
    // Tocar fora do painel recolhe (se o Lume estiver trabalhando, ele continua e o botão mostra).
    raiz.setOnTouchListener { _, e -> if (e.actionMasked == MotionEvent.ACTION_OUTSIDE) { fecharPainel(); true } else false }

    val p = parametros(largura, ViewGroup.LayoutParams.WRAP_CONTENT, focavel = !voz).apply {
      flags = flags or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
      softInputMode = WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE or WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
    }
    posicionar(p, emCima = !voz)
    val direita = Config.lugar(this).first
    cartao.pivotX = if (direita) largura.toFloat() else 0f; cartao.pivotY = if (voz) dp(200f) else 0f
    cartao.scaleX = 0.7f; cartao.scaleY = 0.7f; cartao.alpha = 0f
    runCatching { wm.addView(raiz, p) }.onFailure { botao?.visibility = View.VISIBLE; agendarEncosto(); return }
    cartao.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(220).setInterpolator(OvershootInterpolator(0.9f)).start()

    painel = raiz; painelParams = p; resposta = resp; status = st; onda = on; campo = ed; acao = ac; icone = ic; anexos = an; simNao = sn; linha = li
    arrumar()
    if (!voz) focarCampo() else if (!trabalhando) ouvir()
    // Aberto, mostra o que ele já estiver fazendo no PC (pedido por outro lugar também).
    acompanhar(pedidoAtual, soSeTrabalhar = true)
  }

  private fun escrevendo() = ((painelParams?.flags ?: 0) and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE) == 0

  /** Um botão só, com a função do momento: mandar o texto, parar, mandar a fala ou abrir o microfone. */
  private fun arrumar(confirma: String = "") {
    val ac = acao ?: return
    val comTexto = !campo?.text.isNullOrBlank()
    val (desenho, nome) = when {
      comTexto -> R.drawable.lume_mandar to "Mandar"
      trabalhando -> R.drawable.lume_parar to "Parar o Lume"
      ouvindo -> R.drawable.lume_mandar to "Mandar o que falei"
      else -> R.drawable.lume_mic to "Falar"
    }
    val parar = trabalhando && !comTexto
    ac.setImageResource(desenho); ac.contentDescription = nome
    ac.setColorFilter(if (parar) Color.WHITE else pele.sobre)
    (ac.background as? GradientDrawable)?.setColor(if (parar) Color.parseColor("#E5484D") else pele.destaque)
    campo?.hint = if (trabalhando) "Corrigir: “não, o outro”" else if (LumeAcesso.atual != null && Config.noCelular(this)) "O que eu faço no celular?" else "O que eu faço no PC?"
    anexos?.visibility = if (trabalhando || ouvindo) View.GONE else View.VISIBLE
    simNao?.visibility = if (confirma.isNotEmpty()) View.VISIBLE else View.GONE
    linha?.visibility = if (confirma.isNotEmpty()) View.GONE else View.VISIBLE
  }

  private fun tocarNaAcao() {
    val t = campo?.text?.toString().orEmpty()
    when {
      t.isNotBlank() -> enviar(t, false)
      trabalhando -> parar()
      ouvindo -> runCatching { reconhecedor?.stopListening() }
      else -> modoVoz()
    }
  }

  /**
   * 01/12 (o dono: "quando clico para escrever, o teclado sobrepõe ela"): janela por cima dos apps
   * não é empurrada pelo teclado. Escrevendo, o painel vai para o alto da tela (logo abaixo da barra
   * de status); ouvindo, fica embaixo, perto do polegar.
   */
  private fun posicionar(p: WindowManager.LayoutParams, emCima: Boolean) {
    p.x = 0
    if (emCima) {
      val id = resources.getIdentifier("status_bar_height", "dimen", "android")
      val barra = if (id > 0) resources.getDimensionPixelSize(id) else dp(28f).toInt()
      p.gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
      p.y = barra + dp(10f).toInt()
    } else {
      p.gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
      p.y = dp(72f).toInt()
    }
  }

  private fun focarCampo() {
    val ed = campo ?: return
    pararVoz()
    onda?.visibility = View.GONE
    if (!trabalhando) status?.text = ""
    arrumar()
    painelParams?.let { p ->
      p.flags = (p.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv()) or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
      posicionar(p, emCima = true)
      runCatching { wm.updateViewLayout(painel, p) }
    }
    ed.requestFocus()
    principal.postDelayed({ (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).showSoftInput(ed, InputMethodManager.SHOW_IMPLICIT) }, 120)
  }

  private fun modoVoz() {
    campo?.let { (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(it.windowToken, 0) }
    pararFala()
    ouvir()
  }

  private fun fecharPainel() {
    val v = painel ?: return
    pararVoz(); pararFala()
    if (!trabalhando) pedidoAtual++
    painel = null; painelParams = null; resposta = null; status = null; onda = null; campo = null; acao = null; icone = null; anexos = null; simNao = null; linha = null
    val cartao = (v as? ViewGroup)?.getChildAt(0)
    val tirar = { runCatching { wm.removeView(v) }; Unit }
    if (cartao != null) cartao.animate().scaleX(0.8f).scaleY(0.8f).alpha(0f).setDuration(150).withEndAction(tirar).start() else tirar()
    botao?.visibility = View.VISIBLE
    botao?.energia = if (trabalhando) 1f else 0f
    agendarEncosto()
  }

  // ── voz ──────────────────────────────────────────────────────────────────

  private var esperandoMicrofone = false
  private val semAtividade = Runnable { if (esperandoMicrofone) { esperandoMicrofone = false; escutar() } }

  /**
   * 01/12: o microfone só libera com o app "em cima" — abre a `VozAtividade` (transparente) e só
   * começa a ouvir quando ela aparece (`microfoneLiberado`). Se ela não subir em 1,5 s, tenta assim mesmo.
   */
  private fun ouvir() {
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      status?.text = "Sem microfone"
      resposta?.text = "Abra o ELYSIUM uma vez e permita o microfone. Enquanto isso, segure o Lume para escrever."
      return
    }
    if (!SpeechRecognizer.isRecognitionAvailable(this)) { focarCampo(); status?.text = "Sem reconhecimento de voz"; return }
    pararVoz()
    status?.text = "Ouvindo"
    if (VozAtividade.atual != null) { escutar(); return }
    esperandoMicrofone = true
    val aberta = runCatching {
      startActivity(Intent(this, VozAtividade::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION))
    }.isSuccess
    if (aberta) principal.postDelayed(semAtividade, 1500) else semAtividade.run()
  }

  /** A `VozAtividade` apareceu: o app está "em cima", o microfone libera. */
  fun microfoneLiberado() = principal.post {
    if (!esperandoMicrofone) return@post
    esperandoMicrofone = false
    principal.removeCallbacks(semAtividade)
    // Um respiro para o sistema subir o estado do app antes do reconhecedor conferir o microfone.
    principal.postDelayed({ if (painel != null) escutar() else soltarMicrofone() }, 150)
  }

  private fun soltarMicrofone() { VozAtividade.atual?.finish() }

  private fun escutar() {
    pararReconhecedor()
    val r = SpeechRecognizer.createSpeechRecognizer(this)
    reconhecedor = r
    ouvindo = true
    icone?.energia = 1f; onda?.visibility = View.VISIBLE
    status?.text = "Ouvindo"
    arrumar()
    ilhaEscuta(true)
    r.setRecognitionListener(object : RecognitionListener {
      override fun onReadyForSpeech(params: Bundle?) {}
      override fun onBeginningOfSpeech() {}
      override fun onRmsChanged(rmsdB: Float) { onda?.volume(rmsdB) }
      override fun onBufferReceived(buffer: ByteArray?) {}
      override fun onEndOfSpeech() { ouvindo = false; status?.text = "Pensando"; onda?.volume(-2f); ilhaEscuta(false) }
      override fun onError(error: Int) {
        soltarMicrofone()
        ilhaEscuta(false)
        ouvindo = false; onda?.visibility = View.GONE
        status?.text = if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) "Sem microfone" else "Não ouvi"
        if (resposta?.text.isNullOrBlank()) resposta?.text = "Toque no microfone para tentar de novo, ou escreva."
        icone?.energia = if (trabalhando) 1f else 0f
        arrumar()
      }
      override fun onPartialResults(partialResults: Bundle?) {
        partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { resposta?.text = "“$it”"; resposta?.setTextColor(pele.fraco) }
      }
      override fun onResults(results: Bundle?) {
        soltarMicrofone()
        ouvindo = false
        val dito = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
        if (dito.isBlank()) onError(SpeechRecognizer.ERROR_NO_MATCH) else enviar(dito, true)
      }
      override fun onEvent(eventType: Int, params: Bundle?) {}
    })
    r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
      putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
    })
  }

  private fun pararReconhecedor() {
    if (reconhecedor != null) ilhaEscuta(false)
    ouvindo = false
    reconhecedor?.let { runCatching { it.cancel(); it.destroy() } }; reconhecedor = null
  }
  private fun pararVoz() {
    esperandoMicrofone = false
    principal.removeCallbacks(semAtividade)
    pararReconhecedor()
    soltarMicrofone()
  }
  private fun pararFala() { tocador?.let { runCatching { it.stop(); it.release() } }; tocador = null }

  // ── a conversa ───────────────────────────────────────────────────────────

  private fun mostrar(texto: String, forte: Boolean = true) { resposta?.setTextColor(if (forte) pele.texto else pele.fraco); resposta?.text = texto }

  /**
   * `mostrarComo` = é um anexo ou texto colado: vai direto para a Ely ler. O resto passa pelo Lume,
   * que diz se é coisa de mexer no PC (`lume: false` = é conversa, e quem responde é a Ely).
   */
  private fun enviar(texto: String, voz: Boolean, mostrarComo: String? = null) {
    val t = texto.trim()
    if (t.isEmpty()) return
    val enderecos = Config.enderecos(this)
    val token = Config.token(this)
    campo?.setText("")
    onda?.visibility = View.GONE
    mostrar(mostrarComo ?: "“$t”", forte = false)
    if (trabalhando && mostrarComo == null) {
      status?.text = "Corrigindo"
      olho.execute { Rede.rpc(enderecos, token, "lume.recado", JSONObject().put("texto", t), quem = base) }
      arrumar()
      return
    }
    val meu = ++pedidoAtual
    status?.text = "Pensando"
    icone?.energia = 1f
    arrumar()
    // 07/12: pedido que demora (mais de 3 s) aparece na Hyper Island, como no app.
    val ilha = Runnable { ilha(true) }
    principal.postDelayed(ilha, 3000)
    fio.execute {
      val falta = enderecos.isEmpty() || token.isEmpty()
      if (mostrarComo == null && Config.ehNoCelular(t, Config.noCelular(this), LumeAcesso.atual != null)) {
        val r = TarefaNoCelular.comecar(this, t, base)
        if (r != "conversa") {
          principal.post {
            principal.removeCallbacks(ilha); ilha(false)
            if (meu != pedidoAtual) return@post
            icone?.energia = 0f
            // A pílula da tarefa toma conta da tela; este painel sai da frente.
            if (r == "ok") fecharPainel() else { status?.text = ""; mostrar(r) }
          }
          return@execute
        }
      }
      val lume = if (falta || mostrarComo != null) null else Rede.rpc(enderecos, token, "lume.pedir", JSONObject().put("pedido", t).put("decidir", true), quem = base)
      if (lume != null) base = lume.second
      if (lume != null && lume.first.optBoolean("ok") && lume.first.optBoolean("lume", true)) {
        principal.post {
          principal.removeCallbacks(ilha)
          if (meu != pedidoAtual) return@post
          trabalhou(true); ilha(true)
          status?.text = "Começando"
          acompanhar(meu)
        }
        return@execute
      }
      val r = if (falta) null else Rede.pedir(enderecos, token, t, voz)
      principal.post {
        principal.removeCallbacks(ilha); ilha(false)
        if (meu != pedidoAtual) return@post
        icone?.energia = 0f
        if (r == null) {
          status?.text = "Sem o PC"
          mostrar("Não consegui falar com o PC agora. Abra o ELYSIUM para conferir a conexão.")
          return@post
        }
        base = r.second
        status?.text = ""
        mostrar(r.first)
        // 01/12 (escolha do dono: "Sempre"): fala a resposta também quando foi escrita.
        if (r.first.isNotBlank()) falar(r.second, token, r.first, meu)
      }
    }
  }

  // ── o Lume mexendo no PC ─────────────────────────────────────────────────

  private fun trabalhou(sim: Boolean) {
    trabalhando = sim
    icone?.energia = if (sim) 1f else 0f
    botao?.energia = if (sim) 1f else 0f
    if (sim) { principal.removeCallbacks(encostar); if (painel == null) colocarNoLugar() } else if (painel == null) agendarEncosto()
    arrumar()
  }

  /** Pergunta ao PC como vai a tarefa até ela acabar. O painel fechado continua acompanhando, mais devagar. */
  private fun acompanhar(meu: Int, soSeTrabalhar: Boolean = false, falhas: Int = 0) {
    if (olho.isShutdown) return
    val enderecos = Config.enderecos(this)
    val token = Config.token(this)
    if (enderecos.isEmpty() || token.isEmpty()) return
    olho.execute {
      val r = Rede.rpc(enderecos, token, "lume.estado", prazoMs = 6000, quem = base)
      if (r != null) base = r.second
      principal.post {
        if (meu != pedidoAtual || atual !== this) return@post
        val e = r?.first
        if (e == null) {
          // A rede piscou: insiste um pouco antes de desistir. A tarefa segue no PC.
          if (soSeTrabalhar) return@post
          if (falhas < 8) principal.postDelayed({ acompanhar(meu, falhas = falhas + 1) }, 1500)
          else { trabalhou(false); ilha(false); status?.text = "Sem o PC"; mostrar("Perdi o contato com o PC. Se ele estava trabalhando, pode ter continuado por lá.") }
          return@post
        }
        if (e.optBoolean("trabalhando")) {
          if (!trabalhando) trabalhou(true)
          val confirma = texto(e, "confirma"); val pergunta = texto(e, "pergunta")
          if (!ouvindo) {
            status?.text = if (confirma.isNotEmpty() || pergunta.isNotEmpty()) "Preciso de você" else "Trabalhando no PC"
            mostrar(if (confirma.isNotEmpty()) "Posso? $confirma" else pergunta.ifEmpty { texto(e, "agora").ifEmpty { "Começando" } })
            arrumar(confirma)
          }
          principal.postDelayed({ acompanhar(meu) }, if (painel != null) 700 else 2000)
          return@post
        }
        if (soSeTrabalhar && !trabalhando) return@post
        trabalhou(false); ilha(false)
        val fim = e.optJSONObject("fim")?.let { texto(it, "texto") }.orEmpty().ifEmpty { "Pronto." }
        status?.text = ""
        if (painel != null) { mostrar(fim); falar(base ?: enderecos.first(), token, fim, meu) }
        else Toast.makeText(this, "Lume: $fim", Toast.LENGTH_LONG).show()
      }
    }
  }

  private fun texto(o: JSONObject, chave: String) = if (o.isNull(chave)) "" else o.optString(chave, "")

  private fun mandarAoLume(metodo: String, params: JSONObject = JSONObject()) {
    val enderecos = Config.enderecos(this); val token = Config.token(this)
    // Fio próprio: o Parar não espera a pergunta de andamento que estiver no meio.
    Thread {
      val ok = Rede.rpc(enderecos, token, metodo, params, quem = base) != null
      if (!ok) principal.post { status?.text = "Sem o PC" }
    }.start()
  }

  private fun parar() { status?.text = "Parando"; acao?.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); mandarAoLume("lume.parar") }
  private fun responder(sim: Boolean) { status?.text = if (sim) "Continuando" else "Tudo bem"; arrumar(); mandarAoLume("lume.responder", JSONObject().put("sim", sim)) }

  /** 08/12: "Ouvindo…" com o tempo correndo na Hyper Island enquanto o microfone da bolha escuta. */
  private fun ilhaEscuta(mostrar: Boolean) {
    val i = Intent("expo.modules.notificacoes.ILHA_EXTERNA").setClassName(packageName, "expo.modules.notificacoes.IlhaReceptor").putExtra("id", "ouvindo:lume")
    if (!mostrar) i.putExtra("encerrar", true)
    else {
      val agora = System.currentTimeMillis()
      i.putExtra("assunto", "ouvindo").putExtra("titulo", "Lume ouvindo").putExtra("texto", "Pode falar…").putExtra("curto", "Ouvindo").putExtra("inicioEm", agora)
      i.putExtra("foco", """{"param_v2":{"protocol":1,"business":"ouvindo","updatable":true,"ticker":"Lume ouvindo","enableFloat":false,"islandFirstFloat":false,"timeout":2,"param_island":{"islandProperty":1,"bigIslandArea":{"imageTextInfoLeft":{"type":1,"picInfo":{"type":1,"pic":"miui.focus.pic_ely"},"textInfo":{"title":"Ouvindo"}},"sameWidthDigitInfo":{"timerInfo":{"timerType":1,"timerWhen":$agora,"timerTotal":$agora,"timerSystemCurrent":$agora}}},"smallIslandArea":{"picInfo":{"type":1,"pic":"miui.focus.pic_ely"}}},"baseInfo":{"type":2,"title":"Lume ouvindo","content":"Pode falar…"}}}""")
    }
    runCatching { sendBroadcast(i) }
  }

  /** A ilha "Lume trabalhando" pelo módulo de notificações (broadcast explícito para o `IlhaReceptor`). */
  private fun ilha(mostrar: Boolean) {
    val i = Intent("expo.modules.notificacoes.ILHA_EXTERNA").setClassName(packageName, "expo.modules.notificacoes.IlhaReceptor").putExtra("id", "ely")
    if (!mostrar) i.putExtra("encerrar", true)
    else {
      val oQue = if (trabalhando) "Mexendo no PC" else "Pensando"
      i.putExtra("titulo", "Lume").putExtra("texto", oQue).putExtra("curto", "Lume")
      i.putExtra("foco", """{"param_v2":{"protocol":1,"business":"ely","updatable":true,"ticker":"Lume","enableFloat":false,"islandFirstFloat":false,"param_island":{"islandProperty":1,"bigIslandArea":{"imageTextInfoLeft":{"type":1,"picInfo":{"type":1,"pic":"miui.focus.pic_ely"},"textInfo":{"title":"Lume"}},"imageTextInfoRight":{"type":2,"textInfo":{"title":"$oQue"}}},"smallIslandArea":{"picInfo":{"type":1,"pic":"miui.focus.pic_ely"}}},"baseInfo":{"type":2,"title":"Lume","content":"$oQue"}}}""")
    }
    runCatching { sendBroadcast(i) }
  }

  // ── anexos (13/12) ───────────────────────────────────────────────────────

  /** A tela transparente faz a parte que o serviço não pode (seletor, permissão, área de transferência). */
  private fun pedirAnexo(modo: String) {
    pararVoz(); pararFala()
    painel?.visibility = View.INVISIBLE // senão o painel cobre o seletor
    val i = Intent(this, AnexoAtividade::class.java).putExtra(AnexoAtividade.MODO, modo).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { startActivity(i) }.onFailure { anexoFalhou("Não consegui abrir o seletor.") }
  }

  private fun perguntaDoCampo(padrao: String): String = campo?.text?.toString()?.trim().orEmpty().ifEmpty { padrao }

  fun anexoCancelado() { painel?.visibility = View.VISIBLE }

  fun anexoFalhou(msg: String) {
    painel?.visibility = View.VISIBLE
    status?.text = ""
    resposta?.setTextColor(pele.texto); resposta?.text = msg
  }

  fun colado(texto: String) {
    painel?.visibility = View.VISIBLE
    if (texto.isEmpty()) { anexoFalhou("Não tem nada copiado agora."); return }
    val link = Regex("^https?://\\S+$").matches(texto)
    val pedido = if (link) "${perguntaDoCampo("Lê esse link e me resume o principal.")} $texto"
      else "${perguntaDoCampo("Olha isto e me diz o principal:")}\n\n\"\"\"\n${texto.take(30_000)}\n\"\"\""
    enviar(pedido, false, mostrarComo = if (link) texto else "${texto.take(80)}${if (texto.length > 80) "…" else ""}")
  }

  fun arquivoEscolhido(uri: Uri) {
    painel?.visibility = View.VISIBLE
    val nome = runCatching {
      contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
    }.getOrNull() ?: "arquivo"
    val tipo = contentResolver.getType(uri) ?: ""
    val meu = ++pedidoAtual
    status?.text = "Lendo"
    resposta?.setTextColor(pele.fraco); resposta?.text = nome
    onda?.visibility = View.GONE
    icone?.energia = 0.7f
    val pergunta = perguntaDoCampo(if (tipo.startsWith("image/")) "O que tem nesta imagem? Se for um print, me explica o que importa." else "Lê isto e me diz o principal.")
    campo?.setText("")
    val enderecos = Config.enderecos(this)
    val token = Config.token(this)
    fio.execute {
      val r: Pair<String, String>? = runCatching {
        when {
          enderecos.isEmpty() || token.isEmpty() -> null
          tipo.startsWith("image/") -> Anexos.imagem(this, uri)?.let { Rede.olhar(enderecos, token, it, pergunta) }
          tipo == "application/pdf" -> Anexos.pdf(this, uri)?.let { (img, paginas) ->
            Rede.olhar(enderecos, token, img, "$pergunta (É o PDF \"$nome\", com $paginas página(s); aqui vão as primeiras.)")
          }
          else -> Anexos.texto(this, uri)?.let { Rede.pedir(enderecos, token, "$pergunta\n\nArquivo \"$nome\":\n\"\"\"\n$it\n\"\"\"", false) }
        }
      }.getOrNull()
      principal.post {
        if (meu != pedidoAtual) return@post
        icone?.energia = 0f
        status?.text = ""
        resposta?.setTextColor(pele.texto)
        if (r == null) {
          resposta?.text = if (enderecos.isEmpty() || token.isEmpty()) "Não consegui falar com o PC agora. Abra o ELYSIUM para conferir a conexão."
            else "Não consegui ler \"$nome\" (a Ely lê imagem, PDF e texto)."
          return@post
        }
        resposta?.text = r.first
        if (r.first.isNotBlank()) falar(r.second, token, r.first, meu)
      }
    }
  }

  /** A resposta na voz neural do PC (nunca a voz do Android: "só a voz neural"). */
  private fun falar(base: String, token: String, texto: String, meu: Int) {
    fio.execute {
      val arq = Rede.voz(base, token, texto, File(cacheDir, "lume.audio")) ?: return@execute
      principal.post {
        if (meu != pedidoAtual) return@post
        pararFala()
        tocador = runCatching {
          MediaPlayer().apply { setDataSource(arq.absolutePath); setOnCompletionListener { pararFala() }; prepare(); start() }
        }.getOrNull()
      }
    }
  }

  private fun dp(v: Float) = v * resources.displayMetrics.density
}
