package expo.modules.bolha

import android.Manifest
import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.MediaPlayer
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.text.InputType
import android.util.TypedValue
import android.view.GestureDetector
import android.view.Gravity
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
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.hypot
import kotlin.math.min

/**
 * O serviço da Ely flutuante (01/12): desenha por cima dos outros apps e conversa com o PC.
 *
 * Três estados:
 *  - CANTO: a barrinha curva em L no canto inferior esquerdo (quase invisível, na cor do tema);
 *  - ORBE: tocar/arrastar o canto faz a bolinha surgir girando; 3 s sem tocar, ela volta para o canto;
 *  - PAINEL: toque na bolinha = falar (reconhecimento de voz do Android, a resposta vem falada pela voz
 *    neural do PC); dois toques ou segurar = escrever. O painel cresce a partir da bolinha.
 *
 * Fica como serviço em primeiro plano (o Android mata serviço em segundo plano) com uma notificação
 * mínima e silenciosa.
 */
class BolhaServico : Service() {
  companion object { @Volatile var atual: BolhaServico? = null }

  private enum class Estado { CANTO, ORBE, PAINEL }

  private val wm by lazy { getSystemService(WINDOW_SERVICE) as WindowManager }
  private val principal = Handler(Looper.getMainLooper())
  private val fio = Executors.newSingleThreadExecutor()
  private var estado = Estado.CANTO

  private var canto: CantoView? = null
  private var orbe: OrbeView? = null
  private var painel: FrameLayout? = null
  private var painelParams: WindowManager.LayoutParams? = null
  private var resposta: TextView? = null
  private var status: TextView? = null
  private var onda: OndaView? = null
  private var campo: EditText? = null
  private var reconhecedor: SpeechRecognizer? = null
  private var tocador: MediaPlayer? = null
  private var pedidoAtual = 0
  private val recolher = Runnable { if (estado == Estado.ORBE) irParaCanto() }

  private fun cor() = Config.cor(this, "cor", Color.parseColor("#8B5CF6"))
  private fun cor2() = Config.cor(this, "cor2", Color.parseColor("#22D3EE"))
  private fun fundo() = Config.cor(this, "fundo", Color.parseColor("#16161A"))
  private fun texto() = Config.cor(this, "texto", Color.WHITE)
  private fun fraco() = Config.cor(this, "fraco", Color.parseColor("#A1A1AA"))

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    atual = this
    primeiroPlano()
    mostrarCanto()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

  override fun onDestroy() {
    atual = null
    principal.removeCallbacksAndMessages(null)
    pararVoz(); pararFala()
    listOfNotNull(canto, orbe, painel).forEach { v -> runCatching { wm.removeView(v) } }
    canto = null; orbe = null; painel = null
    fio.shutdownNow()
    super.onDestroy()
  }

  /** As cores do tema mudaram: redesenha o que está na tela. */
  fun aplicarConfig() = principal.post {
    canto?.apply { cor = cor(); cor2 = cor2(); invalidate() }
    orbe?.apply { cor = cor(); cor2 = cor2(); invalidate() }
    if (painel != null) fecharPainel(false)
  }

