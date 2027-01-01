package expo.modules.lume

import android.content.ComponentName
import android.content.Context
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.Binder
import android.os.IBinder
import android.os.Parcel
import android.os.ParcelFileDescriptor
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
  /** Só o `Cuidado` monta estes, com o nome do app conferido. */
  fun mandar(c: Context, comando: List<String>): Boolean = estado(c) == "pronto" && rodar(c, comando)
  /** O que um comando de leitura respondeu, já peneirado do outro lado. "" quando não deu. */
  fun ler(c: Context, comando: List<String>): String {
    val b = (if (estado(c) == "pronto") mao(c) else null) ?: return ""
    val vai = Parcel.obtain(); val volta = Parcel.obtain()
    return try { vai.writeStringList(comando); b.transact(MaoDoShizuku.LER, vai, volta, 0); volta.readString().orEmpty() } catch (_: Exception) { "" } finally { vai.recycle(); volta.recycle() }
  }
  /**
   * O processo do Shizuku não enxerga a pasta do app, então o arquivo vai por um cano que ele abre.
   * Dando certo, o Android fecha este app no meio da resposta: quem volta daqui é porque não deu.
   */
  fun instalar(c: Context, f: java.io.File): Boolean {
    val b = mao(c) ?: return false
    val vai = Parcel.obtain(); val volta = Parcel.obtain(); val fim = Parcel.obtain()
    return try {
      vai.writeLong(f.length()); vai.writeString(c.packageName)
      if (!b.transact(MaoDoShizuku.INSTALAR, vai, volta, 0) || volta.readInt() != 1) return false
      ParcelFileDescriptor.AutoCloseOutputStream(ParcelFileDescriptor.CREATOR.createFromParcel(volta)).use { para -> f.inputStream().use { it.copyTo(para, 1 shl 16) } }
      b.transact(MaoDoShizuku.INSTALOU, Parcel.obtain(), fim, 0) && fim.readInt() == 1
    } catch (_: Exception) { false } finally { vai.recycle(); volta.recycle(); fim.recycle() }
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
    LER -> {
      val comando = data.createStringArrayList().orEmpty(); val t = StringBuilder()
      val p = ProcessBuilder(comando).redirectErrorStream(true).start()
      // O relatório da bateria tem milhares de linhas: só voltam as que interessam.
      p.inputStream.bufferedReader().useLines { l -> for (x in l) { if (comando.first() != "dumpsys" || INTERESSA.containsMatchIn(x)) t.append(x.take(200)).append('\n'); if (t.length > 60_000) break } }
      p.destroy(); reply?.writeString(t.toString()); true
    }
    INSTALAR -> run {
      val tamanho = data.readLong(); val pacote = data.readString().orEmpty()
      if (!Regex("[a-z][a-z0-9_.]+").matches(pacote)) { reply?.writeInt(0); return@run true }
      // Trocar o app derruba o app: quem abre ele de novo é a mesma linha, que continua viva.
      val p = ProcessBuilder("sh", "-c", "cmd package install -r -S $tamanho && { sleep 1; monkey -p $pacote -c android.intent.category.LAUNCHER 1; } >/dev/null 2>&1").redirectErrorStream(true).start()
      instalando = p
      val cano = ParcelFileDescriptor.createPipe()
      Thread { runCatching { ParcelFileDescriptor.AutoCloseInputStream(cano[0]).use { de -> p.outputStream.use { de.copyTo(it, 1 shl 16) } } } }.start()
      reply?.writeInt(1); reply?.let { cano[1].writeToParcel(it, android.os.Parcelable.PARCELABLE_WRITE_RETURN_VALUE) }; true
    }
    INSTALOU -> { reply?.writeInt(if (instalando?.inputStream?.bufferedReader()?.readText()?.contains("Success") == true) 1 else 0); instalando = null; true }
    ENCERRAR -> { System.exit(0); true }
    else -> super.onTransact(code, data, reply, flags)
  }
  private var instalando: Process? = null
  companion object { const val RODAR = 1; const val LER = 2; const val INSTALAR = 3; const val INSTALOU = 4
    private val INTERESSA = Regex("(?i)^\\s*uid [u\\d]|^\\s*\\+?[\\d.]+% \\d+/|resumedactivity")
    /** O código que o Shizuku usa para mandar sair. */ const val ENCERRAR = 16777115 }
}
