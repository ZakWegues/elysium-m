package expo.modules.lume

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * O Lume por cima dos outros apps (24/12, no lugar da Ely flutuante). O JS liga, desliga e manda a
 * configuração (endereços do PC, o token do aparelho e as cores do design); quem desenha e conversa
 * com o PC é o `LumeServico`, mesmo com o app fechado.
 */
class LumeModule : Module() {
  private val contexto: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("Lume")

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
      .putString("enderecos", enderecos.filter { it.startsWith("http://") }.take(8).joinToString("\n"))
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
  /** Onde ele deixou o botão: o lado e a altura (0 a 1), para valer também com a tela girada. */
  fun lugar(c: Context): Pair<Boolean, Float> = p(c).getBoolean("direita", true) to p(c).getFloat("altura", 0.62f)
  fun lugar(c: Context, direita: Boolean, altura: Float) { p(c).edit().putBoolean("direita", direita).putFloat("altura", altura).apply() }

  /** Onde o Lume mexe quando o pedido não diz: nos apps do celular ou no PC. */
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
