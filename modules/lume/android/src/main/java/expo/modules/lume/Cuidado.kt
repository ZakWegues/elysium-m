package expo.modules.lume

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.pm.PermissionInfo
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Bateria, calor e permissões do celular (01/01), pelo Shizuku. Sozinho ele só faz o que dá para desfazer e conta
 * o que fez; congelar, remover e tirar permissão é sempre um toque do dono no painel. Os comandos são montados
 * aqui, com nome de app conferido: nenhum texto de fora vira comando.
 */
internal object Cuidado {
  private fun p(c: Context) = c.getSharedPreferences("elysium_cuidado", Context.MODE_PRIVATE)
  private val PODERES = listOf("fundo", "permissoes", "congelar", "atualizar", "avisar")
  fun pode(c: Context, qual: String) = p(c).getBoolean("pode_$qual", true)
  fun poder(c: Context, qual: String, sim: Boolean) { if (qual in PODERES) p(c).edit().putBoolean("pode_$qual", sim).apply() }

  // ── o que nunca é segurado ───────────────────────────────────────────────
  private val NUNCA = Regex("^(com\\.whatsapp.*|org\\.telegram.*|org\\.thunderdog\\.challegram|com\\.discord.*|com\\.instagram\\..*|com\\.google\\.android\\.apps\\.(classroom|messaging)|com\\.microsoft\\.teams.*|com\\.android\\.mms|.*\\.deskclock|.*\\.dialer|.*\\.incallui)$")
  private val ESSENCIAL = Regex("^(android|com\\.android\\.(systemui|settings|phone|shell|providers\\..*)|com\\.google\\.android\\.(gms|gsf|webview)|com\\.miui\\.(home|securitycenter|securitycore)|com\\.xiaomi\\.(xmsf|finddevice)|moe\\.shizuku\\..*)$")
  private val NOME = Regex("[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+")

  private fun app(c: Context, pacote: String): ApplicationInfo? = if (!NOME.matches(pacote)) null else runCatching { c.packageManager.getApplicationInfo(pacote, PackageManager.MATCH_DISABLED_COMPONENTS) }.getOrNull()
  private fun essencial(c: Context, pacote: String): Boolean {
    val casa = c.packageManager.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
    val teclado = Settings.Secure.getString(c.contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD)?.substringBefore('/')
    return pacote == c.packageName || pacote == casa || pacote == teclado || ESSENCIAL.matches(pacote)
  }
  /** O app da frente: pela acessibilidade ou, sem ela, pelo Shizuku. "" = não dá para saber. */
  private fun daFrente(c: Context): String =
    runCatching { LumeAcesso.atual?.rootInActiveWindow?.packageName?.toString() }.getOrNull()?.takeIf { it != c.packageName }
      ?: Regex("u0 ([\\w.]+)/").find(Shizu.ler(c, listOf("dumpsys", "activity", "activities")))?.groupValues?.get(1).orEmpty()
  private fun ehJogo(c: Context, pacote: String): Boolean = app(c, pacote)?.let { it.category == ApplicationInfo.CATEGORY_GAME || @Suppress("DEPRECATION") (it.flags and ApplicationInfo.FLAG_IS_GAME) != 0 } == true

