package expo.modules.lume

import expo.modules.confianca.LigacaoAoPc
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URLEncoder
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * A conversa do Lume com o PC: os mesmos pedidos do app (`/api/command` e a voz neural de
 * `/api/tts`), com a mesma assinatura por pedido (`v1:segundos:nonce:hmac`, lib/assinatura.ts) e
 * os mesmos endereços (rede de casa primeiro, a ponte por último), em https com o certificado do PC
 * conferido (`LigacaoAoPc`). Roda fora da linha principal.
 */
internal object Rede {
  private val aleatorio = SecureRandom()

  private fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }

  /** O cabeçalho X-Elysium-Assinatura para MÉTODO + caminho (com a query). */
  fun assinatura(token: String, metodo: String, caminho: String, agoraMs: Long = System.currentTimeMillis()): String {
    val s = agoraMs / 1000
    val n = ByteArray(8).also { aleatorio.nextBytes(it) }.let(::hex)
    val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(token.toByteArray(), "HmacSHA256")) }
    val texto = "${metodo.uppercase()}\n$caminho\n$s\n$n"
    return "v1:$s:$n:${hex(mac.doFinal(texto.toByteArray()))}"
  }

  private fun abrir(base: String, caminho: String, metodo: String, token: String): HttpURLConnection {
    val con = LigacaoAoPc.abrir(base.trimEnd('/') + caminho)
    con.connectTimeout = 3500
    // A Ely pode levar uns segundos (pesquisa, Hermes); pela ponte o primeiro pedido abre o túnel.
    con.readTimeout = 95_000
    con.requestMethod = metodo
    con.setRequestProperty("X-Elysium-Assinatura", assinatura(token, metodo, caminho))
    return con
  }

  /** Manda o pedido; devolve a resposta da Ely e o endereço que atendeu (para a voz), ou null. */
  fun pedir(enderecos: List<String>, token: String, texto: String, voz: Boolean): Pair<String, String>? {
    val corpo = JSONObject().put("text", texto).put("canal", if (voz) "voz" else "texto").toString().toByteArray()
    for (base in enderecos) {
      val con = runCatching { abrir(base, "/api/command", "POST", token) }.getOrNull() ?: continue
      try {
        con.doOutput = true
        con.setRequestProperty("Content-Type", "application/json")
        con.setFixedLengthStreamingMode(corpo.size)
        con.outputStream.use { it.write(corpo) }
        if (con.responseCode == 200) {
          val j = JSONObject(con.inputStream.bufferedReader().readText())
          return j.optString("reply", "") to base
        }
        if (con.responseCode == 401) return null
      } catch (_: Exception) {
        // o próximo endereço
      } finally {
        con.disconnect()
      }
    }
    return null
  }

  /**
   * Um método do `/api/rpc` (o mesmo caminho do app). Devolve o resultado e o endereço que atendeu.
   * `quem` é o endereço que já respondeu nesta conversa: vai primeiro (se ainda vale), para o acompanhamento ser rápido.
   */
  fun rpc(enderecos: List<String>, token: String, metodo: String, params: JSONObject = JSONObject(), prazoMs: Int = 10_000, quem: String? = null, manter: Boolean = false): Pair<JSONObject, String>? {
    val corpo = JSONObject().put("method", metodo).put("params", params).toString().toByteArray()
    for (base in enderecos.sortedByDescending { it == quem }) {
      val con = runCatching { abrir(base, "/api/rpc", "POST", token) }.getOrNull() ?: continue
      try {
        con.readTimeout = prazoMs
        con.doOutput = true
        con.setRequestProperty("Content-Type", "application/json")
        con.setRequestProperty("X-Elysium-Confirm", "1")
        con.setFixedLengthStreamingMode(corpo.size)
        con.outputStream.use { it.write(corpo) }
        if (con.responseCode == 200) {
          val r = JSONObject(con.inputStream.bufferedReader().readText())
          // Resposta em lista ("lume.tarefas") vai dentro de `lista`.
          return (r.optJSONObject("result") ?: JSONObject().put("lista", r.optJSONArray("result"))) to base
        }
        if (con.responseCode == 401) return null
      } catch (_: Exception) {
        // o próximo endereço
        con.disconnect()
      } finally {
        // `manter`: a tarefa no celular fala o tempo todo, e reabrir a conexão a cada passo atrasa.
        if (!manter) con.disconnect()
      }
    }
    return null
  }

  /** Os nomes de uma resposta em lista, ou null sem o PC. */
  fun rpcLista(enderecos: List<String>, token: String, metodo: String, quem: String? = null): List<String>? {
    val l = (rpc(enderecos, token, metodo, prazoMs = 8000, quem = quem) ?: return null).first.optJSONArray("lista") ?: return emptyList()
    return (0 until l.length()).mapNotNull { l.optJSONObject(it)?.optString("nome")?.takeIf(String::isNotBlank) }
  }

  /** 13/12: a Ely olhando uma imagem (o `vision.ask` do app). Resposta + endereço, ou null. */
  fun olhar(enderecos: List<String>, token: String, imagemBase64: String, pergunta: String): Pair<String, String>? =
    rpc(enderecos, token, "vision.ask", JSONObject().put("imageBase64", imagemBase64).put("question", pergunta), 95_000)
      ?.let { (r, base) -> r.optString("answer", "") to base }

  /** A fala da Ely (voz neural do PC) num arquivo, para tocar. Null se não deu — aí fica só o texto. */
  fun voz(base: String, token: String, texto: String, destino: File): File? {
    val caminho = "/api/tts?text=" + URLEncoder.encode(texto.take(900), "UTF-8").replace("+", "%20")
    val con = runCatching { abrir(base, caminho, "GET", token) }.getOrNull() ?: return null
    return try {
      con.readTimeout = 30_000
      if (con.responseCode != 200) return null
      con.inputStream.use { entrada -> destino.outputStream().use { entrada.copyTo(it) } }
      destino
    } catch (_: Exception) {
      null
    } finally {
      con.disconnect()
    }
  }
}
