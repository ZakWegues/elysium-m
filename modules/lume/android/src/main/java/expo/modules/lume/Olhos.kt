package expo.modules.lume

import android.content.Context
import android.graphics.Rect
import android.view.accessibility.AccessibilityNodeInfo
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer

/** Um controle da tela, no formato que o motor do PC já conhece. */
internal class Item(val no: AccessibilityNodeInfo, val tipo: String, val nome: String, val valor: String, val estado: String, val foco: Boolean, val senha: Boolean, val r: Rect) {
  fun json(id: Int) = JSONObject().put("id", id).put("tipo", tipo).put("nome", nome)
    .put("x", r.centerX()).put("y", r.centerY()).put("l", r.left).put("t", r.top).put("w", r.width()).put("h", r.height()).apply {
      if (valor.isNotEmpty()) put("valor", valor)
      if (estado.isNotEmpty()) put("estado", estado)
      if (foco) put("foco", true)
      if (senha) put("senha", true)
    }
}

/** Lê os botões do app da frente. Texto dentro de um botão vira o nome dele e não aparece de novo solto. */
internal object Olhos {
  private const val MAXIMO = 130
  /** Página enorme: olha só o começo, para não travar a tarefa. */
  private const val VISITAS = 2500

  fun ler(raiz: AccessibilityNodeInfo, tela: Rect): List<Item> {
    val sai = ArrayList<Item>(); var visitas = 0
    fun andar(no: AccessibilityNodeInfo, dentroDeBotao: Boolean, fundo: Int) {
      if (sai.size >= MAXIMO || fundo > 60 || ++visitas > VISITAS) return
      var aqui = dentroDeBotao
      if (no.isVisibleToUser) {
        val r = Rect(); no.getBoundsInScreen(r)
        val cabe = r.intersect(tela) && r.width() > 3 && r.height() > 3
        // A página dentro do navegador: o motor separa os botões dela dos botões do próprio navegador.
        if (cabe && no.className?.endsWith("WebView") == true) sai += item(no, "Document", "página", Rect(r))
        val tocavel = ehBarra(no) || no.isClickable || no.isCheckable || no.isEditable || no.isLongClickable && !no.isScrollable
        if (cabe && tocavel) {
          val nome = nomeDe(no)
          // Um fundo tocável do tamanho da tela não é botão.
          val fundoDaTela = r.width() >= tela.width() * 0.95 && r.height() >= tela.height() * 0.7
          if (ehBarra(no)) { sai += item(no, "Slider", nome.ifEmpty { "barra de ajuste" }, r); aqui = true } else
          // Ícone sem nome entra do mesmo jeito: o motor diz ao cérebro o que há escrito perto dele. Grande e mudo é moldura, não botão.
          if (!no.isEditable && (nome.isEmpty() || fundoDaTela)) { if (!fundoDaTela && (no.childCount == 0 || r.width() < tela.width() * 0.35 && r.height() < tela.height() * 0.2)) { sai += item(no, "Button", "botão sem nome", r); aqui = true } }
          else { sai += item(no, tipoDe(no), nome, r); if (!no.isEditable) aqui = true }
        } else if (cabe && !dentroDeBotao) {
          val t = (no.text ?: no.contentDescription)?.toString()?.trim().orEmpty()
          if (t.isNotEmpty()) sai += item(no, "Text", t.replace(Regex("\\s+"), " ").take(200), r)
        }
      }
      for (i in 0 until no.childCount) no.getChild(i)?.let { andar(it, aqui, fundo + 1) }
    }
    andar(raiz, false, 0)
    return sai
  }

  private fun item(no: AccessibilityNodeInfo, tipo: String, nome: String, r: Rect): Item {
    val estado = listOfNotNull(
      if (no.isCheckable) (if (no.isChecked) "marcado" else "desmarcado") else null,
      if (no.isSelected) "selecionado" else null, if (!no.isEnabled) "desativado" else null,
    ).joinToString(", ")
    val senha = no.isPassword
    val valor = if (tipo == "Slider") valorDaBarra(no) else if (no.isEditable && !senha && !no.isShowingHintText) no.text?.toString().orEmpty().take(300) else ""
    return Item(no, tipo, nome.ifEmpty { if (no.isEditable) "campo de texto" else "" }, valor, estado, no.isFocused, senha, r)
  }

