package expo.modules.lume

import android.Manifest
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
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.provider.OpenableColumns
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.util.Base64
import android.util.TypedValue
import android.view.GestureDetector
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.RoundedCorner
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.animation.OvershootInterpolator
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.hypot
import kotlin.math.log10
import kotlin.math.min
import org.json.JSONObject

/**
 * O Lume por cima dos outros apps (24/12; antes, a Ely flutuante de 01/12).
 *
 *  - CANTO: uma barrinha na curva de baixo, à esquerda. Fica parada (bateria).
 *  - BOLOTA: tocar no canto traz o Lume. Um toque fala; dois toques ou segurar, escreve. 3 s sem
 *    tocar, ela volta para o canto; trabalhando ou ao vivo, fica à vista.
 *  - PAINEL: tudo o que o Lume faz no app: falar, escrever, ao vivo, arquivo, último print, colar,
 *    ver o PC, jogar, repetir tarefa, mostrar como, Sim/Não, corrigir no meio e Parar. Pedido de
 *    mexer no PC ou nos apps vira tarefa; o resto é conversa, falada pela voz neural do PC.
 *
 * Fica como serviço em primeiro plano (o Android mata serviço em segundo plano) com uma notificação
 * mínima e silenciosa.
 */
class LumeServico : Service() {
  companion object {
    @Volatile var atual: LumeServico? = null
    private val JOGOS = listOf("Xadrez", "Damas", "Jogo da velha", "2048", "Sudoku", "Campo minado", "Termo", "Pôquer", "GeoGuessr")
  }

  private val wm by lazy { getSystemService(WINDOW_SERVICE) as WindowManager }
  private val principal = Handler(Looper.getMainLooper())
  private val fio = Executors.newSingleThreadExecutor()
  /** O acompanhamento e os botões têm fio próprio: a fala e os arquivos não podem atrasar o Parar. */
  private val olho = Executors.newSingleThreadExecutor()
  private lateinit var pele: Pele

  private var canto: CantoView? = null
  private var botao: LumeView? = null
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
  private var funcoes: LinearLayout? = null
  private var vivo: ImageView? = null
  private var gravador: MediaRecorder? = null
  private var tocador: MediaPlayer? = null
  private var pedidoAtual = 0
  private var ouvindo = false
  private var buscandoFala = false
  /** O Lume está mexendo no PC por um pedido (daqui ou de outro lugar). */
  private var trabalhando = false
  /** O endereço que respondeu por último: os próximos pedidos vão direto nele. */
  @Volatile private var base: String? = null
  /** A tarefa foi pedida daqui: as explicações dela saem em voz alta. */
  private var minha = false
  private var ditaEm = 0L
  /** "" = desligada; "pedindo" = chamei o app e espero ele responder; o resto vem do app. */
  private var aoVivo = ""
  /** O que está aberto nas funções: "" = os quatro botões, "jogos" ou "tarefas". */
  private var lista = ""
  private var ensina = false
  private val recolher = Runnable { if (painel == null) irParaCanto() }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    atual = this
    pele = Pele(this)
    primeiroPlano()
    Cuidado.Vigia.comecar(this)
    mostrarCanto()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

  override fun onDestroy() {
    atual = null
    principal.removeCallbacksAndMessages(null)
    pararVoz(); pararFala()
    listOfNotNull(canto, botao, painel).forEach { v -> runCatching { wm.removeView(v) } }
    canto = null; botao = null; painel = null
    fio.shutdownNow(); olho.shutdownNow()
    super.onDestroy()
  }

