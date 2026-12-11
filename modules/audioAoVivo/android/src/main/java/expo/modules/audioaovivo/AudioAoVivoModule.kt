package expo.modules.audioaovivo

import android.content.Context
import android.media.AudioManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Voz ao vivo com o Gemini (10/12): a sessão inteira roda aqui (microfone 16 kHz → WebSocket do
 * Gemini Live → alto-falante 24 kHz), porque o JS não tem como mandar áudio em tempo real.
 * O JS só liga, desliga e recebe o que foi dito (transcrição) e o estado.
 */
class AudioAoVivoModule : Module() {
  private var sessao: Sessao? = null

  override fun definition() = ModuleDefinition {
    Name("AudioAoVivo")
    Events("estado", "fala")

    Function("iniciar") { chave: String, modelo: String, sistema: String, voz: String ->
      sessao?.parar()
      val ctx = appContext.reactContext ?: throw IllegalStateException("sem contexto")
      val audio = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      sessao = Sessao(audio, chave, modelo, sistema, voz,
        aoEstado = { e, detalhe -> sendEvent("estado", mapOf("estado" to e, "detalhe" to detalhe)) },
        aoFalar = { quem, texto, fim -> sendEvent("fala", mapOf("quem" to quem, "texto" to texto, "fim" to fim)) },
      ).also { it.iniciar() }
    }

    Function("parar") {
      sessao?.parar()
      sessao = null
    }

    Function("mudo") { mudo: Boolean -> sessao?.mudo = mudo }

    OnDestroy { sessao?.parar(); sessao = null }
  }
}
