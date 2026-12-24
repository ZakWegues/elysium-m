package expo.modules.audioaovivo

import android.content.Intent
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Voz ao vivo com o Gemini (10/12): a sessão inteira roda no nativo (microfone 16 kHz → WebSocket do
 * Gemini Live → alto-falante 24 kHz), porque o JS não tem como mandar áudio em tempo real.
 * O JS só liga, desliga, silencia, pausa e recebe o que foi dito (transcrição) e o estado.
 *
 * 13/12: a sessão mora no `AoVivoServico` (primeiro plano, tipo microfone) — continua com o app no
 * fundo e aparece na Hyper Island com Silenciar, Pausar e Desligar. `controle` avisa o JS quando
 * ele mexe por lá.
 */
class AudioAoVivoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AudioAoVivo")
    Events("estado", "fala", "controle", "pedido")

    OnCreate {
      AoVivoServico.ouvinte = { evento, dados -> sendEvent(evento, dados) }
    }

    Function("iniciar") { chave: String, modelo: String, sistema: String, voz: String, modoIlha: String?, ferramentas: String?, nome: String? ->
      val ctx = appContext.reactContext ?: throw IllegalStateException("sem contexto")
      AoVivoServico.ouvinte = { evento, dados -> sendEvent(evento, dados) }
      val i = Intent(ctx, AoVivoServico::class.java).setAction(AoVivoServico.INICIAR)
        .putExtra("chave", chave).putExtra("modelo", modelo).putExtra("sistema", sistema).putExtra("voz", voz)
        .putExtra("modoIlha", modoIlha ?: "auto").putExtra("ferramentas", ferramentas ?: "").putExtra("nome", nome ?: "Ely")
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(i) else ctx.startService(i)
    }

    Function("parar") {
      val s = AoVivoServico.sessao
      AoVivoServico.sessao = null
      s?.parar()
      appContext.reactContext?.let { it.stopService(Intent(it, AoVivoServico::class.java)) }
      Unit
    }

    Function("mudo") { mudo: Boolean -> AoVivoServico.sessao?.mudo = mudo }

    Function("pausar") { pausar: Boolean -> AoVivoServico.sessao?.pausar(pausar) }

    /** 22/12: a resposta de uma ferramenta (ou um recado) para a sessão. */
    Function("mandar") { json: String -> AoVivoServico.sessao?.mandar(json) ?: false }

    Function("ativo") { AoVivoServico.sessao != null }

    OnDestroy {
      AoVivoServico.ouvinte = null
    }
  }
}
