package expo.modules.bolha

import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * A conversa da bolha com o PC: os mesmos pedidos do app (`/api/command` e a voz neural de
 * `/api/tts`), com a mesma assinatura por pedido (`v1:segundos:nonce:hmac`, lib/assinatura.ts) e
 * os mesmos endereços (rede de casa primeiro, a ponte por último). Roda fora da linha principal.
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
    val con = URL(base.trimEnd('/') + caminho).openConnection() as HttpURLConnection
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

  /** 13/12: a Ely olhando uma imagem (o `vision.ask` do app, pelo `/api/rpc`). Resposta + endereço, ou null. */
  fun olhar(enderecos: List<String>, token: String, imagemBase64: String, pergunta: String): Pair<String, String>? {
    val corpo = JSONObject().put("method", "vision.ask")
      .put("params", JSONObject().put("imageBase64", imagemBase64).put("question", pergunta)).toString().toByteArray()
    for (base in enderecos) {
      val con = runCatching { abrir(base, "/api/rpc", "POST", token) }.getOrNull() ?: continue
      try {
        con.doOutput = true
        con.setRequestProperty("Content-Type", "application/json")
        con.setFixedLengthStreamingMode(corpo.size)
        con.outputStream.use { it.write(corpo) }
        if (con.responseCode == 200) {
          val j = JSONObject(con.inputStream.bufferedReader().readText())
          return (j.optJSONObject("result")?.optString("answer", "") ?: "") to base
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
