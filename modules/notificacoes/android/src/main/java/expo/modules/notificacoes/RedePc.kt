package expo.modules.notificacoes

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * Um pedido assinado ao PC (`/api/rpc`), como o do app (lib/assinatura.ts), com os endereços e o
 * token que o app guarda para a bolha. 07/12: saiu do MusicaWidget para a ilha usar também.
 */
internal object RedePc {
  private val aleatorio = SecureRandom()
  private fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }

  fun rpc(c: Context, metodo: String, params: JSONObject = JSONObject()): JSONObject? {
    val prefs = c.getSharedPreferences("elysium_bolha", Context.MODE_PRIVATE)
    val token = prefs.getString("token", "") ?: ""
    val enderecos = (prefs.getString("enderecos", "") ?: "").split("\n").filter { it.isNotBlank() }
    if (token.isEmpty()) return null
    val corpo = JSONObject().put("method", metodo).put("params", params).toString().toByteArray()
    for (base in enderecos) {
      val con = runCatching { URL(base.trimEnd('/') + "/api/rpc").openConnection() as HttpURLConnection }.getOrNull() ?: continue
      try {
        con.connectTimeout = 3000; con.readTimeout = 8000
        con.requestMethod = "POST"; con.doOutput = true
        val s = System.currentTimeMillis() / 1000
        val n = ByteArray(8).also { aleatorio.nextBytes(it) }.let(::hex)
        val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(token.toByteArray(), "HmacSHA256")) }
        con.setRequestProperty("X-Elysium-Assinatura", "v1:$s:$n:${hex(mac.doFinal("POST\n/api/rpc\n$s\n$n".toByteArray()))}")
        con.setRequestProperty("Content-Type", "application/json")
        con.setFixedLengthStreamingMode(corpo.size)
        con.outputStream.use { it.write(corpo) }
        if (con.responseCode == 200) return JSONObject(con.inputStream.bufferedReader().readText()).optJSONObject("result")
        if (con.responseCode == 401) return null
      } catch (_: Exception) {
        // o próximo endereço
      } finally {
        con.disconnect()
      }
    }
    return null
  }
}