  // ── como está ────────────────────────────────────────────────────────────
  data class Saude(val nivel: Int, val graus: Float, val carregando: Boolean, val economia: Boolean)
  fun saude(c: Context): Saude {
    val i = c.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    return Saude(
      i?.let { it.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) * 100 / maxOf(1, it.getIntExtra(BatteryManager.EXTRA_SCALE, 100)) } ?: 0,
      (i?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10f, (i?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0,
      c.getSystemService(PowerManager::class.java).isPowerSaveMode,
    )
  }

  class Gasto(val pacote: String, val nome: String, val bateria: Int, val processador: Int)
  /** Quem mais gasta: a parte da bateria desde a última carga e o processador de agora. */
  fun gastos(c: Context): List<Gasto> {
    val uids = lerBateria(Shizu.ler(c, listOf("dumpsys", "batterystats", "--charged"))); val total = uids.values.sum().takeIf { it > 0 } ?: 1.0
    val cpu = lerProcessador(Shizu.ler(c, listOf("dumpsys", "cpuinfo")))
    val porPacote = mutableMapOf<String, Double>()
    for ((uid, mah) in uids) if (uid >= 10000) c.packageManager.getPackagesForUid(uid)?.firstOrNull()?.let { porPacote[it] = (porPacote[it] ?: 0.0) + mah }
    return (porPacote.keys + cpu.keys).mapNotNull { q -> app(c, q)?.let { Gasto(q, Apps.nome(c, q), Math.round((porPacote[q] ?: 0.0) * 100 / total).toInt(), Math.round(cpu[q] ?: 0f)) } }
      .filter { it.bateria >= 2 || it.processador >= 5 }.sortedByDescending { it.bateria + it.processador }.take(12)
  }
  /** "  UID u0a245: 123.4 ( ... )" → uid e mAh. Pura. */
  fun lerBateria(t: String): Map<Int, Double> = Regex("(?im)^\\s*uid (?:u0a(\\d+)|(\\d+)):\\s*([\\d.]+)").findAll(t).mapNotNull { m ->
    val uid = m.groupValues[1].toIntOrNull()?.plus(10000) ?: m.groupValues[2].toIntOrNull() ?: return@mapNotNull null
    m.groupValues[3].trimEnd('.').toDoubleOrNull()?.let { uid to it }
  }.toMap()
  /** "  12% 1234/com.app:servico: 8% user..." → o app e a soma dos processos dele. Pura. */
  fun lerProcessador(t: String): Map<String, Float> = Regex("(?m)^\\s*\\+?([\\d.]+)% \\d+/([\\w.]+)").findAll(t)
    .groupBy({ it.groupValues[2] }, { it.groupValues[1].toFloatOrNull() ?: 0f }).mapValues { it.value.sum() }

  // ── arrumar: só o que dá para desfazer ───────────────────────────────────
  private val FRASE = Regex("\\b(bateria|carga)\\b.*\\b(acab\\w*|gast\\w*|dura\\w*|descarreg\\w*|dren\\w*|rapido|ruim|econom\\w*|indo embora)\\b|\\b(acab\\w*|gast\\w*|comendo|sugando|econom\\w*|poup\\w*) .{0,24}\\b(bateria|carga)\\b|\\b(celular|telefone|aparelho|tele)\\b.*\\b(esquent\\w*|quente|ferv\\w*|pegando fogo|superaquec\\w*|travand\\w*|lento|lerdo)\\b|\\b(esquent\\w*|esfri\\w*) .{0,16}\\b(celular|telefone|aparelho)\\b")
  private val FORA = Regex("\\b(pc|computador|notebook|relogio|fone|controle|mouse|teclado)\\b|\\b(lembr\\w*|me avis\\w*|pesquis\\w*|escrev\\w*|manda|mensagem)\\b")
  /** "Minha bateria tá acabando rápido", "meu celular tá esquentando". Pura. */
  fun ehPedido(texto: String): Boolean { val t = Bloqueio.norm(texto); return t.length < 140 && FRASE.containsMatchIn(t) && !FORA.containsMatchIn(t) }
  fun ehDesfazer(texto: String): Boolean = Regex("\\b(desfaz\\w*|volta\\w*)\\b.*\\b(bateria|celular|economia)\\b").containsMatchIn(Bloqueio.norm(texto))

  @Synchronized fun arrumar(c: Context): String {
    val s = saude(c); val graus = "%.0f".format(s.graus)
    val como = "A bateria está em ${s.nivel}% e o celular em $graus °C." + if (s.graus >= 42) " Está quente." else ""
    if (Shizu.estado(c) != "pronto") return "$como Para eu arrumar sozinho, ligue o Shizuku em Ajustes, Shizuku."
    val fiz = mutableListOf<String>(); val voltas = JSONArray()
    val quem = gastos(c); val frente = daFrente(c)
    if (pode(c, "fundo")) {
      val segurar = quem.filter { (it.bateria >= 5 || it.processador >= 15) && it.pacote != frente && !ehJogo(c, it.pacote) && podeSegurar(c, it.pacote) && !segurados(c).contains(it.pacote) }.take(4)
      val foram = segurar.filter { q -> segurar(c, q.pacote, true)?.also { v -> voltas.put(v) } != null }
      if (foram.isNotEmpty()) fiz.add("segurei ${juntar(foram.map { it.nome })} quando não ${if (foram.size == 1) "está" else "estão"} na tela")
    }
    if (!s.economia && !s.carregando && Shizu.virar(c, "economia_1")) { Thread.sleep(500); if (saude(c).economia) { fiz.add("liguei a economia de bateria"); voltas.put("economia") } }
    brilho(c)?.let { (antes, volta) -> if (antes > 0.55f && Shizu.virar(c, "brilho_40")) { fiz.add("baixei o brilho para 40%"); voltas.put(volta) } }
    val gasta = quem.filter { it.bateria >= 3 }.take(3).joinToString(", ") { "${it.nome} (${it.bateria}%)" }
    val texto = listOf(
      como, if (gasta.isNotEmpty()) "Quem mais gastou desde a última carga: $gasta." else "",
      if (fiz.isNotEmpty()) "${juntar(fiz).replaceFirstChar { it.uppercase() }}." else "Não achei nada fora do normal para segurar agora.",
      if (s.graus >= 42 && s.carregando) "Tire do carregador e da capa até esfriar." else if (s.graus >= 42) "Deixe uns minutos sem uso, fora do sol." else "",
    ).filter { it.isNotEmpty() }.joinToString(" ")
    if (fiz.isNotEmpty()) guardar(c, texto, voltas)
    return texto
  }
  private fun juntar(l: List<String>) = if (l.size < 2) l.joinToString("") else l.dropLast(1).joinToString(", ") + " e " + l.last()
  /** Sem acabar com mensagem, escola, alarme, nem com o que faz o celular funcionar. */
  private fun podeSegurar(c: Context, pacote: String): Boolean {
    val a = app(c, pacote) ?: return false
    return a.uid >= 10000 && !NUNCA.matches(pacote) && !essencial(c, pacote) && (a.flags and ApplicationInfo.FLAG_SYSTEM == 0 || c.packageManager.getLaunchIntentForPackage(pacote) != null)
  }
  /** O brilho de agora (0 a 1) e como voltar; null se este Android não diz. */
  private fun brilho(c: Context): Pair<Float, String>? {
    val agora = Shizu.ler(c, listOf("cmd", "display", "get-brightness", "0")).trim().toFloatOrNull()?.takeIf { it in 0f..1f } ?: return null
    return agora to "brilho:$agora:${Settings.System.getInt(c.contentResolver, Settings.System.SCREEN_BRIGHTNESS_MODE, 0)}"
  }

  private val BALDES = mapOf(5 to "active", 10 to "active", 20 to "working_set", 30 to "frequent", 40 to "rare", 45 to "restricted")
  fun segurados(c: Context): Set<String> = p(c).getStringSet("segurados", emptySet()).orEmpty()
  /** Segura ou solta um app quando ele não está na tela. Devolve como desfazer, ou null se não deu. */
  private fun segurar(c: Context, pacote: String, sim: Boolean): String? {
    if (app(c, pacote) == null || sim && !podeSegurar(c, pacote)) return null
    val balde = BALDES[Shizu.ler(c, listOf("am", "get-standby-bucket", pacote)).trim().toIntOrNull()] ?: "active"
    if (!Shizu.mandar(c, listOf("cmd", "appops", "set", pacote, "RUN_ANY_IN_BACKGROUND", if (sim) "ignore" else "allow"))) return null
    Shizu.mandar(c, listOf("am", "set-standby-bucket", pacote, if (sim) "restricted" else "active"))
    if (sim) Shizu.mandar(c, listOf("am", "kill", pacote))
    p(c).edit().putStringSet("segurados", if (sim) segurados(c) + pacote else segurados(c) - pacote).apply()
    return if (sim) "fundo:$pacote:$balde" else "segurar:$pacote"
  }

  // ── o histórico, com a volta ─────────────────────────────────────────────
  fun historico(c: Context): JSONArray = runCatching { JSONArray(p(c).getString("historico", "[]")) }.getOrDefault(JSONArray())
  private fun guardar(c: Context, texto: String, voltas: JSONArray) {
    val velho = historico(c); val novo = JSONArray().put(JSONObject().put("id", "c${System.currentTimeMillis().toString(36)}").put("em", System.currentTimeMillis()).put("texto", texto).put("voltas", voltas))
    for (i in 0 until minOf(velho.length(), 59)) novo.put(velho.get(i))
    p(c).edit().putString("historico", novo.toString()).apply()
  }
  fun limparHistorico(c: Context) = p(c).edit().remove("historico").apply()
  /** Volta um item do histórico (ou o último que ainda dá). Devolve o que dizer. */
  @Synchronized fun desfazer(c: Context, id: String): String {
    val l = historico(c); val i = (0 until l.length()).firstOrNull { l.getJSONObject(it).let { h -> (id.isEmpty() || h.optString("id") == id) && !h.optBoolean("desfeito") && (h.optJSONArray("voltas")?.length() ?: 0) > 0 } } ?: return "Não há nada para desfazer."
    if (Shizu.estado(c) != "pronto") return "Para desfazer, o Shizuku precisa estar ligado."
    val h = l.getJSONObject(i); val v = h.getJSONArray("voltas")
    val falhou = (0 until v.length()).count { !voltar(c, v.getString(it)) }
    if (falhou == v.length()) return "Não consegui desfazer agora. Tente de novo."
    h.put("desfeito", true); p(c).edit().putString("historico", l.toString()).apply()
    return if (falhou == 0) "Pronto, voltou como estava." else "Voltou quase tudo. $falhou ${if (falhou == 1) "item não quis" else "itens não quiseram"} voltar."
  }
  private fun voltar(c: Context, v: String): Boolean {
    val q = v.split(":"); val pacote = q.getOrElse(1) { "" }
    return when (q[0]) {
      "economia" -> Shizu.virar(c, "economia_0")
      "brilho" -> { val n = q[1].toFloatOrNull()?.coerceIn(0f, 1f) ?: return false
        Shizu.mandar(c, listOf("cmd", "display", "set-brightness", n.toString())).also { if (q.getOrNull(2) == "1") Shizu.mandar(c, listOf("settings", "put", "system", "screen_brightness_mode", "1")) } }
      "fundo" -> segurar(c, pacote, false) != null && (q.getOrNull(2)?.takeIf { it in BALDES.values && it != "active" }?.let { Shizu.mandar(c, listOf("am", "set-standby-bucket", pacote, it)) } ?: true)
      "segurar" -> segurar(c, pacote, true) != null
      "congelar" -> congelar(c, pacote, false)
      "descongelar" -> congelar(c, pacote, true)
      "dar" -> permissao(c, pacote, q.getOrElse(2) { "" }, true)
      "tirar" -> permissao(c, pacote, q.getOrElse(2) { "" }, false)
      "trazer" -> NOME.matches(pacote) && Shizu.mandar(c, listOf("cmd", "package", "install-existing", pacote))
      else -> false
    }
  }

  // ── os apps, um por um: só por toque do dono ─────────────────────────────
  private val GRUPOS = listOf(
    "Câmera" to Regex("\\.CAMERA$"), "Microfone" to Regex("RECORD_AUDIO"), "Localização" to Regex("_LOCATION$"), "Contatos" to Regex("_CONTACTS$|GET_ACCOUNTS"),
    "Mensagens SMS" to Regex("_SMS$|_MMS$|_WAP_PUSH$"), "Ligações" to Regex("CALL_LOG|PROCESS_OUTGOING"), "Telefone" to Regex("CALL_PHONE|READ_PHONE|ANSWER_PHONE|ACCEPT_HANDOVER|USE_SIP|ADD_VOICEMAIL"),
    "Agenda" to Regex("_CALENDAR$"), "Fotos e arquivos" to Regex("READ_MEDIA|EXTERNAL_STORAGE|ACCESS_MEDIA_LOCATION"), "Notificações" to Regex("POST_NOTIFICATIONS"),
    "Corpo e movimento" to Regex("BODY_SENSORS|ACTIVITY_RECOGNITION|permission\\.health"), "Aparelhos por perto" to Regex("BLUETOOTH_|NEARBY_|UWB_RANGING"),
  )
  /** As permissões que mexem com a privacidade, por assunto, e se estão ligadas. */
  private fun permissoes(c: Context, pacote: String): Map<String, Pair<List<String>, Boolean>> {
    val i = runCatching { c.packageManager.getPackageInfo(pacote, PackageManager.GET_PERMISSIONS) }.getOrNull() ?: return emptyMap()
    val tem = i.requestedPermissions.orEmpty().mapIndexedNotNull { n, q -> if (perigosa(c, q)) q to ((i.requestedPermissionsFlags?.getOrNull(n) ?: 0) and android.content.pm.PackageInfo.REQUESTED_PERMISSION_GRANTED != 0) else null }
    return GRUPOS.mapNotNull { (nome, r) -> tem.filter { r.containsMatchIn(it.first) }.takeIf { it.isNotEmpty() }?.let { l -> nome to (l.map { it.first } to l.any { it.second }) } }.toMap()
  }
  private val sabidas = mutableMapOf<String, Boolean>()
  @Suppress("DEPRECATION")
  private fun perigosa(c: Context, q: String) = synchronized(sabidas) { sabidas.getOrPut(q) { runCatching { c.packageManager.getPermissionInfo(q, 0).protectionLevel and PermissionInfo.PROTECTION_MASK_BASE == PermissionInfo.PROTECTION_DANGEROUS }.getOrDefault(false) } }

  private fun permissao(c: Context, pacote: String, grupo: String, sim: Boolean): Boolean {
    if (app(c, pacote) == null || essencial(c, pacote)) return false
    val quais = permissoes(c, pacote)[grupo]?.first ?: return false
    quais.forEach { Shizu.mandar(c, listOf("pm", if (sim) "grant" else "revoke", pacote, it)) }
    return permissoes(c, pacote)[grupo]?.second == sim
  }
  fun congelados(c: Context): Set<String> = p(c).getStringSet("congelados", emptySet()).orEmpty()
  private fun congelar(c: Context, pacote: String, sim: Boolean): Boolean {
    // Congelado, o Android pode esconder o app de nós: para voltar vale o que está anotado.
    if (if (sim) app(c, pacote) == null || essencial(c, pacote) else !NOME.matches(pacote)) return false
    val nome = Apps.nome(c, pacote)
    val certo = Shizu.mandar(c, if (sim) listOf("pm", "disable-user", "--user", "0", pacote) else listOf("pm", "enable", pacote))
    if (certo) p(c).edit().putStringSet("congelados", if (sim) congelados(c) + pacote else congelados(c) - pacote).apply { if (sim) putString("nome_$pacote", nome) }.apply()
    return certo
  }

  private fun nomeDe(c: Context, pacote: String): String = if (app(c, pacote) != null) Apps.nome(c, pacote) else p(c).getString("nome_$pacote", null) ?: pacote
  fun apps(c: Context): JSONArray {
    val abre = c.packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0).map { it.activityInfo.packageName }
    val seguros = segurados(c); val gelo = congelados(c); val l = JSONArray()
    (abre + gelo).distinct().filter { it != c.packageName }.filter { app(c, it) != null || it in gelo }.map { it to nomeDe(c, it) }.sortedBy { Bloqueio.norm(it.second) }.forEach { (q, nome) ->
      val perm = JSONObject(); permissoes(c, q).forEach { (g, v) -> perm.put(g, v.second) }
      l.put(JSONObject().put("pacote", q).put("nome", nome).put("fixo", essencial(c, q)).put("nunca", NUNCA.matches(q)).put("segurado", q in seguros).put("congelado", q in gelo).put("permissoes", perm))
    }
    return l
  }
  /** Um toque no painel. Devolve "" se deu certo, ou o motivo. */
  @Synchronized fun mudar(c: Context, pacote: String, oque: String, sim: Boolean): String {
    if (Shizu.estado(c) != "pronto") return "O Shizuku precisa estar ligado."
    val nome = nomeDe(c, pacote); val a = app(c, pacote); if (a == null && pacote !in congelados(c)) return "Não achei esse app."
    val feito: Pair<String, String?>? = when {
      oque == "fundo" && pode(c, "fundo") -> if (sim && NUNCA.matches(pacote)) return "$nome nunca é segurado, para você não perder mensagem nem aula." else segurar(c, pacote, sim)?.let { (if (sim) "Segurei $nome quando não está na tela." else "Soltei $nome.") to it }
      oque == "congelar" && pode(c, "congelar") -> if (congelar(c, pacote, sim)) (if (sim) "Congelei $nome." else "Descongelei $nome.") to (if (sim) "congelar:$pacote" else "descongelar:$pacote") else null
      oque == "remover" && pode(c, "congelar") -> if (NOME.matches(pacote) && !essencial(c, pacote) && Shizu.mandar(c, listOf("pm", "uninstall", "--user", "0", pacote))) "Removi $nome." to (if (a != null && a.flags and ApplicationInfo.FLAG_SYSTEM != 0) "trazer:$pacote" else null) else null
      oque.startsWith("perm:") && pode(c, "permissoes") -> { val g = oque.removePrefix("perm:"); if (permissao(c, pacote, g, sim)) (if (sim) "Dei $g para $nome." else "Tirei $g de $nome.") to (if (sim) "tirar:$pacote:$g" else "dar:$pacote:$g") else null }
      else -> return "Esse poder está desligado no painel."
    }
    feito ?: return "O Android não deixou mudar isso em $nome." + if (Build.MANUFACTURER.equals("xiaomi", true)) " No Xiaomi e no POCO, ligue \"Depuração USB (configurações de segurança)\" nas opções do desenvolvedor." else ""
    guardar(c, feito.first, JSONArray().apply { feito.second?.let { put(it) } })
    return ""
  }
  fun icone(c: Context, pacote: String): String = runCatching {
    val lado = 96; val b = android.graphics.Bitmap.createBitmap(lado, lado, android.graphics.Bitmap.Config.ARGB_8888)
    c.packageManager.getApplicationIcon(app(c, pacote)!!).apply { setBounds(0, 0, lado, lado); draw(android.graphics.Canvas(b)) }
    java.io.ByteArrayOutputStream().also { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }.let { android.util.Base64.encodeToString(it.toByteArray(), android.util.Base64.NO_WRAP) }
  }.getOrDefault("")

