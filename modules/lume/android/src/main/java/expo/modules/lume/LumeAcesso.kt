package expo.modules.lume

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import android.view.Display
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.min

/**
 * Os olhos e as mãos do Lume nos apps do celular (24/12). Quem liga a permissão é o dono, nas
 * configurações de acessibilidade. Parado, não lê nada: só trabalha entre `comecar` e o fim de uma
 * tarefa que ele pediu, com o cursor e o Parar à vista. Quem decide os passos é o motor do PC
 * (`TarefaNoCelular` busca as ordens e devolve o que aconteceu).
 */
class LumeAcesso : AccessibilityService() {
  companion object { @Volatile var atual: LumeAcesso? = null }

  /** Erro que o motor entende: `parado` encerra a tarefa. `motivo` diz ao PC quem parou, numa palavra. */
  internal class Falha(msg: String, val parado: String? = null, val motivo: String? = null) : Exception(msg)

  private val principal = Handler(Looper.getMainLooper())
  private var bloqueados: List<String> = emptyList()
  private var trocarTudo = false // o "ctrl+a" do motor: o próximo texto entra no lugar do antigo
  private var ultimaFoto = 0L
  @Volatile private var ultimoGesto = 0L
  /** Bloqueou a tela ou tocou nela: a próxima ordem já não vale. */
  @Volatile private var interrompido: Falha? = null
  /** Parada que não veio da pílula: com uma pergunta aberta não há ordem que a leve ao PC. */
  internal val paradaDeFora: String? get() = interrompido?.motivo?.takeIf { it == "tela" || it == "permissao" }
  internal var camada: CamadaDoLume? = null
    private set

