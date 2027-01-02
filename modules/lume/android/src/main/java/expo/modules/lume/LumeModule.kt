package expo.modules.lume

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject

/**
 * O Lume por cima dos outros apps (24/12, no lugar da Ely flutuante). O JS liga, desliga e manda a
 * configuração (endereços do PC, o token do aparelho e as cores do design); quem desenha e conversa
 * com o PC é o `LumeServico`, mesmo com o app fechado.
 */
class LumeModule : Module() {
  companion object {
    @Volatile private var vivo: LumeModule? = null
    @Volatile var pendente = ""
    /** Avisa o app. false = ele não está de pé. */
    fun avisar(tipo: String, texto: String = ""): Boolean {
      val m = vivo ?: return false
      return runCatching { m.sendEvent("pedido", mapOf("tipo" to tipo, "texto" to texto)) }.isSuccess
    }
  }

  /** Comando do Shizuku espera resposta: em fio próprio, para não segurar o app. */
  private fun fora(r: Promise, senao: Any, f: () -> Any) { Thread { r.resolve(runCatching(f).getOrDefault(senao)) }.start() }

  private val contexto: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("Lume")
    // O que ele tocou na bolota e quem faz é o app: "aovivo", "parar", "texto" e "tela".
    Events("pedido")
    OnCreate { vivo = this@LumeModule; runCatching { Shizu.ouvir { avisar("shizuku") } } }
    OnDestroy { if (vivo === this@LumeModule) vivo = null }
    /** O pedido que abriu o app (a bolota, com o app fechado). Lido uma vez só. */
    Function("tomarPedido") { val p = pendente; pendente = ""; p }
    /** A conversa ao vivo, para a bolota mostrar: o estado, quem falou e o quê. */
    Function("aoVivo") { estado: String, quem: String, texto: String -> LumeServico.atual?.aoVivoMudou(estado, quem, texto); Unit }
    /** "Abre o GitHub no meu celular": pelo nome do ícone ou pelo código da loja. "" = não está instalado. */
    AsyncFunction("abrirApp") { nome: String, pacotes: List<String> -> Apps.abrir(contexto, nome, pacotes)?.second ?: "" }

    Function("temPermissao") { Settings.canDrawOverlays(contexto) }

    /** A tela "Exibir sobre outros apps" deste app. */
    Function("pedirPermissao") {
      runCatching {
        contexto.startActivity(
          Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${contexto.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
      }.isSuccess
    }

    Function("configurar") { enderecos: List<String>, token: String, cores: Map<String, String> ->
      Config.salvar(contexto, enderecos, token, cores)
      LumeServico.atual?.aplicarConfig()
    }

    Function("ligar") {
      Config.ligada(contexto, true)
      if (!Settings.canDrawOverlays(contexto)) return@Function false
      val i = Intent(contexto, LumeServico::class.java)
      runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) contexto.startForegroundService(i) else contexto.startService(i)
      }.isSuccess
    }

    Function("desligar") {
      Config.ligada(contexto, false)
      contexto.stopService(Intent(contexto, LumeServico::class.java))
      true
    }