  /** Girou a tela: a curva do canto é outra. */
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    if (painel != null) fecharPainel()
    canto?.let { v -> canto = null; runCatching { wm.removeView(v) }; mostrarCanto() }
  }

  /** O design ou o tema mudou no app: redesenha o que está na tela. */
  fun aplicarConfig() = principal.post {
    // O endereço que respondeu antes pode ter saído da lista (o http, quando o https foi aprendido).
    if (base !in Config.enderecos(this)) base = null
    pele = Pele(this)
    canto?.vestir(pele); botao?.vestir(pele)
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
      .setContentText("No canto de baixo, à esquerda. Desligue em Ajustes › Lume, no ELYSIUM.")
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
      gravity = Gravity.BOTTOM or Gravity.START
      x = 0; y = 0
      // 13/12: no Android 11+ a janela por cima dos apps se afasta das barras do sistema por padrão.
      // Zero: a conta do lugar é sobre a tela inteira.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) { fitInsetsTypes = 0; fitInsetsSides = 0 }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
  }

  // ── CANTO ────────────────────────────────────────────────────────────────

  private fun tela(): Pair<Int, Int> =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) wm.currentWindowMetrics.bounds.let { it.width() to it.height() }
    else resources.displayMetrics.let { it.widthPixels to it.heightPixels }

  /** O raio do canto de baixo à esquerda da tela (Android 12+), para a barrinha acompanhar a curva. */
  private fun raioDoCanto(): Float {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val r = runCatching { wm.currentWindowMetrics.windowInsets.getRoundedCorner(RoundedCorner.POSITION_BOTTOM_LEFT)?.radius }.getOrNull()
      if (r != null && r > 0) return r.toFloat()
    }
    return dp(36f)
  }

  /** Só uma coisa por vez na tela: o canto, a bolota ou o painel. */
  @SuppressLint("ClickableViewAccessibility")
  private fun mostrarCanto() {
    if (canto != null || botao != null || painel != null) return
    val tam = maxOf(dp(26f), raioDoCanto() * 0.66f).toInt()
    val v = CantoView(this, pele, raioDoCanto()).apply { contentDescription = "Lume. Toque para trazer a bolota" }
    var x0 = 0f; var y0 = 0f
    v.setOnTouchListener { _, e ->
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> { x0 = e.rawX; y0 = e.rawY }
        // Arrastou ou tocou o canto: a bolota aparece.
        MotionEvent.ACTION_MOVE -> if (hypot(e.rawX - x0, e.rawY - y0) > dp(10f)) sairDoCanto()
        MotionEvent.ACTION_UP -> sairDoCanto()
      }
      true
    }
    v.alpha = 0f
    runCatching { wm.addView(v, parametros(tam, tam)) }.onFailure { stopSelf(); return }
    v.animate().alpha(1f).setDuration(320).start()
    canto = v
  }

  private fun tirarCanto() {
    val v = canto ?: return
    canto = null
    v.animate().alpha(0f).setDuration(140).withEndAction { runCatching { wm.removeView(v) } }.start()
  }

  private fun sairDoCanto() { if (canto != null) { tirarCanto(); mostrarBolota() } }

  // ── BOLOTA ───────────────────────────────────────────────────────────────

  private fun ocupado() = trabalhando || aoVivo.isNotEmpty()

  @SuppressLint("ClickableViewAccessibility")
  private fun mostrarBolota() {
    if (botao != null || painel != null) return
    tirarCanto()
    val tam = dp(72f).toInt()
    val v = LumeView(this, pele).apply { contentDescription = "Lume. Toque para falar, dois toques ou segure para escrever" }
    val gestos = GestureDetector(this, object : GestureDetector.SimpleOnGestureListener() {
      override fun onDown(e: MotionEvent) = true
      override fun onSingleTapConfirmed(e: MotionEvent): Boolean { abrirPainel(voz = true); return true }
      override fun onDoubleTap(e: MotionEvent): Boolean { abrirPainel(voz = false); return true }
      override fun onLongPress(e: MotionEvent) { v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); abrirPainel(voz = false) }
    })
    v.setOnTouchListener { _, e -> agendarRecolher(); gestos.onTouchEvent(e); true }
    // Na borda, o gesto de voltar do Android pegaria o toque; aqui não.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) v.addOnLayoutChangeListener { w, _, _, _, _, _, _, _, _ -> w.systemGestureExclusionRects = listOf(Rect(0, 0, w.width, w.height)) }
    val p = parametros(tam, tam).apply { x = dp(8f).toInt(); y = dp(18f).toInt() }
    v.scaleX = 0.2f; v.scaleY = 0.2f; v.alpha = 0f
    v.pivotX = 0f; v.pivotY = tam.toFloat()
    runCatching { wm.addView(v, p) }.onFailure { mostrarCanto(); return }
    v.energia = if (ocupado()) 1f else 0f
    v.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(380).setInterpolator(OvershootInterpolator(1.6f)).start()
    botao = v
    agendarRecolher()
  }

  private fun agendarRecolher() { principal.removeCallbacks(recolher); principal.postDelayed(recolher, 3000) }

  /** Volta para o canto. Trabalhando ou ao vivo, ela fica à vista. */
  private fun irParaCanto() {
    val v = botao ?: return mostrarCanto()
    if (ocupado()) { agendarRecolher(); return }
    botao = null
    v.animate().scaleX(0.15f).scaleY(0.15f).alpha(0f).setDuration(260).withEndAction { runCatching { wm.removeView(v) }; mostrarCanto() }.start()
  }

  private fun tirarBolota() { botao?.let { v -> botao = null; runCatching { wm.removeView(v) } } }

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
    principal.removeCallbacks(recolher)
    tirarCanto()
    lista = ""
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
    val vi = redondo(R.drawable.lume_vivo, "Conversar ao vivo", 40f, pele.campo, pele.texto) { alternarAoVivo() }
    topo.addView(vi)
    topo.addView(redondo(R.drawable.lume_fechar, "Fechar", 40f, pele.campo, pele.texto) { fecharPainel() })
    cartao.addView(topo)

    val rolagem = object : ScrollView(this) {
      override fun onMeasure(l: Int, a: Int) = super.onMeasure(l, MeasureSpec.makeMeasureSpec(dp(230f).toInt(), MeasureSpec.AT_MOST))
    }.apply { isVerticalScrollBarEnabled = false }
    val resp = rotulo("", 16f, pele.texto).apply { setLineSpacing(0f, 1.2f); setPadding(dp(2f).toInt(), dp(12f).toInt(), 0, 0); setTextIsSelectable(true) }
    rolagem.addView(resp)
    cartao.addView(rolagem, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

    // As funções de um toque, as mesmas do painel dentro do app.
    val fu = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(12f).toInt(), 0, 0) }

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
    cartao.addView(HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(an) })
    cartao.addView(fu)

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
    cartao.pivotX = 0f; cartao.pivotY = if (voz) dp(300f) else 0f
    cartao.scaleX = 0.7f; cartao.scaleY = 0.7f; cartao.alpha = 0f
    runCatching { wm.addView(raiz, p) }.onFailure { agendarRecolher(); return }
    tirarBolota()
    cartao.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(220).setInterpolator(OvershootInterpolator(0.9f)).start()

    painel = raiz; painelParams = p; resposta = resp; status = st; onda = on; campo = ed; acao = ac; icone = ic; anexos = an; simNao = sn; linha = li; funcoes = fu; vivo = vi
    ideias = emptyList(); montarFuncoes(); arrumar(); sugerir()
    if (!voz) focarCampo() else if (!ocupado()) ouvir()
    if (aoVivo.isNotEmpty()) aoVivoMudou(aoVivo, "", "")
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
      aoVivo.isNotEmpty() -> R.drawable.lume_parar to "Desligar a conversa ao vivo"
      ouvindo -> R.drawable.lume_mandar to "Mandar o que falei"
      else -> R.drawable.lume_mic to "Falar"
    }
    val parar = ocupado() && !comTexto
    ac.setImageResource(desenho); ac.contentDescription = nome
    ac.setColorFilter(if (parar) Color.WHITE else pele.sobre)
    (ac.background as? GradientDrawable)?.setColor(if (parar) Color.parseColor("#E5484D") else pele.destaque)
    campo?.hint = if (trabalhando) "Corrigir: “não, o outro”" else if (LumeAcesso.atual != null && Config.noCelular(this)) "O que eu faço no celular?" else "O que eu faço no PC?"
    val livre = !trabalhando && aoVivo.isEmpty()
    anexos?.visibility = if (livre && !ouvindo && lista.isEmpty()) View.VISIBLE else View.GONE
    // Com a resposta na tela, os botões saem da frente dela.
    funcoes?.visibility = if (livre && !comTexto && (lista.isNotEmpty() || resposta?.text.isNullOrEmpty())) View.VISIBLE else View.GONE
    val ligada = aoVivo.isNotEmpty()
    vivo?.contentDescription = if (ligada) "Desligar a conversa ao vivo" else "Conversar ao vivo"
    vivo?.setColorFilter(if (ligada) pele.sobre else pele.texto)
    (vivo?.background as? GradientDrawable)?.setColor(if (ligada) pele.destaque else pele.campo)
    simNao?.visibility = if (confirma.isNotEmpty()) View.VISIBLE else View.GONE
    linha?.visibility = if (confirma.isNotEmpty()) View.GONE else View.VISIBLE
  }

  private fun tocarNaAcao() {
    val t = campo?.text?.toString().orEmpty()
    when {
      t.isNotBlank() -> enviar(t, false)
      trabalhando -> parar()
      aoVivo.isNotEmpty() -> alternarAoVivo()
      ouvindo -> pararDeOuvir(true)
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
    if (!ocupado()) status?.text = ""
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
    if (aoVivo == "pedindo") aoVivo = ""
    painel = null; painelParams = null; resposta = null; status = null; onda = null; campo = null; acao = null; icone = null; anexos = null; simNao = null; linha = null; funcoes = null; vivo = null
    val cartao = (v as? ViewGroup)?.getChildAt(0)
    val tirar = { runCatching { wm.removeView(v) }; Unit }
    if (cartao != null) cartao.animate().scaleX(0.8f).scaleY(0.8f).alpha(0f).setDuration(150).withEndAction(tirar).start() else tirar()
    mostrarBolota()
  }

  // ── voz ──────────────────────────────────────────────────────────────────

  private var comMicrofone: (() -> Unit)? = null
  private val semAtividade = Runnable { comMicrofone?.let { f -> comMicrofone = null; f() } }

  /**
   * 01/12: o microfone só libera com o app "em cima" — abre a `VozAtividade` (transparente) e só
   * começa quando ela aparece (`microfoneLiberado`). Se ela não subir em 1,5 s, tenta assim mesmo.
   */
  private fun abrirMicrofone(f: () -> Unit) {
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      status?.text = "Sem microfone"
      mostrar("Abra o ELYSIUM uma vez e permita o microfone. Enquanto isso, dá para escrever.")
      arrumar()
      return
    }
    if (VozAtividade.atual != null) { f(); return }
    comMicrofone = f
    val aberta = runCatching {
      startActivity(Intent(this, VozAtividade::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION))
    }.isSuccess
    if (aberta) principal.postDelayed(semAtividade, 1500) else semAtividade.run()
  }

  /** A `VozAtividade` apareceu: o app está "em cima", o microfone libera. */
  fun microfoneLiberado() = principal.post {
    val f = comMicrofone ?: return@post
    comMicrofone = null
    principal.removeCallbacks(semAtividade)
    // Um respiro para o sistema subir o estado do app antes de abrir o microfone.
    principal.postDelayed({ if (painel != null) f() else soltarMicrofone() }, 150)
  }

  /** Ligando a conversa ao vivo, a tela transparente espera: sem ela o Android nega o microfone. */
  private fun soltarMicrofone() { if (aoVivo != "ligando" && aoVivo != "conectando") VozAtividade.atual?.finish() }

  private fun ouvir() {
    pararVoz(); pararFala()
    status?.text = "Ouvindo"
    abrirMicrofone { escutar() }
  }

  private val somGravado by lazy { File(cacheDir, "lume-fala.m4a") }
  private var falou = false
  private var comecou = 0L
  private var ultimaVoz = 0L
  private var ruido = 0f

  /**
   * 24/12 (o dono: "a transcrição tá uma porcaria, usa a mesma do chat"): grava aqui e quem
   * transcreve é o PC, como no Chat. Parou de falar por 1,6 s, manda sozinho; tocar manda na hora.
   */
  private fun escutar() {
    largarGravador()
    val g = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(this) else @Suppress("DEPRECATION") MediaRecorder()
    gravador = g
    runCatching {
      g.setAudioSource(MediaRecorder.AudioSource.MIC)
      g.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4); g.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
      g.setAudioChannels(1); g.setAudioSamplingRate(44_100); g.setAudioEncodingBitRate(96_000)
      g.setOutputFile(somGravado.absolutePath)
      g.prepare(); g.start()
    }.onFailure { largarGravador(); naoOuvi("Sem microfone", "Outro app está usando o microfone. Tente de novo, ou escreva."); return }
    ouvindo = true; falou = false; comecou = SystemClock.uptimeMillis(); ruido = Float.MAX_VALUE
    icone?.energia = 1f; onda?.visibility = View.VISIBLE
    status?.text = "Ouvindo"
    arrumar()
    ilhaEscuta(true)
    principal.post(medir)
  }

  private val medir = object : Runnable {
    override fun run() {
      val g = gravador ?: return
      if (!ouvindo) return
      val som = runCatching { g.maxAmplitude }.getOrDefault(0).toFloat(); val agora = SystemClock.uptimeMillis()
      onda?.volume((20f * log10(som.coerceAtLeast(1f)) - 40f) / 40f)
      // O fundo é o mais baixo que já ouviu, subindo devagar se a rua ficar mais alta.
      if (som > 0f) ruido = min(ruido * 1.01f, som)
      if (som > maxOf(900f, ruido * 3f)) { falou = true; ultimaVoz = agora }
      when {
        falou && agora - ultimaVoz > 1600 || agora - comecou > 90_000 -> pararDeOuvir(true)
        !falou && agora - comecou > 8000 -> pararDeOuvir(false)
        else -> principal.postDelayed(this, 80)
      }
    }
  }

  private fun naoOuvi(titulo: String, texto: String) {
    soltarMicrofone(); ilhaEscuta(false)
    ouvindo = false; onda?.visibility = View.GONE
    status?.text = titulo
    mostrar(texto)
    icone?.energia = if (ocupado()) 1f else 0f
    arrumar()
  }

  private fun pararDeOuvir(mandar: Boolean) {
    val g = gravador ?: return
    gravador = null; ouvindo = false
    val gravou = runCatching { g.stop() }.isSuccess
    runCatching { g.release() }
    soltarMicrofone(); ilhaEscuta(false); onda?.visibility = View.GONE
    if (!mandar || !gravou) { naoOuvi("Não ouvi. Tente de novo", ""); return }
    status?.text = "Entendendo"
    arrumar()
    val meu = pedidoAtual; val enderecos = Config.enderecos(this); val token = Config.token(this)
    fio.execute {
      val r = runCatching {
        val som = somGravado.readBytes(); somGravado.delete()
        Rede.rpc(enderecos, token, "lume.ouvir", JSONObject().put("audioBase64", Base64.encodeToString(som, Base64.NO_WRAP)), prazoMs = 45_000, quem = base)
      }.getOrNull()
      principal.post {
        if (meu != pedidoAtual) return@post
        if (r == null) { naoOuvi("Sem o PC", "Não consegui falar com o PC agora. Abra o ELYSIUM para conferir a conexão."); return@post }
        base = r.second
        val dito = r.first.optString("texto").trim()
        if (dito.isEmpty()) naoOuvi("Não ouvi. Tente de novo", "") else enviar(dito, true)
      }
    }
  }

  private fun largarGravador() {
    val g = gravador
    gravador = null
    if (g != null) { runCatching { g.stop() }; runCatching { g.release() }; somGravado.delete(); ilhaEscuta(false) }
    ouvindo = false
  }
  private fun pararVoz() {
    comMicrofone = null
    principal.removeCallbacks(semAtividade)
    largarGravador()
    soltarMicrofone()
  }

  // ── ao vivo ──────────────────────────────────────────────────────────────

  /** A conversa roda no app (mesmo com ele no fundo): daqui só se liga, desliga e mostra. */
  private fun alternarAoVivo() {
    if (aoVivo.isNotEmpty()) { LumeModule.avisar("parar"); aoVivoMudou("", "", ""); return }
    pararVoz(); pararFala()
    aoVivo = "pedindo"; lista = ""; montarFuncoes()
    status?.text = "Ligando"; mostrar("")
    icone?.energia = 1f
    arrumar()
    abrirMicrofone {
      if (!LumeModule.avisar("aovivo")) abrirOApp("aovivo")
      // O app não respondeu: abre ele, que liga sozinho.
      else principal.postDelayed({ if (aoVivo == "pedindo") abrirOApp("aovivo") }, 5000)
    }
    // Sem a permissão do microfone, nem chegou a pedir.
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { aoVivo = ""; icone?.energia = 0f; arrumar() }
  }

  /** Traz o app para a frente com um pedido guardado (`tomarPedido`). */
  private fun abrirOApp(pedido: String) {
    LumeModule.pendente = pedido
    if (aoVivo == "pedindo") aoVivo = ""
    runCatching { startActivity(packageManager.getLaunchIntentForPackage(packageName)!!.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    fecharPainel()
  }

  /** O app conta como vai a conversa: "" = acabou. */
  fun aoVivoMudou(estado: String, quem: String, texto: String) = principal.post {
    val antes = aoVivo; aoVivo = estado
    // Conectou: o microfone já é do serviço da conversa e a tela transparente pode sair.
    if (estado == "ouvindo" || estado == "falando" || estado.isEmpty()) soltarMicrofone()
    val e = if (ocupado()) 1f else 0f
    icone?.energia = e; botao?.energia = e
    if (antes.isEmpty() && estado.isNotEmpty() && canto != null) sairDoCanto()
    if (estado == "fazendo") { aoVivo = "ouvindo"; acompanhar(pedidoAtual, soSeTrabalhar = true) }
    onda?.visibility = if (aoVivo.isNotEmpty() || ouvindo) View.VISIBLE else View.GONE
    onda?.volume(if (aoVivo == "falando") 0.7f else if (aoVivo == "ouvindo") 0.25f else 0f)
    if (!trabalhando) status?.text = when (aoVivo) { "" -> ""; "falando" -> "Falando"; "ouvindo" -> "Ao vivo, pode falar"; "pausado" -> "Pausado"; else -> "Ligando" }
    if (texto.isNotBlank()) mostrar(if (quem == "eu") "“$texto”" else texto, forte = quem != "eu")
    arrumar()
  }

  // ── as funções de um toque ───────────────────────────────────────────────

  private fun montarFuncoes() {
    val f = funcoes ?: return
    f.removeAllViews()
    val cheio = ViewGroup.LayoutParams.MATCH_PARENT
    fun linha() = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
    if (lista.isEmpty()) {
      val l = linha()
      l.addView(tecla(R.drawable.lume_tela, "Ver o PC", "#7FD0FF", "#2F6FE0") { abrirOApp("tela") })
      l.addView(tecla(R.drawable.lume_jogar, "Jogar", "#FFC46B", "#F0683A") { abrirLista("jogos") })
      l.addView(tecla(R.drawable.lume_repetir, "Repetir", "#8FE8B4", "#1F9E68") { abrirLista("tarefas") })
      l.addView(tecla(R.drawable.lume_olho, "Mostrar", "#D9B3FF", "#7B45D6") { campo?.setText("Mostra como "); campo?.setSelection(campo?.text?.length ?: 0); focarCampo() })
      f.addView(l, LinearLayout.LayoutParams(cheio, dp(78f).toInt()))
      if (ideias.isNotEmpty()) {
        val i = linha(); ideias.forEach { t -> i.addView(pilula(t, pele.campo, pele.texto) { enviar(t, false) }.apply { textSize = 13f; setPadding(dp(14f).toInt(), 0, dp(14f).toInt(), 0) }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40f).toInt()).apply { marginEnd = dp(8f).toInt() }) }
        f.addView(HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(i) }, 0, LinearLayout.LayoutParams(cheio, dp(40f).toInt()).apply { bottomMargin = dp(10f).toInt() })
      }
      // PC ou celular: só aparece depois que ele liga a permissão.
      if (LumeAcesso.atual != null) f.addView(troca("No PC", "No celular", Config.noCelular(this)) { Config.noCelular(this, it); arrumar() }, LinearLayout.LayoutParams(cheio, dp(46f).toInt()).apply { topMargin = dp(10f).toInt() })
      return
    }
    val topo = linha()
    topo.addView(redondo(R.drawable.lume_voltar, "Voltar", 40f, pele.campo, pele.texto) { abrirLista("") }.apply { (layoutParams as LinearLayout.LayoutParams).marginStart = 0 })
    topo.addView(rotulo(if (lista == "jogos") "Jogar no PC" else "Repetir tarefa", 16f, pele.texto, true).apply { setPadding(dp(10f).toInt(), 0, 0, 0) })
    f.addView(topo)
    val abaixo = { a: Float -> LinearLayout.LayoutParams(cheio, dp(a).toInt()).apply { topMargin = dp(8f).toInt() } }
    if (lista == "jogos") {
      f.addView(troca("Ele joga", "Me ensina", ensina) { ensina = it }, abaixo(46f))
      for (tres in JOGOS.chunked(3)) {
        val l = linha()
        tres.forEachIndexed { i, nome ->
          l.addView(pilula(nome, pele.campo, pele.texto) { abrirLista(""); enviar(if (ensina) "Me ajuda a jogar $nome" else "Joga $nome", false) }.apply { textSize = 13f; maxLines = 2 },
            LinearLayout.LayoutParams(0, cheio, 1f).apply { if (i > 0) marginStart = dp(8f).toInt() })
        }
        f.addView(l, abaixo(48f))
      }
      return
    }
    val aviso = rotulo("Procurando", 15f, pele.fraco).apply { setPadding(dp(2f).toInt(), dp(12f).toInt(), 0, dp(4f).toInt()) }
    f.addView(aviso)
    val enderecos = Config.enderecos(this); val token = Config.token(this)
    olho.execute {
      val r = Rede.rpcLista(enderecos, token, "lume.tarefas", quem = base)
      principal.post {
        if (funcoes !== f || lista != "tarefas") return@post
        if (r == null) { aviso.text = "Não consegui falar com o PC agora."; return@post }
        if (r.isEmpty()) { aviso.text = "Nenhuma ainda. No PC, abra o Lume e toque em Ensinar: ele olha você fazer uma vez e guarda."; return@post }
        f.removeView(aviso)
        val dentro = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        r.forEach { nome -> dentro.addView(pilula(nome, pele.campo, pele.texto) { abrirLista(""); enviar(nome, false) }, abaixo(48f)) }
        f.addView(ScrollView(this).apply { isVerticalScrollBarEnabled = false; addView(dentro) }, LinearLayout.LayoutParams(cheio, dp(56f * min(r.size, 4)).toInt()))
      }
    }
  }

  /** Três pedidos que combinam com o app aberto. Vai ao PC só o nome do app, nunca o que está na tela. */
  private var ideias: List<String> = emptyList()
  private fun sugerir() {
    val f = funcoes ?: return
    olho.execute {
      val q = runCatching { LumeAcesso.atual?.daFrente()?.packageName?.toString() }.getOrNull() ?: return@execute
      val nome = Apps.nome(this, q); if (q == packageName || Bloqueio.vale(q, nome, emptyList())) return@execute
      val r = Rede.rpc(Config.enderecos(this), Config.token(this), "lume.sugestoes", JSONObject().put("processo", q).put("titulo", nome), quem = base)?.first?.optJSONArray("pedidos") ?: return@execute
      principal.post { if (funcoes === f && lista.isEmpty() && !ocupado() && r.length() > 0) { ideias = (0 until r.length()).map { r.optString(it) }; montarFuncoes() } }
    }
  }

  private fun abrirLista(qual: String) {
    pararVoz(); onda?.visibility = View.GONE; icone?.energia = 0f; status?.text = ""
    lista = qual
    mostrar(""); montarFuncoes(); arrumar()
  }

  /** Um botão com ícone de volume, a mesma cara do painel dentro do app. */
  private fun tecla(desenho: Int, nome: String, de: String, ate: String, toque: () -> Unit) = LinearLayout(this).apply {
    orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
    background = GradientDrawable().apply { cornerRadius = dp(20f); setColor(pele.campo) }
    val caixa = FrameLayout(context).apply {
      background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(Color.parseColor(de), Color.parseColor(ate))).apply { cornerRadius = dp(13f) }
      clipToOutline = true
      addView(View(context).apply { setBackgroundColor(Color.parseColor("#38FFFFFF")) }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(17f).toInt()))
      addView(ImageView(context).apply { setImageResource(desenho); setColorFilter(Color.WHITE) }, FrameLayout.LayoutParams(dp(20f).toInt(), dp(20f).toInt(), Gravity.CENTER))
    }
    addView(caixa, LinearLayout.LayoutParams(dp(38f).toInt(), dp(38f).toInt()))
    addView(rotulo(nome, 12.5f, pele.texto, true).apply { maxLines = 1; setPadding(0, dp(5f).toInt(), 0, 0) })
    contentDescription = nome
    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f).apply { marginStart = dp(3f).toInt(); marginEnd = dp(3f).toInt() }
    setOnClickListener { toque() }
  }

  /** Duas opções lado a lado; a escolhida fica cheia. */
  private fun troca(um: String, dois: String, segunda: Boolean, mudou: (Boolean) -> Unit): View {
    val l = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      val p = dp(4f).toInt(); setPadding(p, p, p, p)
      background = GradientDrawable().apply { cornerRadius = dp(23f); setColor(pele.campo) }
    }
    val lados = listOf(um, dois).map { rotulo(it, 14f, pele.texto, true).apply { gravity = Gravity.CENTER } }
    fun pintar(s: Boolean) = lados.forEachIndexed { i, v ->
      val este = s == (i == 1)
      v.setTextColor(if (este) pele.sobre else pele.texto)
      v.background = GradientDrawable().apply { cornerRadius = dp(19f); setColor(if (este) pele.destaque else Color.TRANSPARENT) }
    }
    lados.forEachIndexed { i, v -> v.setOnClickListener { pintar(i == 1); mudou(i == 1) }; l.addView(v, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f)) }
    pintar(segunda)
    return l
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
    if (lista.isNotEmpty()) { lista = ""; montarFuncoes() }
    // Ao vivo, o que ele escreve entra na conversa.
    if (aoVivo.isNotEmpty() && mostrarComo == null) { LumeModule.avisar("texto", t); mostrar("“$t”", forte = false); return }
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
      // Bateria e calor deste celular: aqui mesmo, com ou sem o PC.
      val cuidado = if (mostrarComo != null) "" else { if (Cuidado.ehPedido(t) || Cuidado.ehSom(t)) principal.post { if (meu == pedidoAtual) status?.text = "Olhando o celular" }; Cuidado.atender(this, t).ifEmpty { Aparelho.virar(this, t, Config.ehNoCelular(t, Config.noCelular(this), true)) } }
      if (cuidado.isNotEmpty()) {
        principal.post { principal.removeCallbacks(ilha); ilha(false); if (meu == pedidoAtual) { icone?.energia = 0f; status?.text = ""; mostrar(cuidado); base?.let { falar(it, token, cuidado, meu) } } }
        return@execute
      }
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
          minha = true; ditaEm = 0L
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
    val e = if (ocupado()) 1f else 0f
    icone?.energia = e; botao?.energia = e
    if (painel == null) { if (sim) sairDoCanto(); agendarRecolher() }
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
          narrar(e, enderecos, token, meu)
          if (aoVivo.isNotEmpty()) { status?.text = texto(e, "agora").ifEmpty { "Trabalhando" }; arrumar(confirma) }
          else if (!ouvindo) {
            status?.text = if (confirma.isNotEmpty() || pergunta.isNotEmpty()) "Preciso de você" else "Trabalhando no PC"
            mostrar(if (confirma.isNotEmpty()) "Posso? $confirma" else pergunta.ifEmpty { texto(e, "agora").ifEmpty { "Começando" } })
            arrumar(confirma)
          }
          principal.postDelayed({ acompanhar(meu) }, if (painel != null) 700 else 2000)
          return@post
        }
        if (soSeTrabalhar && !trabalhando) return@post
        trabalhou(false); ilha(false); minha = false
        // Ao vivo, quem conta o fim é a conversa.
        if (aoVivo.isNotEmpty()) { status?.text = "Ao vivo, pode falar"; return@post }
        val fim = e.optJSONObject("fim")?.let { texto(it, "texto") }.orEmpty().ifEmpty { "Pronto." }
        status?.text = ""
        if (painel != null) { mostrar(fim); falar(base ?: enderecos.first(), token, fim, meu) }
        else Toast.makeText(this, "Lume: $fim", Toast.LENGTH_LONG).show()
      }
    }
  }

  /** As explicações do jogo pedido daqui, uma por vez: atrasou, fala só a mais nova. */
  private fun narrar(e: JSONObject, enderecos: List<String>, token: String, meu: Int) {
    if (!minha || aoVivo.isNotEmpty() || ouvindo || tocador != null || buscandoFala) return
    val passos = e.optJSONArray("passos") ?: return
    val p = (passos.length() - 1 downTo 0).firstNotNullOfOrNull { i -> passos.optJSONObject(i)?.takeIf { it.optBoolean("voz") } } ?: return
    if (p.optLong("em") <= ditaEm) return
    ditaEm = p.optLong("em")
    falar(base ?: enderecos.first(), token, p.optString("texto"), meu)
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
    if (Config.muda(this)) return
    buscandoFala = true
    fio.execute {
      val arq = Rede.voz(base, token, texto, File(cacheDir, "lume.audio"))
      principal.post {
        buscandoFala = false
        if (arq == null) return@post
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
