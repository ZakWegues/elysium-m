package expo.modules.lume

import android.content.ComponentName
import android.content.Context
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.Binder
import android.os.IBinder
import android.os.Parcel
import rikka.shizuku.Shizuku
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * As chaves do celular viradas na hora (01/01), para quem usa o Shizuku: ele empresta a permissão que um app
 * comum não tem. Só existe a lista de `comandos`: nada que venha do PC ou do cérebro vira comando.
 * Sem o Shizuku, tudo segue como antes, tocando na tela de Configurações.
 */
internal object Shizu {
  const val PACOTE = "moe.shizuku.privileged.api"
  private const val CODIGO = 4107

  /** "sem" (não instalado), "parado", "pedir" (falta ele permitir) ou "pronto". */
  fun estado(c: Context): String = runCatching {
    when {
      !Shizuku.pingBinder() -> if (runCatching { c.packageManager.getPackageInfo(PACOTE, 0) }.isSuccess) "parado" else "sem"
      Shizuku.isPreV11() -> "parado"
      Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED -> "pronto"
      else -> "pedir"
    }
  }.getOrDefault("sem")

  fun pedir() { runCatching { Shizuku.requestPermission(CODIGO) } }

  /** O que cada chave manda rodar. Mais de um: o nome mudou entre versões do Android, vale o primeiro que funcionar. */
  fun comandos(chave: String, valor: Int): List<List<String>> {
    val sim = valor == 1; val liga = if (sim) "enable" else "disable"
    return when (chave) {
      "wifi" -> listOf("svc wifi $liga")
      "dados" -> listOf("svc data $liga")
      "nfc" -> listOf("svc nfc $liga")
      "bluetooth" -> listOf("cmd bluetooth_manager $liga", "svc bluetooth $liga")
      "aviao" -> listOf("cmd connectivity airplane-mode $liga")
      "local" -> listOf("cmd location set-location-enabled $sim")
      "escuro" -> listOf("cmd uimode night ${if (sim) "yes" else "no"}")
      "economia" -> listOf("cmd power set-mode ${if (sim) 1 else 0}")
      "silencio" -> listOf("cmd notification set_dnd ${if (sim) "priority" else "off"}")
      "giro" -> listOf("settings put system accelerometer_rotation ${if (sim) 1 else 0}")
      "brilho" -> if (valor in 1..100) listOf("cmd display set-brightness ${valor / 100f}") else emptyList()
      else -> emptyList()
    }.map { it.split(" ") }
  }

  /** Estas derrubam a conversa com o PC: a resposta sai antes de elas virarem. */
  private fun cortaARede(chave: String, valor: Int) = chave == "aviao" && valor == 1 || (chave == "wifi" || chave == "dados") && valor == 0

  /** "wifi_0", "brilho_40". False: não deu, e o Lume faz pela tela. */
  fun virar(c: Context, pedido: String): Boolean {
    val m = Regex("([a-z]{3,9})_(\\d{1,3})").matchEntire(pedido) ?: return false
    val chave = m.groupValues[1]; val valor = m.groupValues[2].toInt()
    val lista = comandos(chave, valor)
    if (lista.isEmpty() || estado(c) != "pronto") return false
    // O modo automático desfaria o brilho pedido no instante seguinte.
    if (chave == "brilho") rodar(c, listOf("settings", "put", "system", "screen_brightness_mode", "0"))
    if (!cortaARede(chave, valor)) return lista.any { rodar(c, it) }
    if (mao(c) == null) return false
    Thread { Thread.sleep(2500); lista.any { rodar(c, it) } }.start()
    return true
  }

  @Volatile private var mao: IBinder? = null
  private var espera: CountDownLatch? = null
  private val conexao = object : ServiceConnection {
    override fun onServiceConnected(n: ComponentName?, b: IBinder?) { mao = b; espera?.countDown() }
    override fun onServiceDisconnected(n: ComponentName?) { mao = null }
  }
  @Synchronized private fun mao(c: Context): IBinder? {
    mao?.takeIf { it.pingBinder() }?.let { return it }
    val t = CountDownLatch(1); espera = t
    val versao = runCatching { c.packageManager.getPackageInfo(c.packageName, 0).let { @Suppress("DEPRECATION") it.versionCode } }.getOrDefault(1)
    runCatching {
      Shizuku.bindUserService(Shizuku.UserServiceArgs(ComponentName(c.packageName, MaoDoShizuku::class.java.name)).daemon(false).processNameSuffix("lume").tag("lume").version(versao), conexao)
    }.onFailure { return null }
    t.await(4, TimeUnit.SECONDS)
    return mao?.takeIf { it.pingBinder() }
  }
  private fun rodar(c: Context, comando: List<String>): Boolean {
    val b = mao(c) ?: return false
    val vai = Parcel.obtain(); val volta = Parcel.obtain()
    return try { vai.writeStringList(comando); b.transact(MaoDoShizuku.RODAR, vai, volta, 0) && volta.readInt() == 1 } catch (_: Exception) { false } finally { vai.recycle(); volta.recycle() }
  }
}

/** Roda num processo à parte, com a permissão do Shizuku. Só o próprio app consegue falar com ele. */
internal class MaoDoShizuku : Binder() {
  override fun onTransact(code: Int, data: Parcel, reply: Parcel?, flags: Int): Boolean = when (code) {
    RODAR -> {
      val p = ProcessBuilder(data.createStringArrayList().orEmpty()).redirectErrorStream(true).start()
      val dito = p.inputStream.bufferedReader().readText()
      val certo = p.waitFor(4, TimeUnit.SECONDS) && p.exitValue() == 0 && !Regex("(?i)exception|unknown command|error:").containsMatchIn(dito)
      reply?.writeInt(if (certo) 1 else 0); true
    }
    ENCERRAR -> { System.exit(0); true }
    else -> super.onTransact(code, data, reply, flags)
  }
  companion object { const val RODAR = 1; /** O código que o Shizuku usa para mandar sair. */ const val ENCERRAR = 16777115 }
}
