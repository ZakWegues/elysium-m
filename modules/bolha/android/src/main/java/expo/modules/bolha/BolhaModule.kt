package expo.modules.bolha

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * A Ely flutuante (01/12). O dono: "um botão flutuante que fica até fora do app; depois de 3 s sem
 * tocar ele entra no canto inferior esquerdo como uma barrinha curva em L, na cor do tema; arrasto
 * e aparece a bolinha girando; toque = falar, dois toques/segurar = escrever; tudo com animação".
 *
 * O JS liga, desliga e manda a configuração (endereços do PC, o token do aparelho e as cores);
 * quem desenha e conversa com o PC é o `BolhaServico`, mesmo com o app fechado.
 */
class BolhaModule : Module() {
  private val contexto: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("Bolha")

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
      BolhaServico.atual?.aplicarConfig()
    }

    Function("ligar") {
      Config.ligada(contexto, true)
      if (!Settings.canDrawOverlays(contexto)) return@Function false
      val i = Intent(contexto, BolhaServico::class.java)
      runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) contexto.startForegroundService(i) else contexto.startService(i)
      }.isSuccess
    }

    Function("desligar") {
      Config.ligada(contexto, false)
      contexto.stopService(Intent(contexto, BolhaServico::class.java))
      true
    }

    Function("estado") {
      mapOf("ligada" to Config.ligada(contexto), "ativa" to (BolhaServico.atual != null), "permissao" to Settings.canDrawOverlays(contexto))
    }
  }
}

/** O que o JS mandou, guardado para o serviço (que pode subir sem o app aberto). */
internal object Config {
  private const val ARQ = "elysium_bolha"
  private fun p(c: Context) = c.getSharedPreferences(ARQ, Context.MODE_PRIVATE)

  fun salvar(c: Context, enderecos: List<String>, token: String, cores: Map<String, String>) {
    p(c).edit()
      .putString("enderecos", enderecos.filter { it.startsWith("http://") }.take(8).joinToString("\n"))
      .putString("token", token)
      .putString("cor", cores["cor"]).putString("cor2", cores["cor2"]).putString("fundo", cores["fundo"])
      .putString("texto", cores["texto"]).putString("fraco", cores["fraco"])
      .apply()
  }

  fun ligada(c: Context) = p(c).getBoolean("ligada", false)
  fun ligada(c: Context, v: Boolean) { p(c).edit().putBoolean("ligada", v).apply() }
  fun enderecos(c: Context) = (p(c).getString("enderecos", "") ?: "").split("\n").filter { it.isNotBlank() }
  fun token(c: Context) = p(c).getString("token", "") ?: ""
  fun cor(c: Context, chave: String, padrao: Int): Int =
    runCatching { android.graphics.Color.parseColor(p(c).getString(chave, null)) }.getOrDefault(padrao)
}