  /** A versão nova do próprio ELYSIUM, sem a tela do instalador. Só este app, e nunca uma versão mais velha. */
  fun instalar(c: Context, caminho: String): Boolean {
    if (!pode(c, "atualizar") || Shizu.estado(c) != "pronto") return false
    val f = File(caminho.removePrefix("file://")); if (!f.isFile || !f.canonicalPath.startsWith(c.cacheDir.canonicalPath) && !f.canonicalPath.startsWith(c.filesDir.canonicalPath)) return false
    val novo = c.packageManager.getPackageArchiveInfo(f.path, 0) ?: return false; val meu = c.packageManager.getPackageInfo(c.packageName, 0)
    if (novo.packageName != c.packageName || @Suppress("DEPRECATION") (novo.versionCode < meu.versionCode)) return false
    return Shizu.instalar(c, f)
  }

  fun painel(c: Context): String {
    val s = saude(c); val poderes = JSONObject(); PODERES.forEach { poderes.put(it, pode(c, it)) }
    return JSONObject().put("estado", Shizu.estado(c)).put("poderes", poderes).put("historico", historico(c)).put("segurados", segurados(c).size).put("congelados", congelados(c).size)
      .put("vigia", Vigia.ligado).put("saude", JSONObject().put("nivel", s.nivel).put("graus", s.graus.toDouble()).put("carregando", s.carregando).put("economia", s.economia)).toString()
  }

