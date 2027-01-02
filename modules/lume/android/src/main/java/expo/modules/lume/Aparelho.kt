package expo.modules.lume

import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.os.Build
import android.provider.AlarmClock
import android.view.KeyEvent

/** O que qualquer app pode fazer no Android sem a permissão de tocar na tela: lanterna, volume e abrir Configurações. */
internal object Aparelho {
  fun fazer(c: Context, acao: String): Boolean {
    val som = c.getSystemService(AudioManager::class.java); val midia = AudioManager.STREAM_MUSIC
    return when {
      acao == "lanterna" || acao == "sem_lanterna" -> runCatching {
        val luz = c.getSystemService(CameraManager::class.java)
        luz.setTorchMode(luz.cameraIdList.first { luz.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }, acao == "lanterna")
      }.isSuccess
      acao == "volume_mais" || acao == "volume_menos" -> runCatching { repeat(3) { som.adjustStreamVolume(midia, if (acao == "volume_mais") AudioManager.ADJUST_RAISE else AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI) } }.isSuccess
      acao.startsWith("volume_") -> { val n = acao.removePrefix("volume_").toIntOrNull()?.coerceIn(0, 100) ?: return false; runCatching { som.setStreamVolume(midia, Math.round(som.getStreamMaxVolume(midia) * n / 100f), AudioManager.FLAG_SHOW_UI) }.isSuccess }
      Regex("alarme_\\d{4}").matches(acao) -> relogio(c, Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, acao.substring(7, 9).toInt()).putExtra(AlarmClock.EXTRA_MINUTES, acao.substring(9, 11).toInt()))
      Regex("timer_\\d{1,5}").matches(acao) -> relogio(c, Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, acao.removePrefix("timer_").toInt()))
      acao.startsWith("midia_") -> {
        val k = when (acao) { "midia_pausar" -> KeyEvent.KEYCODE_MEDIA_PAUSE; "midia_tocar" -> KeyEvent.KEYCODE_MEDIA_PLAY; "midia_proxima" -> KeyEvent.KEYCODE_MEDIA_NEXT; "midia_anterior" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS; else -> return false }
        runCatching { som.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, k)); som.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, k)) }.isSuccess
      }
      Regex("ajustes_[A-Z_]{3,40}").matches(acao) ->
        listOf("android.settings.${acao.removePrefix("ajustes_")}_SETTINGS", "android.settings.SETTINGS").any { runCatching { c.startActivity(Intent(it).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess }
      else -> false
    }
  }

  /** O Relógio do aparelho já com a hora marcada, sem abrir a tela dele quando ele deixa. */
  private fun relogio(c: Context, i: Intent): Boolean = runCatching { c.startActivity(i.putExtra(AlarmClock.EXTRA_SKIP_UI, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess

  /** As chaves pedidas, feitas aqui e conferidas. Devolve o que contar. "" = o pedido é outra coisa. Fora da linha principal. */
  fun virar(c: Context, pedido: String, aqui: Boolean = false): String {
    val l = Chaves.entender(pedido, aqui); 
    if (l.isEmpty()) return Chaves.app(pedido, aqui).takeIf { it.isNotEmpty() }?.let { n -> runCatching { Apps.exato(c, n)?.let { Apps.abrir(c, it, emptyList()) } }.getOrNull() }?.let { "Abri o ${it.second}." }.orEmpty()
    return l.joinToString(" ") { k ->
      if (if (k.acao.startsWith("chave_")) Shizu.virar(c, k.acao.removePrefix("chave_"), daqui = true) else fazer(c, k.acao)) return@joinToString k.fala
      if (k.pagina.isEmpty()) return@joinToString "Não consegui mexer em ${k.nome}."
      val porque = when (Shizu.estado(c)) {
        "pronto" -> "O Android não deixou eu mudar ${k.nome} (${Shizu.motivo.ifEmpty { "sem dizer por quê" }})." + dicaXiaomi()
        "pedir" -> "Falta você me deixar usar o Shizuku, em Ajustes, Shizuku."
        "sem" -> "Sem o Shizuku, o Android não deixa um app mudar ${k.nome} sozinho."
        else -> "O Shizuku não respondeu. Veja em Ajustes, Shizuku."
      }
      porque + if (fazer(c, "ajustes_${k.pagina}")) " Abri a tela certa para você." else ""
    }
  }
  fun dicaXiaomi(): String = if (Build.MANUFACTURER.equals("xiaomi", true) && Regex("(?i)security|permission|denied|not allowed").containsMatchIn(Shizu.motivo)) " No Xiaomi e no POCO, ligue \"Depuração USB (configurações de segurança)\" nas opções do desenvolvedor." else ""
}
