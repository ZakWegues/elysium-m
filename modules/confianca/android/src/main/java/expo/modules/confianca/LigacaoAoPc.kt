package expo.modules.confianca

import java.net.HttpURLConnection
import java.net.URL
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext

/**
 * 25/12: por onde o Lume e as notificações falam com o PC. Eles rodam com o app fechado, sem o JS, então
 * conferem aqui mesmo o certificado fixado (a lista vem do disco no começo do processo, ver `Arranque`).
 */
object LigacaoAoPc {
  // Sempre os mesmos dois objetos: é o que deixa o Android reaproveitar a conexão de um pedido para o outro.
  private val ssl by lazy { SSLContext.getInstance("TLS").apply { init(null, arrayOf(SoFixados { Fixacao.lista() }), null) }.socketFactory }
  // O certificado do PC não leva o IP no nome; a impressão fixada já é a prova.
  private val nomes = HostnameVerifier { _, _ -> true }

  fun abrir(url: String): HttpURLConnection {
    val con = URL(url).openConnection() as HttpURLConnection
    if (con is HttpsURLConnection) { con.sslSocketFactory = ssl; con.hostnameVerifier = nomes }
    return con
  }

  /** Cifrado até o PC: https com o certificado fixado, ou o túnel da ponte. */
  fun protegida(url: String) = url.startsWith("https://") || url.startsWith("http://127.0.0.1:")
}