  // ── o aviso, com Resolver e Desfazer ─────────────────────────────────────
  fun avisar(c: Context, titulo: String, texto: String, botao: String, acao: String) {
    val nm = c.getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(NotificationChannel("elysium_cuidado", "Bateria e calor", NotificationManager.IMPORTANCE_DEFAULT))
    val abrir = c.packageManager.getLaunchIntentForPackage(c.packageName)?.let { PendingIntent.getActivity(c, 71, it, PendingIntent.FLAG_IMMUTABLE) }
    @Suppress("DEPRECATION")
    val n = (if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, "elysium_cuidado") else Notification.Builder(c)).setSmallIcon(c.applicationInfo.icon)
      .setContentTitle(titulo).setContentText(texto).setStyle(Notification.BigTextStyle().bigText(texto)).setAutoCancel(true).setContentIntent(abrir)
    if (botao.isNotEmpty()) n.addAction(Notification.Action.Builder(null, botao, PendingIntent.getBroadcast(c, acao.hashCode(), Intent(c, CuidadoRecebe::class.java).setAction(acao), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build())
    runCatching { nm.notify(7120, n.build()) }
  }
  /** Arruma e conta no aviso. Para o pedido que veio do PC ou do botão Resolver. */
  fun arrumarEAvisar(c: Context) {
    val antes = historico(c).optJSONObject(0)?.optString("id")
    val t = runCatching { arrumar(c) }.getOrDefault("Não consegui olhar o celular agora.")
    val mudou = historico(c).optJSONObject(0)?.optString("id") != antes
    avisar(c, "Cuidei do celular", t, if (mudou) "Desfazer" else "", "desfazer")
  }

  /** De olho na temperatura e na queda da bateria, sem permissão nova: o Android avisa a cada mudança. */
  object Vigia {
    @Volatile var ligado = false; private set
    private var quenteDesde = 0L
    private val queda = ArrayDeque<Pair<Long, Int>>()
    private val ouvinte = object : BroadcastReceiver() {
      override fun onReceive(c: Context, i: Intent) {
        if (!pode(c, "avisar")) return
        val agora = SystemClock.elapsedRealtime(); val s = saude(c)
        quenteDesde = if (s.graus < 43f) 0 else if (quenteDesde == 0L) agora else quenteDesde
        if (s.carregando) queda.clear() else { if (queda.lastOrNull()?.second != s.nivel) queda.addLast(agora to s.nivel); while (queda.isNotEmpty() && agora - queda.first().first > 30 * 60_000) queda.removeFirst() }
        val motivo = motivo(s.graus, if (quenteDesde == 0L) 0 else agora - quenteDesde, queda.firstOrNull()?.let { it.second - s.nivel } ?: 0) ?: return
        val ultimo = p(c).getLong("avisou", 0); if (System.currentTimeMillis() - ultimo in 0..3 * 3_600_000) return
        // Saber qual app está na frente pode demorar: fora da linha principal.
        Thread {
          val frente = daFrente(c); if (frente.isEmpty() || ehJogo(c, frente)) return@Thread
          p(c).edit().putLong("avisou", System.currentTimeMillis()).apply()
          avisar(c, motivo.first, motivo.second, "Resolver", "resolver")
        }.start()
      }
    }
    /** Quente há 3 minutos, ou 12% a menos em meia hora. Pura. */
    fun motivo(graus: Float, quenteHa: Long, caiu: Int): Pair<String, String>? = when {
      graus >= 43f && quenteHa >= 3 * 60_000 -> "Seu celular está quente" to "Está em ${"%.0f".format(graus)} °C. Quer que eu veja o que está puxando e segure?"
      caiu >= 12 -> "A bateria está caindo rápido" to "Foram $caiu% em meia hora. Quer que eu veja quem está gastando?"
      else -> null
    }
    fun comecar(c: Context) {
      if (ligado) return
      ligado = true; val casa = c.applicationContext
      Handler(Looper.getMainLooper()).post { runCatching { casa.registerReceiver(ouvinte, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) }.onFailure { ligado = false } }
    }
  }
}

/** Os botões do aviso. Só o próprio app chama. */
class CuidadoRecebe : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    val acao = i.action ?: return; val espera = goAsync(); val casa = c.applicationContext
    Thread {
      try { if (acao == "resolver") Cuidado.arrumarEAvisar(casa) else if (acao == "desfazer") Cuidado.avisar(casa, "Desfazer", Cuidado.desfazer(casa, ""), "", "") } finally { espera.finish() }
    }.start()
  }
}