  private fun primeiroPlano() {
    val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.createNotificationChannel(NotificationChannel("elysium_bolha", "Ely flutuante", NotificationManager.IMPORTANCE_MIN).apply { setShowBadge(false) })
    }
    val abrir = packageManager.getLaunchIntentForPackage(packageName)
    val pi = abrir?.let { android.app.PendingIntent.getActivity(this, 0, it, android.app.PendingIntent.FLAG_IMMUTABLE) }
    val n = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, "elysium_bolha") else Notification.Builder(this))
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("Ely flutuante")
      .setContentText("No canto inferior esquerdo. Desligue em Ajustes do ELYSIUM.")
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
      // 13/12 (o dono: "a curvinha está deslocada um pouco para cima do final da tela"): no Android
      // 11+ a janela por cima dos apps se afasta das barras do sistema por padrão — o canto ficava
      // acima da barra de gestos. Zero: encosta no canto de verdade.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) { fitInsetsTypes = 0; fitInsetsSides = 0 }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
  }

  /** O raio do canto de baixo à esquerda da tela (Android 12+), para o L acompanhar a curva. */
  private fun raioDoCanto(): Float {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val r = runCatching { wm.currentWindowMetrics.windowInsets.getRoundedCorner(RoundedCorner.POSITION_BOTTOM_LEFT)?.radius }.getOrNull()
      if (r != null && r > 0) return r.toFloat()
    }
    return dp(36f)
  }

  // ── CANTO ────────────────────────────────────────────────────────────────

  @SuppressLint("ClickableViewAccessibility")
  private fun mostrarCanto() {
    estado = Estado.CANTO
    // 01/12: hitbox pequena, colada no canto (antes ~66 dp).
    val tam = maxOf(dp(26f), raioDoCanto() * 0.66f).toInt()
    val v = CantoView(this, cor(), cor2(), raioDoCanto())
    var x0 = 0f; var y0 = 0f
    v.setOnTouchListener { _, e ->
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> { x0 = e.rawX; y0 = e.rawY; true }
        // Arrastou (ou tocou) o canto: a bolinha aparece.
        MotionEvent.ACTION_MOVE -> { if (hypot(e.rawX - x0, e.rawY - y0) > dp(10f)) sairDoCanto(); true }
        MotionEvent.ACTION_UP -> { sairDoCanto(); true }
        else -> false
      }
    }
    v.alpha = 0f
    runCatching { wm.addView(v, parametros(tam, tam)) }.onFailure { stopSelf(); return }
    v.animate().alpha(1f).setDuration(320).start()
    canto = v
  }

  private fun sairDoCanto() {
    if (estado != Estado.CANTO) return
    val v = canto ?: return
    canto = null
    v.animate().alpha(0f).setDuration(140).withEndAction { runCatching { wm.removeView(v) } }.start()
    mostrarOrbe()
  }

  // ── ORBE ─────────────────────────────────────────────────────────────────

  @SuppressLint("ClickableViewAccessibility")
  private fun mostrarOrbe() {
    estado = Estado.ORBE
    // 92 dp: a bolinha (raio 28) + folga para o halo não ser cortado em quadrado.
    val tam = dp(92f).toInt()
    val v = OrbeView(this, cor(), cor2())
    val gestos = GestureDetector(this, object : GestureDetector.SimpleOnGestureListener() {
      override fun onDown(e: MotionEvent) = true
      override fun onSingleTapConfirmed(e: MotionEvent): Boolean { abrirPainel(voz = true); return true }
      override fun onDoubleTap(e: MotionEvent): Boolean { abrirPainel(voz = false); return true }
      override fun onLongPress(e: MotionEvent) { abrirPainel(voz = false) }
    })
    v.setOnTouchListener { _, e -> principal.removeCallbacks(recolher); agendarRecolher(); gestos.onTouchEvent(e) }
    val p = parametros(tam, tam).apply { x = dp(2f).toInt(); y = dp(10f).toInt() }
    v.scaleX = 0.2f; v.scaleY = 0.2f; v.alpha = 0f
    v.pivotX = 0f; v.pivotY = tam.toFloat()
    runCatching { wm.addView(v, p) }.onFailure { mostrarCanto(); return }
    v.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(380).setInterpolator(OvershootInterpolator(1.6f)).start()
    orbe = v
    agendarRecolher()
  }

  private fun agendarRecolher() { principal.removeCallbacks(recolher); principal.postDelayed(recolher, 3000) }

  private fun irParaCanto() {
    val v = orbe ?: return mostrarCanto()
    orbe = null
    v.animate().scaleX(0.15f).scaleY(0.15f).alpha(0f).setDuration(260).setListener(object : AnimatorListenerAdapter() {
      override fun onAnimationEnd(animation: Animator) { runCatching { wm.removeView(v) } }
    }).start()
    principal.postDelayed({ if (orbe == null && painel == null && canto == null) mostrarCanto() }, 200)
  }

  // ── PAINEL ───────────────────────────────────────────────────────────────

  private fun rotulo(t: String, tamanho: Float, c: Int, negrito: Boolean = false) = TextView(this).apply {
    text = t; setTextColor(c); setTextSize(TypedValue.COMPLEX_UNIT_SP, tamanho)
    if (negrito) typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun abrirPainel(voz: Boolean) {
    if (painel != null) return
    principal.removeCallbacks(recolher)
    estado = Estado.PAINEL
    orbe?.energia = if (voz) 1f else 0.4f
    val largura = min(dp(340f).toInt(), resources.displayMetrics.widthPixels - dp(24f).toInt())

    val cartao = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      val pad = dp(16f).toInt(); setPadding(pad, dp(14f).toInt(), pad, pad)
      background = GradientDrawable().apply {
        cornerRadius = dp(26f); setColor(comAlfa(fundo(), 246))
        setStroke(dp(1f).toInt(), comAlfa(cor(), 90))
      }
      elevation = dp(12f)
    }
    val topo = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
    topo.addView(rotulo("Ely", 16f, texto(), true))
    val st = rotulo(if (voz) "  Ouvindo…" else "  Escreva", 13f, fraco())
    topo.addView(st, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    val fechar = rotulo("✕", 18f, fraco()).apply { setPadding(dp(10f).toInt(), 0, 0, 0); setOnClickListener { fecharPainel(true) } }
    topo.addView(fechar)
    cartao.addView(topo)

    val rolagem = ScrollView(this).apply { isVerticalScrollBarEnabled = false }
    val resp = rotulo("", 15f, texto()).apply { setLineSpacing(0f, 1.2f); setPadding(0, dp(10f).toInt(), 0, dp(6f).toInt()); setTextIsSelectable(true) }
    rolagem.addView(resp)
    cartao.addView(rolagem, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

    val on = OndaView(this, cor())
    cartao.addView(on, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(46f).toInt()))
    on.visibility = if (voz) View.VISIBLE else View.GONE

    val linha = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
    val ed = EditText(this).apply {
      hint = "Fale com a Ely…"; setHintTextColor(fraco()); setTextColor(texto()); setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
      imeOptions = EditorInfo.IME_ACTION_SEND
      background = GradientDrawable().apply { cornerRadius = dp(20f); setColor(comAlfa(texto(), 18)) }
      setPadding(dp(14f).toInt(), dp(10f).toInt(), dp(14f).toInt(), dp(10f).toInt())
      setOnEditorActionListener { _, acao, ev ->
        if (acao == EditorInfo.IME_ACTION_SEND || ev?.keyCode == KeyEvent.KEYCODE_ENTER) { enviar(text.toString(), false); true } else false
      }
    }
    linha.addView(ed, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    val mic = ImageView(this).apply {
      setImageResource(android.R.drawable.ic_btn_speak_now)
      setColorFilter(cor())
      setPadding(dp(10f).toInt(), 0, 0, 0)
      setOnClickListener { modoVoz() }
    }
    linha.addView(mic, LinearLayout.LayoutParams(dp(44f).toInt(), dp(44f).toInt()))
    // 13/12 (o dono: "quero poder enviar arquivos quando estiver com essa partezinha ativa"): a Ely
    // lê um arquivo, a última foto/print ou o que foi copiado. O que estiver escrito no campo vira a
    // pergunta sobre ele.
    val anexos = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, 0, 0, dp(8f).toInt()) }
    listOf("📎 Arquivo" to "arquivo", "🖼 Último print" to "ultima", "📋 Colar" to "colar").forEach { (rot, modo) ->
      anexos.addView(rotulo(rot, 13f, texto()).apply {
        setPadding(dp(12f).toInt(), dp(7f).toInt(), dp(12f).toInt(), dp(7f).toInt())
        background = GradientDrawable().apply { cornerRadius = dp(16f); setColor(comAlfa(texto(), 16)); setStroke(dp(1f).toInt(), comAlfa(cor(), 70)) }
        setOnClickListener { pedirAnexo(modo) }
      }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { marginEnd = dp(6f).toInt() })
    }
    cartao.addView(anexos)
    cartao.addView(linha)

    val raiz = FrameLayout(this)
    raiz.addView(cartao, FrameLayout.LayoutParams(largura, ViewGroup.LayoutParams.WRAP_CONTENT))
    // Tocar fora do painel fecha (só no modo voz, que não segura o teclado).
    raiz.setOnTouchListener { _, e -> if (e.actionMasked == MotionEvent.ACTION_OUTSIDE) { fecharPainel(true); true } else false }

    val p = parametros(largura, ViewGroup.LayoutParams.WRAP_CONTENT, focavel = !voz).apply {
      x = dp(12f).toInt()
      flags = flags or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
      softInputMode = WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE or WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
    }
    posicionar(p, emCima = !voz)
    cartao.pivotX = 0f; cartao.pivotY = if (voz) dp(220f) else 0f
    cartao.scaleX = 0.6f; cartao.scaleY = 0.6f; cartao.alpha = 0f
    runCatching { wm.addView(raiz, p) }.onFailure { estado = Estado.ORBE; agendarRecolher(); return }
    cartao.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(280).setInterpolator(OvershootInterpolator(1.1f)).start()

    painel = raiz; painelParams = p; resposta = resp; status = st; onda = on; campo = ed
    if (voz) { ed.visibility = View.GONE; ouvir() } else focarCampo()
  }

  /**
   * 01/12 (o dono: "quando clico para escrever, o teclado sobrepõe ela"): janela por cima dos apps
   * não é empurrada pelo teclado. Escrevendo, o painel vai para o alto da tela (logo abaixo da barra
   * de status); ouvindo, fica embaixo, perto da bolinha.
   */
  private fun posicionar(p: WindowManager.LayoutParams, emCima: Boolean) {
    if (emCima) {
      val id = resources.getIdentifier("status_bar_height", "dimen", "android")
      val barra = if (id > 0) resources.getDimensionPixelSize(id) else dp(28f).toInt()
      p.gravity = Gravity.TOP or Gravity.START
      p.y = barra + dp(10f).toInt()
    } else {
      p.gravity = Gravity.BOTTOM or Gravity.START
      p.y = dp(100f).toInt()
    }
  }

  private fun focarCampo() {
    val ed = campo ?: return
    ed.visibility = View.VISIBLE
    onda?.visibility = View.GONE
    status?.text = "  Escreva"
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
    campo?.visibility = View.GONE
    onda?.visibility = View.VISIBLE
    orbe?.energia = 1f
    ouvir()
  }

  private fun fecharPainel(depoisCanto: Boolean) {
    val v = painel ?: return
    pararVoz(); pararFala()
    pedidoAtual++
    painel = null; painelParams = null; resposta = null; status = null; onda = null; campo = null
    orbe?.energia = 0f
    val cartao = (v as? ViewGroup)?.getChildAt(0)
    val tirar = { runCatching { wm.removeView(v) }; Unit }
    if (cartao != null) cartao.animate().scaleX(0.7f).scaleY(0.7f).alpha(0f).setDuration(180).withEndAction(tirar).start() else tirar()
    estado = Estado.ORBE
    if (depoisCanto) agendarRecolher()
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
      status?.text = "  sem microfone"
      resposta?.text = "Abra o ELYSIUM uma vez e permita o microfone. Enquanto isso, segure a bolinha para escrever."
      return
    }
    if (!SpeechRecognizer.isRecognitionAvailable(this)) { status?.text = "  sem reconhecimento de voz"; focarCampo(); return }
    pararVoz()
    status?.text = "  Ouvindo…"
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
    status?.text = "  Ouvindo…"
    ilhaEscuta(true)
    r.setRecognitionListener(object : RecognitionListener {
      override fun onReadyForSpeech(params: Bundle?) {}
      override fun onBeginningOfSpeech() {}
      override fun onRmsChanged(rmsdB: Float) { onda?.volume(rmsdB) }
      override fun onBufferReceived(buffer: ByteArray?) {}
      override fun onEndOfSpeech() { status?.text = "  Pensando…"; onda?.volume(-2f); ilhaEscuta(false) }
      override fun onError(error: Int) {
        soltarMicrofone()
        ilhaEscuta(false)
        status?.text = if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) "  sem microfone" else "  não ouvi"
        if (resposta?.text.isNullOrBlank()) resposta?.text = "Toque no microfone para tentar de novo, ou escreva."
        orbe?.energia = 0.4f
      }
      override fun onPartialResults(partialResults: Bundle?) {
        partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { resposta?.text = "“$it”"; resposta?.setTextColor(fraco()) }
      }
      override fun onResults(results: Bundle?) {
        soltarMicrofone()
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

  private fun enviar(texto: String, voz: Boolean, mostrar: String? = null) {
    val t = texto.trim()
    if (t.isEmpty()) return
    val meu = ++pedidoAtual
    campo?.setText("")
    status?.text = "  Pensando…"
    resposta?.text = mostrar ?: "“$t”"; resposta?.setTextColor(fraco())
    onda?.visibility = View.GONE
    orbe?.energia = 0.7f
    val enderecos = Config.enderecos(this)
    val token = Config.token(this)
    // 07/12: pedido que demora (mais de 3 s) aparece na Hyper Island, como no app.
    val ilha = Runnable { ilha(true) }
    principal.postDelayed(ilha, 3000)
    fio.execute {
      val r = if (enderecos.isEmpty() || token.isEmpty()) null else Rede.pedir(enderecos, token, t, voz)
      principal.post {
        principal.removeCallbacks(ilha); ilha(false)
        if (meu != pedidoAtual) return@post
        orbe?.energia = 0f
        if (r == null) {
          status?.text = "  sem o PC"
          resposta?.setTextColor(texto())
          resposta?.text = "Não consegui falar com o PC agora. Abra o ELYSIUM para conferir a conexão."
          return@post
        }
        status?.text = "  "
        resposta?.setTextColor(texto())
        resposta?.text = r.first
        // 01/12 (escolha do dono: "Sempre"): fala a resposta também quando foi escrita.
        if (r.first.isNotBlank()) falar(r.second, token, r.first, meu)
      }
    }
  }

  /** 08/12: "Ouvindo…" com o tempo correndo na Hyper Island enquanto o microfone da bolha escuta. */
  private fun ilhaEscuta(mostrar: Boolean) {
    val i = Intent("expo.modules.notificacoes.ILHA_EXTERNA").setClassName(packageName, "expo.modules.notificacoes.IlhaReceptor").putExtra("id", "ouvindo:bolha")
    if (!mostrar) i.putExtra("encerrar", true)
    else {
      val agora = System.currentTimeMillis()
      i.putExtra("assunto", "ouvindo").putExtra("titulo", "Ely ouvindo").putExtra("texto", "Pode falar…").putExtra("curto", "Ouvindo").putExtra("inicioEm", agora)
      i.putExtra("foco", """{"param_v2":{"protocol":1,"business":"ouvindo","updatable":true,"ticker":"Ely ouvindo","enableFloat":false,"islandFirstFloat":false,"timeout":2,"param_island":{"islandProperty":1,"bigIslandArea":{"imageTextInfoLeft":{"type":1,"picInfo":{"type":1,"pic":"miui.focus.pic_ely"},"textInfo":{"title":"Ouvindo"}},"sameWidthDigitInfo":{"timerInfo":{"timerType":1,"timerWhen":$agora,"timerTotal":$agora,"timerSystemCurrent":$agora}}},"smallIslandArea":{"picInfo":{"type":1,"pic":"miui.focus.pic_ely"}}},"baseInfo":{"type":2,"title":"Ely ouvindo","content":"Pode falar…"}}}""")
    }
    runCatching { sendBroadcast(i) }
  }

  /** A ilha "Ely pensando…" pelo módulo de notificações (broadcast explícito para o `IlhaReceptor`). */
  private fun ilha(mostrar: Boolean) {
    val i = Intent("expo.modules.notificacoes.ILHA_EXTERNA").setClassName(packageName, "expo.modules.notificacoes.IlhaReceptor").putExtra("id", "ely")
    if (!mostrar) i.putExtra("encerrar", true)
    else {
      i.putExtra("titulo", "Ely").putExtra("texto", "Pensando na sua pergunta…").putExtra("curto", "Ely…")
      i.putExtra("foco", """{"param_v2":{"protocol":1,"business":"ely","updatable":true,"ticker":"Ely pensando…","enableFloat":false,"islandFirstFloat":false,"param_island":{"islandProperty":1,"bigIslandArea":{"imageTextInfoLeft":{"type":1,"picInfo":{"type":1,"pic":"miui.focus.pic_ely"},"textInfo":{"title":"Ely"}},"imageTextInfoRight":{"type":2,"textInfo":{"title":"pensando…"}}},"smallIslandArea":{"picInfo":{"type":1,"pic":"miui.focus.pic_ely"}}},"baseInfo":{"type":2,"title":"Ely","content":"Pensando na sua pergunta…"}}}""")
    }
    runCatching { sendBroadcast(i) }
  }

  /** A resposta na voz neural do PC (nunca a voz do Android: "só a voz neural"). */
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
    status?.text = "  "
    resposta?.setTextColor(texto()); resposta?.text = msg
  }

  fun colado(texto: String) {
    painel?.visibility = View.VISIBLE
    if (texto.isEmpty()) { anexoFalhou("Não tem nada copiado agora."); return }
    val link = Regex("^https?://\\S+$").matches(texto)
    val pedido = if (link) "${perguntaDoCampo("Lê esse link e me resume o principal.")} $texto"
      else "${perguntaDoCampo("Olha isto e me diz o principal:")}\n\n\"\"\"\n${texto.take(30_000)}\n\"\"\""
    enviar(pedido, false, mostrar = if (link) "🔗 $texto" else "📋 ${texto.take(80)}${if (texto.length > 80) "…" else ""}")
  }

  fun arquivoEscolhido(uri: Uri) {
    painel?.visibility = View.VISIBLE
    val nome = runCatching {
      contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
    }.getOrNull() ?: "arquivo"
    val tipo = contentResolver.getType(uri) ?: ""
    val meu = ++pedidoAtual
    status?.text = "  Lendo…"
    resposta?.setTextColor(fraco()); resposta?.text = "📎 $nome"
    onda?.visibility = View.GONE
    orbe?.energia = 0.7f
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
        orbe?.energia = 0f
        status?.text = "  "
        resposta?.setTextColor(texto())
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

  private fun falar(base: String, token: String, texto: String, meu: Int) {
    fio.execute {
      val arq = Rede.voz(base, token, texto, File(cacheDir, "ely-bolha.audio")) ?: return@execute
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
