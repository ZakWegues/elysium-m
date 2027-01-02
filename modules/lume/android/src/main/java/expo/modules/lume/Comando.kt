package expo.modules.lume

import java.io.InputStream

/** O que um comando respondeu. `motivo` vazio: deu certo. */
internal class Dito(val texto: String, val motivo: String) { val certo get() = motivo.isEmpty() }

/** Espera um comando com prazo (02/01). Antes a leitura vinha primeiro: um que travasse segurava o pedido para sempre. */
internal object Comando {
  private val RECUSA = Regex("(?i)exception|unknown command|error:|not allowed|denied")
  private val INTERESSA = Regex("(?i)^\\s*uid [u\\d]|^\\s*\\+?[\\d.]+% \\d+/|resumedactivity")

  /** Os relatórios do Android têm milhares de linhas: só ficam as que interessam, e eles demoram mais. */
  fun vale(comando: List<String>): (String) -> Boolean = if (comando.firstOrNull() == "dumpsys") { l -> INTERESSA.containsMatchIn(l) } else { _ -> true }
  fun prazo(comando: List<String>): Long = if (comando.firstOrNull() == "dumpsys") 15_000 else 6_000

  fun colher(saidas: List<InputStream>, prazoMs: Long, esperar: (Long) -> Boolean, codigo: () -> Int, matar: () -> Unit, vale: (String) -> Boolean = { true }): Dito {
    val t = StringBuffer()
    val leitores = saidas.map { s ->
      Thread { runCatching { s.bufferedReader().useLines { l -> for (x in l) if (t.length < 60_000 && vale(x)) t.append(x.take(200)).append('\n') } } }.apply { isDaemon = true; start() }
    }
    if (!runCatching { esperar(prazoMs) }.getOrDefault(false)) { runCatching(matar); return Dito("", "demorou mais de ${prazoMs / 1000} s") }
    leitores.forEach { it.join(1500) }
    val dito = t.toString(); val n = runCatching(codigo).getOrDefault(-1)
    val recusa = dito.lineSequence().firstOrNull { RECUSA.containsMatchIn(it) }?.trim()?.take(140)
    return Dito(dito, recusa ?: if (n == 0) "" else dito.lineSequence().firstOrNull { it.isNotBlank() }?.trim()?.take(140) ?: "saiu com o código $n")
  }
}