  /** Barra que se arrasta (volume, brilho). A de progresso só mostra: fica de fora. */
  fun ehBarra(no: AccessibilityNodeInfo) = no.rangeInfo != null && no.isEnabled && no.actionList.any { it.id == AccessibilityNodeInfo.AccessibilityAction.ACTION_SET_PROGRESS.id }
  fun valorDaBarra(no: AccessibilityNodeInfo): String {
    fun n(v: Float) = if (v == v.toInt().toFloat()) v.toInt().toString() else String.format(java.util.Locale.US, "%.2f", v)
    return no.rangeInfo?.let { "${n(it.current)} de ${n(it.min)} a ${n(it.max)}" }.orEmpty()
  }

  private fun tipoDe(no: AccessibilityNodeInfo): String {
    val c = no.className?.toString().orEmpty()
    return when {
      no.isEditable -> "Edit"
      no.isCheckable -> "CheckBox"
      c.endsWith("Spinner") -> "ComboBox"
      no.parent?.collectionInfo != null || no.collectionItemInfo != null -> "ListItem"
      else -> "Button"
    }
  }

  /** O nome do controle: a descrição, o texto, a dica do campo ou os textos de dentro. */
  fun nomeDe(no: AccessibilityNodeInfo): String {
    val direto = if (no.isEditable) no.hintText ?: no.contentDescription ?: (if (no.isShowingHintText) no.text else null) else no.contentDescription ?: no.text
    val t = direto?.toString()?.trim().orEmpty()
    if (t.isNotEmpty()) return t.replace(Regex("\\s+"), " ").take(120)
    if (no.isEditable) return pelaId(no)
    val dentro = ArrayList<String>()
    fun juntar(n: AccessibilityNodeInfo, fundo: Int) {
      if (dentro.size >= 5 || fundo > 8) return
      for (i in 0 until n.childCount) {
        val f = n.getChild(i) ?: continue
        (f.text ?: f.contentDescription)?.toString()?.trim()?.takeIf { it.isNotEmpty() }?.let { dentro += it.replace(Regex("\\s+"), " ").take(80) }
        juntar(f, fundo + 1)
      }
    }
    juntar(no, 0)
    return dentro.distinct().joinToString(" | ").take(160).ifEmpty { pelaId(no) }
  }
  private fun pelaId(no: AccessibilityNodeInfo) = no.viewIdResourceName?.substringAfterLast('/')?.replace('_', ' ')?.takeIf { it.length > 3 }.orEmpty().take(60)

  fun json(itens: List<Item>) = JSONArray().apply { itens.forEachIndexed { i, e -> put(e.json(i + 1)) } }
}

/** O que ele não vê nem toca: banco, carteira, guardador de senha e o que o dono bloqueou nos Ajustes. */
internal object Bloqueio {
  private val PACOTE = Regex("bank|banco|\\.bb\\.|itau|bradesco|santander|caixa|sicredi|sicoob|com\\.nu\\.|intermedium|picpay|mercadopago|pagbank|pagseguro|uol\\.ps|btgpactual|xp\\.carteira|neon|binance|paypal|wallet|carteira|walletnfc|spay|authenticator|authy|bitwarden|agilebits|lastpass|dashlane|keepass|proton\\.android\\.pass|\\.gov\\.", RegexOption.IGNORE_CASE)
  fun norm(t: String) = Normalizer.normalize(t, Normalizer.Form.NFD).replace(Regex("[\\u0300-\\u036f]"), "").lowercase()
  fun vale(pacote: String, visto: String, dele: List<String>): Boolean {
    if (PACOTE.containsMatchIn(pacote)) return true
    val t = " " + norm(visto).replace(Regex("[^\\p{L}\\p{N}]+"), " ") + " "
    return dele.any { b -> norm(b).replace(Regex("[^\\p{L}\\p{N}]+"), " ").trim().let { it.length >= 3 && t.contains(" $it ") } }
  }
}