    // ── nos apps do celular (acessibilidade) ──
    Function("temAcesso") { LumeAcesso.atual != null }
    Function("pedirAcesso") {
      runCatching { contexto.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
    }
    /** Android 13+: app instalado por fora só pode ser ligado depois de "Permitir configurações restritas", no menu desta tela. */
    Function("abrirInfoDoApp") {
      runCatching { contexto.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${contexto.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
    }
    Function("shizuku") { Shizu.estado(contexto) }
    Function("pedirShizuku") { Shizu.pedir() }
    /** Testa cada função do Shizuku sem mudar nada. */
    AsyncFunction("testarShizuku") { resposta: Promise -> fora(resposta, "[]") { Shizu.testar(contexto).toString() } }
    /** O Shizuku só fala com quem abriu depois dele: fecha por completo e abre de novo. */
    Function("reabrir") {
      val casa = contexto.applicationContext
      casa.packageManager.getLaunchIntentForPackage(casa.packageName)?.component?.let { casa.startActivity(Intent.makeRestartActivityTask(it)); Runtime.getRuntime().exit(0) }
    }
    /** "Liga o Wi-Fi do celular": reconhece na hora; quem faz é `virarChaves`. */
    Function("ehChave") { pedido: String -> Chaves.entender(pedido).isNotEmpty() }
    AsyncFunction("virarChaves") { pedido: String, resposta: Promise -> fora(resposta, "Não consegui mexer no celular agora.") { Aparelho.virar(contexto, pedido) } }
    // 01/01: a tela deste celular na conversa ao vivo. Espera mudar; no máximo uma imagem por segundo.
    // Em fio próprio: a espera não pode segurar as outras chamadas do app.
    AsyncFunction("olhar") { fechar: Boolean, bloqueados: List<String>, resposta: Promise ->
      val a = LumeAcesso.atual
      if (a == null) resposta.resolve("fechou") else Thread { resposta.resolve(runCatching { a.olhar(fechar, bloqueados) }.getOrDefault("fechou")) }.start()
    }
    // ── o painel do Shizuku: bateria, calor e permissões (01/01) ──
    AsyncFunction("painel") { resposta: Promise -> fora(resposta, "") { Cuidado.painel(contexto) } }
    AsyncFunction("gastos") { resposta: Promise -> fora(resposta, "[]") { JSONArray(Cuidado.gastos(contexto).map { JSONObject().put("pacote", it.pacote).put("nome", it.nome).put("bateria", it.bateria).put("processador", it.processador) }).toString() } }
    AsyncFunction("arrumar") { resposta: Promise -> fora(resposta, "Não consegui olhar o celular agora.") { Cuidado.arrumar(contexto) } }
    /** "Minha bateria tá acabando": faz e conta. "" = o pedido é outra coisa. */
    AsyncFunction("cuidar") { pedido: String, resposta: Promise -> fora(resposta, "") { Cuidado.atender(contexto, pedido) } }
    /** Só reconhece, na hora: a conversa da Ely pergunta antes de mandar ao PC. */
    Function("ehCuidado") { pedido: String -> Cuidado.ehSom(pedido) || Cuidado.ehPedido(pedido) || Cuidado.ehDesfazer(pedido) }
    /** A Ely no mudo: a bolota responde só escrito. */
    Function("mutar") { sim: Boolean -> Config.muda(contexto, sim) }
    AsyncFunction("desfazerCuidado") { id: String, resposta: Promise -> fora(resposta, "Não consegui desfazer agora.") { Cuidado.desfazer(contexto, id) } }
    AsyncFunction("appsDoPainel") { resposta: Promise -> fora(resposta, "[]") { Cuidado.apps(contexto).toString() } }
    AsyncFunction("mudarApp") { pacote: String, oque: String, sim: Boolean, resposta: Promise -> fora(resposta, "Não consegui mudar agora.") { Cuidado.mudar(contexto, pacote, oque, sim) } }
    AsyncFunction("iconeDoApp") { pacote: String, resposta: Promise -> fora(resposta, "") { Cuidado.icone(contexto, pacote) } }
    AsyncFunction("instalarSozinho") { caminho: String, resposta: Promise -> fora(resposta, false) { Cuidado.instalar(contexto, caminho) } }
    Function("poder") { qual: String, sim: Boolean -> Cuidado.poder(contexto, qual, sim) }
    Function("limparCuidado") { Cuidado.limparHistorico(contexto) }

    Function("onde") { Config.noCelular(contexto) }
    Function("mudarOnde") { celular: Boolean -> Config.noCelular(contexto, celular) }
    AsyncFunction("noCelular") { pedido: String -> TarefaNoCelular.comecar(contexto, pedido) }

    Function("estado") {
      mapOf("ligada" to Config.ligada(contexto), "ativa" to (LumeServico.atual != null), "permissao" to Settings.canDrawOverlays(contexto))
    }
  }
}

/** O que o JS mandou, guardado para o serviço (que pode subir sem o app aberto). */
internal object Config {
  /** O nome vem da bolha antiga: quem já tinha ligado continua ligado (e o widget de música lê daqui). */
  private const val ARQ = "elysium_bolha"
  private fun p(c: Context) = c.getSharedPreferences(ARQ, Context.MODE_PRIVATE)

  fun salvar(c: Context, enderecos: List<String>, token: String, cores: Map<String, String>) {
    p(c).edit()
      .putString("enderecos", enderecos.filter { it.startsWith("https://") || it.startsWith("http://") }.take(8).joinToString("\n"))
      .putString("token", token)
      .apply { cores.forEach { (k, v) -> putString("cor_$k", v) } }
      .apply()
  }

  fun ligada(c: Context) = p(c).getBoolean("ligada", false)
  fun ligada(c: Context, v: Boolean) { p(c).edit().putBoolean("ligada", v).apply() }
  fun enderecos(c: Context) = (p(c).getString("enderecos", "") ?: "").split("\n").filter { it.isNotBlank() }
  fun token(c: Context) = p(c).getString("token", "") ?: ""
  /** "#AARRGGBB" do design escolhido no app; sem nada guardado, o Galático de noite. */
  fun cor(c: Context, chave: String): Int =
    runCatching { android.graphics.Color.parseColor(p(c).getString("cor_$chave", null)) }.getOrDefault(android.graphics.Color.parseColor(NOITE.getValue(chave)))
  /** Onde o Lume mexe quando o pedido não diz: nos apps do celular ou no PC. */
  fun muda(c: Context) = p(c).getBoolean("muda", false)
  fun muda(c: Context, v: Boolean) { p(c).edit().putBoolean("muda", v).apply() }
  fun noCelular(c: Context) = p(c).getBoolean("no_celular", false)
  fun noCelular(c: Context, v: Boolean) { p(c).edit().putBoolean("no_celular", v).apply() }
  /** "No PC" ou "no celular" dito na frase manda; sem dizer, vale a chave. Sem a permissão, é o PC. Pura. */
  fun ehNoCelular(pedido: String, chave: Boolean, temAcesso: Boolean): Boolean {
    if (!temAcesso) return false
    val t = Bloqueio.norm(pedido)
    if (Regex("\\b(no|do|pelo) (meu )?(pc|computador|notebook)\\b").containsMatchIn(t)) return false
    return chave || Regex("\\b(no|do|pelo|neste|nesse) (meu )?(celular|telefone|aparelho)\\b").containsMatchIn(t)
  }

  private val NOITE = mapOf(
    "ceu0" to "#0A0F2C", "ceu1" to "#19124A", "ceu2" to "#34185C", "selo0" to "#1B1A5C", "selo1" to "#5B34A6", "seta" to "#FFD27A", "texto" to "#F4F0FF",
    "fraco" to "#B7AEDC", "borda" to "#4A3D8A", "campo" to "#17FFFFFF", "destaque" to "#FFCB6B", "sobre" to "#241748", "estrelas" to "#FFFFFF",
  )
}