  private val telaApagou = object : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) { interromper("a tela foi bloqueada", "parar", "tela") }
  }

  override fun onServiceConnected() { atual = this; Cuidado.Vigia.comecar(this) }
  override fun onAccessibilityEvent(e: AccessibilityEvent?) {}
  override fun onInterrupt() {}
  override fun onUnbind(i: Intent?): Boolean { interromper("a permissão foi desligada", "parar", "permissao"); fecharOlho(); desmontar(); if (atual === this) atual = null; return super.onUnbind(i) }

  fun interromper(porQue: String, parado: String, motivo: String) { if (TarefaNoCelular.rodando) interrompido = Falha(porQue, parado, motivo) }

  // ── começo e fim da tarefa ───────────────────────────────────────────────

  /**
   * Esquece a tarefa anterior, na hora e antes de a nova rodar. Isto ficava em `montar`, que espera a vez
   * na linha principal: a primeira ordem chegava antes, com o Parar da outra ainda guardado.
   */
  internal fun limpar() { interrompido = null; trocarTudo = false; bloqueados = emptyList() }

  /** Na linha principal, como `desmontar`. */
  internal fun montar(aoParar: () -> Unit, aoResponder: (Boolean) -> Unit, aoDizer: (String) -> Unit): CamadaDoLume {
    camada?.tirar()
    val nova = CamadaDoLume(this, Pele(this), aoParar, aoResponder, aoDizer) {
      // Toque fora da pílula. O do próprio Lume também chega aqui, então o recente não conta.
      if (SystemClock.uptimeMillis() - ultimoGesto > 900) interromper("você mexeu na tela", "toque", "toque")
    }.also { it.por() }
    camada = nova
    runCatching {
      val f = IntentFilter(Intent.ACTION_SCREEN_OFF)
      if (Build.VERSION.SDK_INT >= 33) registerReceiver(telaApagou, f, Context.RECEIVER_NOT_EXPORTED) else @Suppress("UnspecifiedRegisterReceiverFlag") registerReceiver(telaApagou, f)
    }
    return nova
  }
  internal fun desmontar() {
    runCatching { unregisterReceiver(telaApagou) }
    camada?.tirar(); camada = null
  }

  // ── as ordens (fio da tarefa) ────────────────────────────────────────────

  internal fun fazer(cmd: String, d: JSONObject): JSONObject {
    // Ele encostou na tela e depois disse que pode seguir: o PC manda começar de novo.
    if (cmd == "comecar" && interrompido?.motivo == "toque") interrompido = null
    if (cmd != "terminar" && cmd != "parar") interrompido?.let { throw it }
    return when (cmd) {
      "comecar" -> {
        bloqueados = d.optJSONArray("bloqueados")?.let { a -> List(a.length()) { a.optString(it) } }.orEmpty()
        val cor = runCatching { Color.parseColor(d.optString("cor")) }.getOrDefault(Color.parseColor("#F0B955"))
        naTela { camada?.cursor?.vestir(cor) }
        JSONObject()
      }
      // O próprio app na frente não é o alvo: sai para a tela inicial.
      "ativar" -> { if (raiz()?.packageName == packageName) { performGlobalAction(GLOBAL_ACTION_HOME); dormir(700) }; JSONObject() }
      "janela" -> janela()
      "foto" -> foto(d)
      "focado" -> focado()
      "endereco" -> endereco()
      "ponto" -> ponto(d.optInt("x"), d.optInt("y"))
      "clicar" -> { clicar(d); JSONObject() }
      "ajustar" -> ajustar(d)
      "mover" -> { levar(d.optInt("x"), d.optInt("y"), d.optLong("ms", 300)); JSONObject() }
      "arrastar" -> { arrastar(d); JSONObject() }
      "escrever" -> { escrever(d.optString("texto"), d.optLong("ritmo", 20)); JSONObject() }
      "tecla" -> { tecla(d.optString("combo")); JSONObject() }
      "rolar" -> { rolar(d.optInt("passos") > 0); JSONObject() }
      "assentar" -> { assentar(d.optLong("max", 1000)); JSONObject() }
      "abrir" -> if (d.optString("url").startsWith("https://")) abrirEndereco(d.optString("url")) else abrir(d.optString("nome"), d.optJSONArray("pacotes")?.let { l -> (0 until l.length()).map { l.optString(it) } }.orEmpty())
      "sistema" -> JSONObject().put("feito", sistema(d.optString("acao")))
      "terminar", "parar" -> { naTela { camada?.cursor?.sumir() }; JSONObject() }
      "area" -> JSONObject().put("elementos", JSONArray())
      else -> throw Falha("o celular não conhece a ordem $cmd")
    }
  }

  private fun dormir(ms: Long) {
    val fim = SystemClock.uptimeMillis() + ms
    while (true) { interrompido?.let { throw it }; val falta = fim - SystemClock.uptimeMillis(); if (falta <= 0) return; Thread.sleep(min(falta, 60)) }
  }
  private fun <T> naTela(f: () -> T): T? {
    var r: T? = null; val t = CountDownLatch(1)
    principal.post { try { r = f() } finally { t.countDown() } }
    t.await(2, TimeUnit.SECONDS)
    return r
  }

  private fun raiz(): AccessibilityNodeInfo? {
    repeat(6) { daFrente()?.let { return it }; Thread.sleep(60) }
    return null
  }
  /** O app da frente. A pílula e o painel do Lume, quando pegam o foco, não contam. */
  internal fun daFrente(): AccessibilityNodeInfo? {
    val r = rootInActiveWindow ?: return null
    if (r.packageName != packageName || r.window?.type == AccessibilityWindowInfo.TYPE_APPLICATION) return r
    return runCatching { windows.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }.maxByOrNull { it.layer }?.root }.getOrNull()
  }
  /** Conferido na hora de agir: o app pode ter trocado depois que o motor olhou a tela. */
  private fun livre() { if (raiz()?.let { ehBloqueado(it) } == true) throw Falha("este app é bloqueado, não mexo nele") }
  private fun tela(): Rect {
    val wm = getSystemService(WINDOW_SERVICE) as WindowManager
    if (Build.VERSION.SDK_INT >= 30) return Rect(wm.maximumWindowMetrics.bounds)
    val m = android.util.DisplayMetrics(); @Suppress("DEPRECATION") wm.defaultDisplay.getRealMetrics(m)
    return Rect(0, 0, m.widthPixels, m.heightPixels)
  }
  /** Onde está o teclado, se aberto: tocar ali bateria nas letras. */
  private fun teclado(): Rect? = runCatching { windows.firstOrNull { it.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD }?.let { w -> Rect().also { w.getBoundsInScreen(it) } } }.getOrNull()?.takeIf { it.height() > 80 }

  private fun tituloDe(r: AccessibilityNodeInfo): String = runCatching { r.window?.title?.toString() }.getOrNull().orEmpty()
  private fun ehBloqueado(r: AccessibilityNodeInfo): Boolean {
    val p = r.packageName?.toString().orEmpty()
    return Bloqueio.vale(p, "${Apps.nome(this, p)} | ${tituloDe(r)} | ${enderecoDoNavegador(r, p).orEmpty()}", bloqueados + bloqueadosDoOlho)
  }

  private fun janela(): JSONObject {
    val r = raiz() ?: return JSONObject().put("titulo", "").put("processo", "").put("elementos", JSONArray())
    val p = r.packageName?.toString().orEmpty(); val nome = Apps.nome(this, p)
    if (ehBloqueado(r)) return JSONObject().put("titulo", "").put("processo", nome).put("elementos", JSONArray()).put("bloqueada", true)
    val t = tela()
    return JSONObject().put("titulo", tituloDe(r).ifEmpty { nome }).put("processo", nome).put("elementos", Olhos.json(Olhos.ler(r, t))).put("tela", JSONObject().put("w", t.width()).put("h", t.height()))
  }

  private fun ponto(x: Int, y: Int): JSONObject {
    val r = raiz() ?: return JSONObject().put("nome", "")
    if (ehBloqueado(r)) return JSONObject().put("nome", "").put("bloqueada", true)
    return JSONObject().put("nome", noPonto(r, x, y)?.nome.orEmpty())
  }
  /** O menor botão que cobre o ponto. */
  private fun noPonto(r: AccessibilityNodeInfo, x: Int, y: Int) = Olhos.ler(r, tela()).filter { it.tipo != "Text" && it.r.contains(x, y) }.minByOrNull { it.r.width().toLong() * it.r.height() }

  private fun campoComFoco(r: AccessibilityNodeInfo? = raiz()): AccessibilityNodeInfo? = r?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)

  private fun focado(): JSONObject {
    val r = raiz() ?: return JSONObject().put("nome", "").put("tipo", "Document").put("processo", "")
    val nome = Apps.nome(this, r.packageName?.toString().orEmpty())
    if (ehBloqueado(r)) return JSONObject().put("nome", "").put("tipo", "Document").put("processo", nome).put("bloqueada", true)
    val f = campoComFoco(r)
    return JSONObject().put("nome", f?.let { Olhos.nomeDe(it) }.orEmpty()).put("tipo", if (f == null) "Document" else if (f.isEditable) "Edit" else "Button").put("senha", f?.isPassword == true).put("processo", nome).put("titulo", tituloDe(r))
  }

  // ── onde estou (para a senha certa) ──────────────────────────────────────

  private val barras = listOf("url_bar", "mozac_browser_toolbar_url_view", "location_bar_edit_text", "url_field", "omnibarTextInput")
  private val navegadores = Regex("chrome|firefox|mozilla|browser|brave|emmx|opera|vivaldi|duckduckgo", RegexOption.IGNORE_CASE)
  private fun enderecoDoNavegador(r: AccessibilityNodeInfo, p: String): String? {
    if (!navegadores.containsMatchIn(p)) return null
    val t = barras.firstNotNullOfOrNull { b -> r.findAccessibilityNodeInfosByViewId("$p:id/$b").firstOrNull()?.text?.toString()?.trim()?.takeIf { it.contains('.') && !it.contains(' ') } } ?: return ""
    if (t.startsWith("http://") || t.startsWith("https://")) return t
    val aviso = Bloqueio.norm(listOf("location_bar_status_icon", "security_button", "mozac_browser_toolbar_security_indicator").firstNotNullOfOrNull { b -> r.findAccessibilityNodeInfosByViewId("$p:id/$b").firstOrNull()?.contentDescription?.toString() }.orEmpty())
    return (if (Regex("nao (e )?segur|not secure|insecure|perigos|danger").containsMatchIn(aviso)) "http://" else "https://") + t
  }
  private fun endereco(): JSONObject {
    val r = raiz() ?: throw Falha("não consegui ler a tela")
    val p = r.packageName?.toString().orEmpty(); val url = enderecoDoNavegador(r, p)
    if (url != null) return JSONObject().put("url", url).put("processo", if (url.isEmpty()) "chrome" else Apps.nome(this, p))
    // Página aberta dentro de outro app: não dá para saber de quem é, então a senha do app não vale nela.
    var n = campoComFoco(r); var web = false
    while (n != null && !web) { web = n.className?.toString()?.contains("WebView") == true; n = n.parent }
    return JSONObject().put("url", "").put("processo", if (web) "página dentro do app" else Apps.nome(this, p))
  }

  // ── a foto ───────────────────────────────────────────────────────────────

  @Synchronized private fun foto(d: JSONObject): JSONObject {
    val t = tela()
    // O cursor não sai na foto; a pílula é pintada por cima.
    naTela { camada?.cursor?.esconder(true) }; Thread.sleep(45)
    val cheia = try { if (raiz()?.let { ehBloqueado(it) } == true) null else capturar() } finally { principal.post { camada?.cursor?.esconder(false) } }
    val w = cheia?.width ?: t.width(); val h = cheia?.height ?: t.height()
    val largura = min(w, if (d.has("largura")) d.optInt("largura") else if (h > w) 720 else 1280)
    val menor = Bitmap.createBitmap(largura, h * largura / w, Bitmap.Config.ARGB_8888)
    val c = Canvas(menor); val e = largura / w.toFloat(); c.scale(e, e)
    if (cheia != null) c.drawBitmap(cheia, 0f, 0f, Paint(Paint.FILTER_BITMAP_FLAG)) else c.drawColor(Color.LTGRAY)
    val tinta = Paint().apply { color = Color.GRAY }
    camada?.lugarDaPilula()?.let { c.drawRect(it, tinta) }
    d.optJSONArray("cobrir")?.let { a -> for (i in 0 until a.length()) a.optJSONObject(i)?.let { o -> c.drawRect(o.optDouble("l").toFloat(), o.optDouble("t").toFloat(), (o.optDouble("l") + o.optDouble("w")).toFloat(), (o.optDouble("t") + o.optDouble("h")).toFloat(), tinta) } }
    cheia?.recycle()
    val jpg = ByteArrayOutputStream().also { menor.compress(Bitmap.CompressFormat.JPEG, 80, it) }.toByteArray()
    // A miniatura diz ao motor se a tela mudou. O relógio lá em cima não conta.
    val mini = Bitmap.createScaledBitmap(menor, 36, 64, true); val px = IntArray(36 * 64); mini.getPixels(px, 0, 36, 0, 0, 36, 64)
    val cinza = ByteArray(px.size) { if (it < 36 * 3) 0 else Color.green(px[it]).toByte() }
    if (mini !== menor) mini.recycle(); menor.recycle()
    return JSONObject().put("jpg", Base64.encodeToString(jpg, Base64.NO_WRAP)).put("mini", Base64.encodeToString(cinza, Base64.NO_WRAP)).put("w", w).put("h", h).put("vazia", cheia == null)
  }
  /** Null quando o Android não deixa (versão antiga, app protegido): o motor segue só com a lista. */
  private fun capturar(): Bitmap? {
    if (Build.VERSION.SDK_INT < 30) return null
    repeat(4) {
      // O Android recusa fotos coladas uma na outra.
      val falta = (if (Build.VERSION.SDK_INT >= 34) 340 else 1010) - (SystemClock.uptimeMillis() - ultimaFoto)
      if (falta > 0) Thread.sleep(falta)
      ultimaFoto = SystemClock.uptimeMillis()
      var b: Bitmap? = null; var erro = 0; val t = CountDownLatch(1)
      takeScreenshot(Display.DEFAULT_DISPLAY, { it.run() }, object : TakeScreenshotCallback {
        override fun onSuccess(s: ScreenshotResult) {
          runCatching { b = Bitmap.wrapHardwareBuffer(s.hardwareBuffer, s.colorSpace)?.copy(Bitmap.Config.ARGB_8888, false) }
          runCatching { s.hardwareBuffer.close() }; t.countDown()
        }
        override fun onFailure(e: Int) { erro = e; t.countDown() }
      })
      t.await(4, TimeUnit.SECONDS)
      if (b != null) return b
      if (erro != ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT) return null
    }
    return null
  }

  // ── o olho da conversa ao vivo (01/01) ───────────────────────────────────

  private var bloqueadosDoOlho: List<String> = emptyList()
  @Volatile private var olhoAberto = false
  @Volatile private var vezDoOlho = 0
  private var vistoEm = 0L; private var visto = ByteArray(0)
  private var aviso: android.view.View? = null

  /**
   * A próxima imagem para a conversa: espera a tela mudar, no máximo uma por segundo. "" = nada novo em 8 s;
   * "bloqueada" = app que ele não vê; "fechou" = ele tocou no aviso, a tela apagou ou a permissão saiu.
   */
  internal fun olhar(fechar: Boolean, dele: List<String>): String {
    val minha = ++vezDoOlho // a pergunta mais nova vale; a que ficou esperando sai
    if (fechar) { fecharOlho(); vistoEm = 0; return "fechou" }
    bloqueadosDoOlho = dele
    // Ele fechou pelo aviso entre uma pergunta e outra: a próxima conta isso em vez de abrir de novo.
    if (!olhoAberto) { if (vistoEm != 0L) { vistoEm = 0; return "fechou" }; olhoAberto = true; visto = ByteArray(0); naTela { porAviso() } }
    val ate = SystemClock.uptimeMillis() + 8000
    while (true) {
      // No meio de uma tarefa as mãos também fotografam: o olho vai mais devagar.
      val falta = vistoEm + (if (TarefaNoCelular.rodando) 2500 else 1000) - SystemClock.uptimeMillis()
      if (falta > 0) Thread.sleep(falta)
      if (getSystemService(android.os.PowerManager::class.java)?.isInteractive == false) fecharOlho()
      if (minha != vezDoOlho) return "fechou"
      if (!olhoAberto) { vistoEm = 0; return "fechou" }
      vistoEm = SystemClock.uptimeMillis()
      val apps = aVista()
      if (apps.isEmpty() || apps.any { ehBloqueado(it) }) { visto = ByteArray(0); return "bloqueada" }
      val senhas = JSONArray(); apps.forEach { r -> Olhos.ler(r, tela()).filter { e -> e.senha }.forEach { e -> senhas.put(e.json(0)) } }
      val f = foto(JSONObject().put("largura", 720).put("cobrir", senhas))
      val mini = Base64.decode(f.getString("mini"), Base64.NO_WRAP)
      val mudou = mini.size != visto.size || mini.indices.count { kotlin.math.abs((mini[it].toInt() and 255) - (visto[it].toInt() and 255)) > 10 } >= 3
      // O app pode ter trocado no meio da foto.
      if (aVista().let { it.isEmpty() || it.any { r -> ehBloqueado(r) } }) { visto = ByteArray(0); return "bloqueada" }
      if (mudou && !f.optBoolean("vazia")) { visto = mini; return f.getString("jpg") }
      if (SystemClock.uptimeMillis() > ate) return ""
    }
  }
  /** Todos os apps que aparecem na foto: com a tela dividida são dois. Vazio: não deu para saber, e aí não se olha. */
  private fun aVista(): List<AccessibilityNodeInfo> {
    val apps = runCatching { windows.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION } }.getOrDefault(emptyList())
    val raizes = apps.mapNotNull { runCatching { it.root }.getOrNull() }
    return if (raizes.size < apps.size) emptyList() else raizes.ifEmpty { listOfNotNull(daFrente()) }
  }
  private fun fecharOlho() { olhoAberto = false; principal.post { aviso?.let { v -> runCatching { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(v) } }; aviso = null } }
  /** Aceso enquanto ele vê, por cima de qualquer app: um toque fecha. */
  private fun porAviso() {
    if (aviso != null) return
    fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    val v = android.widget.TextView(this).apply {
      text = "Lume vendo  ✕"; setTextColor(Color.WHITE); textSize = 13f; setPadding(dp(14), dp(8), dp(14), dp(8)); contentDescription = "O Lume está vendo a tela. Toque para parar"
      background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = dp(18).toFloat(); setColor(Color.parseColor("#1F8F55")) }
      setOnClickListener { fecharOlho() }
    }
    val p = WindowManager.LayoutParams(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, android.graphics.PixelFormat.TRANSLUCENT)
    p.gravity = android.view.Gravity.TOP or android.view.Gravity.CENTER_HORIZONTAL; p.y = dp(6)
    runCatching { (getSystemService(WINDOW_SERVICE) as WindowManager).addView(v, p); aviso = v }.onFailure { olhoAberto = false }
  }

  // ── as mãos ──────────────────────────────────────────────────────────────

  /** O cursor anda até o ponto, à vista. A pílula sai da frente se estiver em cima dele. */
  private fun levar(x: Int, y: Int, ms: Long) {
    if (naTela { camada?.desviar(x, y) } == true) dormir(160)
    naTela { camada?.cursor?.ir(x.toFloat(), y.toFloat(), ms) }
    dormir(ms + 40)
  }
  private fun gesto(g: GestureDescription): Boolean {
    var ok = false; val t = CountDownLatch(1)
    ultimoGesto = SystemClock.uptimeMillis() + 60_000 // durante o gesto, nenhum toque conta como dele
    val foi = dispatchGesture(g, object : GestureResultCallback() {
      override fun onCompleted(d: GestureDescription?) { ok = true; t.countDown() }
      override fun onCancelled(d: GestureDescription?) { t.countDown() }
    }, null)
    if (foi) t.await(6, TimeUnit.SECONDS)
    ultimoGesto = SystemClock.uptimeMillis()
    return foi && ok
  }
  private fun toque(x: Int, y: Int) = Path().apply { moveTo(x.toFloat(), y.toFloat()); lineTo(x + 1f, y.toFloat()) }

  /** Põe uma barra de ajuste num número, sem arrastar o dedo. */
  private fun ajustar(d: JSONObject): JSONObject {
    val x = d.optInt("x"); val y = d.optInt("y")
    levar(x, y, min(300, d.optLong("ms", 300)))
    livre()
    val no = raiz()?.let { r -> Olhos.ler(r, tela()).firstOrNull { it.tipo == "Slider" && it.r.contains(x, y) }?.no } ?: throw Falha("não achei a barra nesse lugar")
    val faixa = no.rangeInfo ?: throw Falha("essa barra só mostra, não dá para mexer nela")
    val certo = d.optDouble("valor").toFloat().coerceIn(faixa.min, faixa.max)
    val dados = android.os.Bundle().apply { putFloat(AccessibilityNodeInfo.ACTION_ARGUMENT_PROGRESS_VALUE, certo) }
    if (!no.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SET_PROGRESS.id, dados)) throw Falha("a barra não aceitou. Arraste o botão dela")
    dormir(150); no.refresh()
    return JSONObject().put("valor", Olhos.valorDaBarra(no))
  }

  private fun clicar(d: JSONObject) {
    val x = d.optInt("x"); val y = d.optInt("y")
    trocarTudo = false
    levar(x, y, d.optLong("ms", 400))
    livre()
    naTela { camada?.cursor?.apertar() }
    val longo = d.optString("botao") == "direito"
    // Atrás do teclado o dedo bateria nas letras: aciona o botão direto.
    if (teclado()?.contains(x, y) == true) {
      val no = raiz()?.let { noPonto(it, x, y)?.no }
      if (no?.performAction(if (longo) AccessibilityNodeInfo.ACTION_LONG_CLICK else AccessibilityNodeInfo.ACTION_CLICK) == true) return
      throw Falha("o teclado está na frente: aperte esc para fechar e tente de novo")
    }
    val g = GestureDescription.Builder()
    if (longo) g.addStroke(GestureDescription.StrokeDescription(toque(x, y), 0, 700))
    else for (i in 0 until d.optInt("vezes", 1).coerceIn(1, 2)) g.addStroke(GestureDescription.StrokeDescription(toque(x, y), i * 160L, 60))
    if (gesto(g.build())) return
    interrompido?.let { throw it }
    if (raiz()?.let { noPonto(it, x, y)?.no }?.performAction(AccessibilityNodeInfo.ACTION_CLICK) != true) throw Falha("o toque não entrou")
  }
  private fun arrastar(d: JSONObject) {
    val x = d.optInt("x"); val y = d.optInt("y"); val x2 = d.optInt("x2"); val y2 = d.optInt("y2"); val ms = d.optLong("ms", 400).coerceIn(250, 1500)
    levar(x, y, ms / 2)
    livre()
    naTela { camada?.cursor?.ir(x2.toFloat(), y2.toFloat(), ms) }
    if (!gesto(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(Path().apply { moveTo(x.toFloat(), y.toFloat()); lineTo(x2.toFloat(), y2.toFloat()) }, 0, ms)).build())) throw Falha("o arrasto não entrou")
  }

  private fun por(no: AccessibilityNodeInfo, t: String) = no.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, t) })
  /** Letra por letra, à vista. A senha entra de uma vez. */
  private fun escrever(texto: String, ritmo: Long) {
    livre()
    val no = campoComFoco()?.takeIf { it.isEditable } ?: throw Falha("nenhum campo de texto está com o cursor")
    val antes = if (trocarTudo || no.isPassword || no.isShowingHintText) "" else no.text?.toString().orEmpty()
    trocarTudo = false
    if (!no.isPassword) {
      val pulo = 1 + texto.length / 160
      var i = pulo
      while (i < texto.length) { if (!por(no, antes + texto.substring(0, i))) break; dormir(ritmo.coerceIn(8, 120)); i += pulo }
    }
    if (!por(no, antes + texto)) throw Falha("este campo não aceitou o texto")
    val fim = antes.length + texto.length
    no.performAction(AccessibilityNodeInfo.ACTION_SET_SELECTION, Bundle().apply { putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_START_INT, fim); putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_END_INT, fim) })
  }

  private fun tecla(combo: String) {
    when (combo) {
      "enter" -> {
        val no = campoComFoco() ?: throw Falha("nenhum campo está com o cursor")
        if (Build.VERSION.SDK_INT < 30 || !no.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id)) throw Falha("o enter não funciona neste campo: use o botão da tela")
      }
      "esc", "voltar", "back", "alt+left" -> performGlobalAction(GLOBAL_ACTION_BACK)
      "inicio", "home", "win" -> performGlobalAction(GLOBAL_ACTION_HOME)
      "recentes", "alt+tab" -> performGlobalAction(GLOBAL_ACTION_RECENTS)
      "ctrl+a" -> {
        val no = campoComFoco() ?: throw Falha("nenhum campo está com o cursor")
        trocarTudo = true
        no.performAction(AccessibilityNodeInfo.ACTION_SET_SELECTION, Bundle().apply { putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_START_INT, 0); putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_END_INT, no.text?.length ?: 0) })
      }
      "backspace", "delete" -> {
        val no = campoComFoco()?.takeIf { it.isEditable } ?: throw Falha("nenhum campo está com o cursor")
        por(no, if (trocarTudo || no.isShowingHintText) "" else no.text?.toString().orEmpty().dropLast(1)); trocarTudo = false
      }
      else -> throw Falha("essa tecla não existe no celular")
    }
  }

  /** O que o Android faz sozinho: voltar, notificações, print, lanterna, volume, uma página das Configurações. */
  private fun sistema(acao: String): Boolean {
    return when {
      acao == "voltar" -> performGlobalAction(GLOBAL_ACTION_BACK)
      // O PC pediu: olha, arruma e conta no aviso deste celular.
      acao == "chave_cuidar" -> { Thread { Cuidado.arrumarEAvisar(applicationContext) }.start(); true }
      acao.startsWith("chave_") -> Shizu.virar(this, acao.removePrefix("chave_"))
      acao == "inicio" -> performGlobalAction(GLOBAL_ACTION_HOME)
      acao == "recentes" -> performGlobalAction(GLOBAL_ACTION_RECENTS)
      acao == "dividir" -> performGlobalAction(GLOBAL_ACTION_TOGGLE_SPLIT_SCREEN)
      acao == "energia" -> performGlobalAction(GLOBAL_ACTION_POWER_DIALOG)
      // Recentes duas vezes é o gesto do Android para voltar ao app de antes.
      acao == "app_anterior" -> performGlobalAction(GLOBAL_ACTION_RECENTS) && run { Thread.sleep(350); performGlobalAction(GLOBAL_ACTION_RECENTS) }
      acao == "notificacoes" -> performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS)
      acao == "rapidos" -> performGlobalAction(GLOBAL_ACTION_QUICK_SETTINGS)
      acao == "bloquear" -> Build.VERSION.SDK_INT >= 28 && performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN)
      acao == "print" -> Build.VERSION.SDK_INT >= 28 && performGlobalAction(GLOBAL_ACTION_TAKE_SCREENSHOT)
      else -> Aparelho.fazer(this, acao)
    }
  }

  private fun rolar(paraCima: Boolean) {
    livre()
    val r = raiz() ?: throw Falha("não consegui ler a tela")
    var maior: AccessibilityNodeInfo? = null; var area = 0L
    fun procurar(n: AccessibilityNodeInfo, fundo: Int) {
      if (fundo > 60) return
      if (n.isScrollable && n.isVisibleToUser) { val b = Rect(); n.getBoundsInScreen(b); val a = b.width().toLong() * b.height(); if (b.height() > b.width() / 3 && a > area) { area = a; maior = n } }
      for (i in 0 until n.childCount) n.getChild(i)?.let { procurar(it, fundo + 1) }
    }
    procurar(r, 0)
    val t = tela()
    if (maior?.performAction(if (paraCima) AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD else AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) == true) return
    if (maior != null) return // já está no fim
    val x = t.centerX().toFloat(); val a = t.height() * (if (paraCima) 0.35f else 0.7f); val b = t.height() * (if (paraCima) 0.7f else 0.35f)
    gesto(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(Path().apply { moveTo(x, a); lineTo(x, b) }, 0, 350)).build())
  }

  /** Espera a tela parar de mudar, até `max`. */
  private fun assentar(max: Long) {
    val fim = SystemClock.uptimeMillis() + max; var antes = 0; var iguais = 0
    dormir(120)
    while (SystemClock.uptimeMillis() < fim) {
      val agora = daFrente()?.let { r -> Olhos.ler(r, tela()).fold(r.packageName.hashCode()) { h, e -> h * 31 + e.nome.hashCode() + e.r.hashCode() } } ?: 0
      if (agora != 0 && agora == antes) { if (++iguais >= 2) return } else iguais = 0
      antes = agora
      dormir(110)
    }
  }

  private fun abrir(nome: String, pacotes: List<String>): JSONObject {
    val (pacote, rotulo) = Apps.abrir(this, nome, pacotes) ?: return JSONObject().put("instalados", JSONArray(Apps.nomes(this)))
    val fim = SystemClock.uptimeMillis() + 5000
    while (SystemClock.uptimeMillis() < fim) { if (daFrente()?.packageName == pacote) return JSONObject().put("aberto", rotulo); dormir(120) }
    throw Falha("o $rotulo não abriu")
  }

  /** Um endereço já com a busca pronta: abre no app dele (YouTube, Maps) ou no navegador. */
  private fun abrirEndereco(url: String): JSONObject {
    val antes = daFrente()?.packageName
    try { startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { return JSONObject() }
    val fim = SystemClock.uptimeMillis() + 4000
    while (SystemClock.uptimeMillis() < fim) { val p = daFrente()?.packageName; if (p != null && p != antes && p != packageName) break; dormir(120) }
    return JSONObject().put("aberto", daFrente()?.packageName?.let { Apps.nome(this, it.toString()) } ?: "navegador")
  }
}
