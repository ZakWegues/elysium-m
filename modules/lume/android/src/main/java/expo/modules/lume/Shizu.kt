package expo.modules.lume

import android.content.ComponentName
import android.content.Context
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.Binder
import android.os.Build
import android.os.IBinder
import android.os.Parcel
import android.os.ParcelFileDescriptor
import android.provider.Settings
import moe.shizuku.server.IShizukuService
import org.json.JSONArray
import org.json.JSONObject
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

  private fun instalado(c: Context) = runCatching { c.packageManager.getPackageInfo(PACOTE, 0) }.getOrNull()
  fun versao(c: Context): String = instalado(c)?.versionName.orEmpty()
  /** O oficial parou em 2025 e falha a partir do Android 17; as continuações dele têm o nome na versão. */
  fun velho(c: Context): Boolean = Build.VERSION.SDK_INT >= 37 && OFICIAL.matches(versao(c))
  private val OFICIAL = Regex("13\\.[0-6]\\.(?!.*(?i:next|thedjchi)).*")

  /** "sem" (não instalado), "parado", "pedir" (falta ele permitir) ou "pronto". */
  fun estado(c: Context): String = runCatching {
    when {
      !Shizuku.pingBinder() || Shizuku.isPreV11() -> null
      Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED -> "pronto"
      else -> "pedir"
    }
  }.getOrNull() ?: if (instalado(c) == null) "sem" else "parado"

  /** Ligou, caiu ou ele permitiu: o painel fica sabendo na hora, sem precisar sair e voltar. */
  fun ouvir(mudou: () -> Unit) {
    Shizuku.addBinderReceivedListenerSticky { mudou() }
    Shizuku.addBinderDeadListener { mao = null; mudou() }
    Shizuku.addRequestPermissionResultListener { _, _ -> mudou() }
  }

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

  /** "wifi_0", "brilho_40". False: não deu (`motivo` diz por quê), e o Lume faz pela tela. `daqui`: o pedido não veio do PC. */
  fun virar(c: Context, pedido: String, daqui: Boolean = false): Boolean {
    val m = Regex("([a-z]{3,9})_(\\d{1,3})").matchEntire(pedido) ?: return false
    val chave = m.groupValues[1]; val valor = m.groupValues[2].toInt()
    val lista = comandos(chave, valor)
    if (lista.isEmpty() || estado(c) != "pronto") return false
    // O modo automático desfaria o brilho pedido no instante seguinte.
    if (chave == "brilho") rodar(c, listOf("settings", "put", "system", "screen_brightness_mode", "0"))
    if (daqui || !cortaARede(chave, valor)) return lista.any { rodar(c, it) } && virou(c, chave, valor)
    if (!rodar(c, listOf("true"))) return false
    Thread { Thread.sleep(2500); lista.any { rodar(c, it) } }.start()
    return true
  }
  /** Virou mesmo? Espera até 2,5 s. O que o Android não deixa conferir vale como feito. */
  private fun virou(c: Context, chave: String, valor: Int): Boolean {
    repeat(10) { if (comoEsta(c, chave)?.let { it == (valor == 1) } != false) return true; Thread.sleep(250) }
    motivo = "o Android aceitou, mas a chave não mudou"; return false
  }
  private fun comoEsta(c: Context, chave: String): Boolean? = runCatching {
    fun geral(nome: String) = Settings.Global.getInt(c.contentResolver, nome) != 0
    when (chave) {
      "wifi" -> geral("wifi_on"); "bluetooth" -> geral("bluetooth_on"); "aviao" -> geral("airplane_mode_on"); "dados" -> geral("mobile_data")
      "giro" -> Settings.System.getInt(c.contentResolver, "accelerometer_rotation") != 0
      "economia" -> c.getSystemService(android.os.PowerManager::class.java).isPowerSaveMode
      "local" -> if (Build.VERSION.SDK_INT >= 28) c.getSystemService(android.location.LocationManager::class.java).isLocationEnabled else null
      else -> null
    }
  }.getOrNull()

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
    t.await(8, TimeUnit.SECONDS)
    return mao?.takeIf { it.pingBinder() }
  }
  /** Por que o último comando não deu. Vazio: deu certo. */
  @Volatile var motivo = ""; private set

  /**
   * O caminho direto (02/01): o próprio Shizuku roda o comando. Antes tudo dependia de um processo nosso que ele
   * abria, e em Xiaomi com Android novo esse processo às vezes nunca sobe. null: este Shizuku não tem o caminho.
   */
  private fun direto(comando: List<String>, entra: java.io.File? = null, prazoMs: Long = Comando.prazo(comando)): Dito? {
    val p = try { IShizukuService.Stub.asInterface(Shizuku.getBinder() ?: return null).newProcess(comando.toTypedArray(), null, null) ?: return null }
      catch (e: Exception) { motivo = "${e.javaClass.simpleName}: ${e.message.orEmpty()}".take(140); return null }
    return try {
      entra?.let { f -> Thread { runCatching { ParcelFileDescriptor.AutoCloseOutputStream(p.outputStream).use { para -> f.inputStream().use { it.copyTo(para, 1 shl 16) } } } }.start() }
      Comando.colher(listOf(p.inputStream, p.errorStream).map { ParcelFileDescriptor.AutoCloseInputStream(it) }, prazoMs, { p.waitForTimeout(it, "MILLISECONDS") }, { p.exitValue() }, { p.destroy() }, Comando.vale(comando))
    } catch (e: Exception) { Dito("", "${e.javaClass.simpleName}: ${e.message.orEmpty()}".take(140)) }
  }
  /** O caminho antigo, de reserva. */
  private fun reserva(c: Context, comando: List<String>): Dito {
    val b = mao(c) ?: return Dito("", motivo.ifEmpty { "o Shizuku não abriu o processo do ELYSIUM" })
    val vai = Parcel.obtain(); val volta = Parcel.obtain()
    return try { vai.writeStringList(comando); b.transact(MaoDoShizuku.RODAR, vai, volta, 0); Dito(volta.readString().orEmpty(), volta.readString().orEmpty()) }
      catch (e: Exception) { Dito("", e.javaClass.simpleName) } finally { vai.recycle(); volta.recycle() }
  }
  private fun pedir(c: Context, comando: List<String>): Dito = (direto(comando) ?: reserva(c, comando)).also { motivo = it.motivo }
  private fun rodar(c: Context, comando: List<String>): Boolean = pedir(c, comando).certo

  /** Só o `Cuidado` monta estes, com o nome do app conferido. */
  fun mandar(c: Context, comando: List<String>): Boolean = estado(c) == "pronto" && rodar(c, comando)
  /** O que um comando de leitura respondeu, já peneirado. "" quando não deu. */
  fun ler(c: Context, comando: List<String>): String = if (estado(c) == "pronto") pedir(c, comando).let { if (it.certo || comando.first() == "dumpsys") it.texto else "" } else ""

  /**
   * O arquivo vai pela entrada do comando: o Shizuku não enxerga a pasta do app. Dando certo, o Android fecha este
   * app no meio, e o Shizuku encerra o que ele tinha pedido. Por isso a instalação corre solta, com a entrada
   * guardada no canal 3, e é ela que abre o app de novo.
   */
  fun instalar(c: Context, f: java.io.File): Boolean {
    if (!Regex("[a-z][a-z0-9_.]+").matches(c.packageName)) return false
    val r = direto(listOf("sh", "-c", ROTEIRO.replace("TAMANHO", f.length().toString()).replace("PACOTE", c.packageName)), f, 180_000) ?: return false
    motivo = r.motivo; return r.texto.contains("Success")
  }
  private const val ROTEIRO = "exec 3<&0; ( cmd package install -r -S TAMANHO <&3 && { sleep 1; monkey -p PACOTE -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; } ) & wait \$!"

  /**
   * Testar o Shizuku (02/01): cada passo, com certo ou o motivo. Não muda nada no celular: lê o valor e grava o
   * mesmo. Wi-Fi, dados e modo avião ficam de fora, para não derrubar a conexão.
   */
  fun testar(c: Context): JSONArray {
    val l = JSONArray()
    fun linha(nome: String, certo: Boolean, texto: String) { l.put(JSONObject().put("nome", nome).put("certo", certo).put("texto", texto)) }
    val quem = estado(c)
    linha("Shizuku instalado", quem != "sem", versao(c).ifEmpty { "não achei" })
    if (quem == "sem") return l
    linha("Shizuku ligado", quem != "parado", if (quem == "parado") "não respondeu" else "respondeu")
    if (quem == "parado") return l
    linha("Permissão do ELYSIUM", quem == "pronto", if (quem == "pronto") "liberada" else "falta permitir")
    if (quem != "pronto") return l
    val d = direto(listOf("id")); linha("Caminho direto", d?.certo == true, if (d?.certo == true) d.texto.take(40).trim() else d?.motivo ?: motivo)
    val r = reserva(c, listOf("id")); linha("Caminho reserva", r.certo, r.motivo.ifEmpty { "funciona" })
    if (d?.certo != true && !r.certo) return l
    fun mesmo(nome: String, ler: List<String>, gravar: (String) -> List<String>?) {
      val agora = pedir(c, ler); val comando = if (agora.certo) gravar(agora.texto.trim()) else null
      if (comando == null) { linha(nome, false, agora.motivo.ifEmpty { "não consegui ler" }); return }
      val foi = pedir(c, comando); linha(nome, foi.certo, foi.motivo.ifEmpty { "funciona" })
    }
    mesmo("Brilho", listOf("cmd", "display", "get-brightness", "0")) { t -> t.toFloatOrNull()?.takeIf { it in 0f..1f }?.let { listOf("cmd", "display", "set-brightness", t) } }
    mesmo("Rotação da tela", listOf("settings", "get", "system", "accelerometer_rotation")) { t -> t.takeIf { it == "0" || it == "1" }?.let { listOf("settings", "put", "system", "accelerometer_rotation", it) } }
    mesmo("Modo escuro", listOf("cmd", "uimode", "night")) { t -> Regex("(yes|no|auto)$").find(t)?.let { listOf("cmd", "uimode", "night", it.value) } }
    // Dar a si mesmo o que já tem não muda nada e mostra se a Xiaomi deixa mexer em permissão.
    listOf("android.permission.POST_NOTIFICATIONS", "android.permission.RECORD_AUDIO").firstOrNull { c.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }?.let {
      val p = pedir(c, listOf("pm", "grant", c.packageName, it)); linha("Permissões dos apps", p.certo, p.motivo.ifEmpty { "funciona" })
    }
    val b = pedir(c, listOf("dumpsys", "batterystats", "--charged")); linha("Gasto de bateria", b.texto.isNotEmpty(), if (b.texto.isNotEmpty()) "funciona" else b.motivo.ifEmpty { "veio vazio" })
    val w = pedir(c, listOf("cmd", "wifi", "status")); linha("Wi-Fi", w.certo, w.motivo.ifEmpty { "consigo ver; não mexi para não cair a conexão" })
    return l
  }
}

/** A reserva: roda num processo à parte, com a permissão do Shizuku. Só o próprio app consegue falar com ele. */
internal class MaoDoShizuku : Binder() {
  override fun onTransact(code: Int, data: Parcel, reply: Parcel?, flags: Int): Boolean = when (code) {
    RODAR -> {
      val comando = data.createStringArrayList().orEmpty()
      val d = try {
        val p = ProcessBuilder(comando).redirectErrorStream(true).start()
        Comando.colher(listOf(p.inputStream), Comando.prazo(comando), { p.waitFor(it, TimeUnit.MILLISECONDS) }, { p.exitValue() }, { p.destroy() }, Comando.vale(comando))
      } catch (e: Exception) { Dito("", e.message.orEmpty().take(140).ifEmpty { "não abriu" }) }
      reply?.writeString(d.texto); reply?.writeString(d.motivo); true
    }
    ENCERRAR -> { System.exit(0); true }
    else -> super.onTransact(code, data, reply, flags)
  }
  companion object { const val RODAR = 1
    /** O código que o Shizuku usa para mandar sair. */ const val ENCERRAR = 16777115 }
}