/** Os apps instalados que dá para abrir, e o que casa com o nome dito. */
internal object Apps {
  private val APELIDOS = mapOf("zap" to "whatsapp", "zapzap" to "whatsapp", "whats" to "whatsapp", "insta" to "instagram", "face" to "facebook", "navegador" to "chrome", "ajustes" to "configuracoes", "config" to "configuracoes", "email" to "gmail", "loja" to "play store", "yt" to "youtube")
  fun nome(c: Context, pacote: String): String = runCatching { c.packageManager.run { getApplicationLabel(getApplicationInfo(pacote, 0)).toString() } }.getOrDefault(pacote)

  /** Os nomes de tudo o que dá para abrir, para escolher quando o nome dito não existe. */
  fun nomes(c: Context): List<String> = c.packageManager.queryIntentActivities(android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_LAUNCHER), 0)
    .map { it.loadLabel(c.packageManager).toString() }.distinct().sorted().take(120)

  private fun junto(t: String) = Bloqueio.norm(t).replace(Regex("[^a-z0-9]"), "")
  /** Quantas letras separam dois nomes ("gepoker" e "ggpoker": 1). Pura. */
  private fun distancia(a: String, b: String): Int {
    var antes = IntArray(b.length + 1) { it }
    for (i in 1..a.length) {
      val agora = IntArray(b.length + 1); agora[0] = i
      for (j in 1..b.length) agora[j] = minOf(antes[j] + 1, agora[j - 1] + 1, antes[j - 1] + if (a[i - 1] == b[j - 1]) 0 else 1)
      antes = agora
    }
    return antes[b.length]
  }

  /** Abre pelo nome do ícone ou pelo código da loja. Devolve o nome do app, ou null se não está instalado. */
  fun abrir(c: Context, dito: String, pacotes: List<String> = emptyList()): Pair<String, String>? {
    val (pacote, rotulo) = achar(c, dito, pacotes) ?: return null
    val i = c.packageManager.getLaunchIntentForPackage(pacote) ?: return null
    c.startActivity(i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED))
    return pacote to rotulo
  }

  /** O nome do ícone que é igual ao dito, ou null: "abre a conversa da Ana no WhatsApp" não é abrir o WhatsApp. */
  fun exato(c: Context, dito: String): String? {
    val j = junto(APELIDOS[dito] ?: dito)
    return nomes(c).firstOrNull { junto(it) == j }
  }

  fun achar(c: Context, dito: String, pacotes: List<String> = emptyList()): Pair<String, String>? {
    val limpo = Bloqueio.norm(dito).trim().removePrefix("app ").removePrefix("o ").removePrefix("a ").trim().let { APELIDOS[it] ?: it }
    if (limpo.length < 2) return null
    val todos = c.packageManager.queryIntentActivities(android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_LAUNCHER), 0)
      .map { it.activityInfo.packageName to it.loadLabel(c.packageManager).toString() }.distinct()
    val com = todos.map { Triple(it.first, it.second, Bloqueio.norm(it.second).trim()) }
    // "gg poker" é o GGPoker: sem espaço e sem acento, é o mesmo nome.
    val j = junto(limpo)
    val parecidos = if (j.length < 6) emptyList() else com.filter { distancia(junto(it.second), j) <= (if (j.length >= 9) 2 else 1) }
    return (com.firstOrNull { it.third == limpo }
      ?: com.firstOrNull { j.length >= 2 && junto(it.second) == j }
      ?: com.firstOrNull { it.first in pacotes }
      ?: com.filter { it.third.startsWith("$limpo ") || " ${it.third} ".contains(" $limpo ") }.minByOrNull { it.third.length }
      ?: com.filter { limpo.length >= 4 && it.third.startsWith(limpo) }.minByOrNull { it.third.length }
      ?: com.filter { it.third.length >= 4 && " $limpo ".contains(" ${it.third} ") }.maxByOrNull { it.third.length }
      // Uma letra trocada na fala ou na escrita; dois parecidos, nenhum.
      ?: parecidos.singleOrNull()
      ?: if (limpo == "configuracoes") com.firstOrNull { it.first == "com.android.settings" } else null)?.let { it.first to it.second }
  }
}
