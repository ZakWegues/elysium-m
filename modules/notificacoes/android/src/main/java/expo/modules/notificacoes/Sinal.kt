package expo.modules.notificacoes

import android.app.ActivityManager
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import org.json.JSONObject

/**
 * 22/12 — som e vibração do treino (o dono: "acabou o descanso, dá uma vibradinha e um sonzinho; som
 * de ringue; trocar a intensidade e o ritmo"). Nativo porque precisa valer com o app fechado e porque
 * o expo-haptics não tem força nem ritmo.
 *
 * O som sai como MÍDIA (vai para o fone e toca com o celular no silencioso) e só abaixa a música
 * enquanto dura. A vibração sai como alarme, para não ser calada pelo silencioso.
 *
 * O fim do descanso é um alarme exato, com o app aberto ou fechado: quem toca é sempre ele, então
 * nunca toca duas vezes. Com o app na tela, sem notificação.
 */
internal object Sinal {
  private const val PREFS = "elysium_sinal"
  private const val CANAL = "elysium_descanso"
  private const val NUMERO = 7299
  private val SONS = mapOf(
    "ringue" to R.raw.elysium_ringue, "gongo" to R.raw.elysium_gongo, "apito" to R.raw.elysium_apito, "bipe" to R.raw.elysium_bipe,
    "marimba" to R.raw.elysium_marimba, "buzina" to R.raw.elysium_buzina,
    "contagem" to R.raw.elysium_contagem, "serie" to R.raw.elysium_serie, "recorde" to R.raw.elysium_recorde,
  )

  /** Toca um som. `volume` de 0 a 1, sobre o volume de mídia do aparelho. */
  fun som(c: Context, nome: String, volume: Float) {
    val res = SONS[nome] ?: return
    if (volume <= 0f) return
    runCatching {
      val am = c.getSystemService(AudioManager::class.java)
      val atributos = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
      val foco = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(atributos).build() else null
      val soltar = { if (foco != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) am.abandonAudioFocusRequest(foco) }
      val tocador = MediaPlayer.create(c, res, atributos, am.generateAudioSessionId()) ?: return
      tocador.setVolume(volume, volume)
      tocador.setOnCompletionListener { it.release(); soltar() }
      tocador.setOnErrorListener { p, _, _ -> p.release(); soltar(); true }
      // Só o som longo abaixa a música: o "tique" da série e da contagem passa por cima.
      if (foco != null && nome != "serie" && nome != "contagem" && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) am.requestAudioFocus(foco)
      tocador.start()
    }
  }

  /** Tempos (ms) alternando parado/vibrando, começando parado, e a força de cada trecho (0 a 1). */
  private fun desenho(ritmo: String): Pair<LongArray, FloatArray> = when (ritmo) {
    "duplo" -> longArrayOf(0, 180, 130, 180) to floatArrayOf(0f, 1f, 0f, 1f)
    "ringue" -> longArrayOf(0, 140, 120, 140, 120, 420) to floatArrayOf(0f, 1f, 0f, 1f, 0f, 1f)
    "coracao" -> longArrayOf(0, 90, 110, 160, 420, 90, 110, 160, 420, 90, 110, 160) to floatArrayOf(0f, .7f, 0f, 1f, 0f, .7f, 0f, 1f, 0f, .7f, 0f, 1f)
    "crescente" -> longArrayOf(0, 180, 60, 220, 60, 260, 60, 420) to floatArrayOf(0f, .35f, 0f, .55f, 0f, .8f, 0f, 1f)
    "longo" -> longArrayOf(0, 1100) to floatArrayOf(0f, 1f)
    "curto" -> longArrayOf(0, 45) to floatArrayOf(0f, .8f)
    else -> longArrayOf(0, 380) to floatArrayOf(0f, 1f)
  }

  /** `forca` de 0 a 1. Sem controle de força no aparelho, a fraca fica mais curta em vez de mais leve. */
  fun vibrar(c: Context, ritmo: String, forca: Float) {
    if (forca <= 0f || ritmo == "nenhum") return
    runCatching {
      val v = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) c.getSystemService(VibratorManager::class.java).defaultVibrator
      else @Suppress("DEPRECATION") (c.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator)
      if (!v.hasVibrator()) return
      val (tempos, forcas) = desenho(ritmo)
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) { @Suppress("DEPRECATION") v.vibrate(tempos, -1); return }
      val efeito = if (v.hasAmplitudeControl()) VibrationEffect.createWaveform(tempos, IntArray(forcas.size) { (forcas[it] * forca * 255).toInt().coerceIn(0, 255) }, -1)
      else VibrationEffect.createWaveform(LongArray(tempos.size) { if (it % 2 == 1) (tempos[it] * (0.4f + 0.6f * forca)).toLong() else tempos[it] }, -1)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) v.vibrate(efeito, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
      else @Suppress("DEPRECATION") v.vibrate(efeito, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
    }
  }

  // ── o fim do descanso ─────────────────────────────────────────────────────

  private fun alarme(c: Context, dados: String?): PendingIntent = PendingIntent.getBroadcast(c, NUMERO,
    Intent(c, SinalReceptor::class.java).setData(Uri.parse("elysium-sinal://descanso")).putExtra("dados", dados), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

  /** `dados`: quando, som, volume, ritmo, forca, contagem, texto. Troca o que estava marcado. */
  fun agendar(c: Context, dados: JSONObject) {
    val quando = dados.getLong("quando")
    c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong("quando", quando).commit()
    val em = maxOf(System.currentTimeMillis(), if (dados.optBoolean("contagem")) quando - 3_400 else quando)
    val am = c.getSystemService(AlarmManager::class.java)
    val pi = alarme(c, dados.toString())
    val exato = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
    runCatching { if (exato) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, em, pi) else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, em, pi) }
  }

  /** Pulou, terminou ou descartou. Se a hora já chegou, o som que está saindo termina. */
  fun cancelar(c: Context) {
    val p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (System.currentTimeMillis() >= p.getLong("quando", 0) - 250) return
    p.edit().putLong("quando", 0).commit()
    runCatching { c.getSystemService(AlarmManager::class.java).cancel(alarme(c, null)) }
  }

  private fun naTela(): Boolean {
    val i = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(i)
    return i.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }

  /** Roda numa thread do receptor: conta 3-2-1 (se pedido) e toca na hora. */
  fun acabouODescanso(c: Context, d: JSONObject) {
    val quando = d.getLong("quando")
    val p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val vale = { p.getLong("quando", 0) == quando }
    val volume = d.optDouble("volume", 1.0).toFloat()
    val forca = d.optDouble("forca", 1.0).toFloat()
    if (d.optBoolean("contagem")) for (i in 3 downTo 1) {
      val falta = quando - i * 1000L - System.currentTimeMillis()
      if (falta < -400) continue
      if (falta > 0) Thread.sleep(minOf(falta, 1500))
      if (!vale()) return
      som(c, "contagem", volume * .7f)
      vibrar(c, "curto", forca)
    }
    val falta = quando - System.currentTimeMillis()
    if (falta > 0) Thread.sleep(minOf(falta, 1500))
    if (!vale()) return
    p.edit().putLong("quando", 0).commit()
    som(c, d.optString("som"), volume)
    vibrar(c, d.optString("ritmo"), forca)
    if (!naTela()) notificar(c, d.optString("texto"))
    // O receptor fica de pé até o som mais longo acabar.
    Thread.sleep(2_600)
  }

  private fun notificar(c: Context, texto: String) {
    val nm = c.getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CANAL) == null) {
      // Sem som nem vibração do sistema: quem toca é o sinal escolhido.
      nm.createNotificationChannel(NotificationChannel(CANAL, "Fim do descanso", NotificationManager.IMPORTANCE_HIGH).apply { setSound(null, null); enableVibration(false); setShowBadge(false) })
    }
    val abrir = PendingIntent.getActivity(c, NUMERO, Intent(Intent.ACTION_VIEW, Uri.parse("elysium://ir/academia")).setPackage(c.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val b = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(c, CANAL) else @Suppress("DEPRECATION") Notification.Builder(c))
      .setSmallIcon(R.drawable.elysium_ilha).setContentTitle("Descanso acabou").setContentText(texto).setAutoCancel(true).setContentIntent(abrir)
      .setCategory(Notification.CATEGORY_ALARM)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) b.setTimeoutAfter(5 * 60_000)
    runCatching { nm.notify(NUMERO, b.build()) }
  }

  /** Voltou para o treino ou começou outro descanso: o aviso antigo sai. */
  fun limparAviso(c: Context) = c.getSystemService(NotificationManager::class.java).cancel(NUMERO)
}

/** O alarme do fim do descanso. */
class SinalReceptor : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    val dados = i.getStringExtra("dados") ?: return
    val app = c.applicationContext
    val fim = goAsync()
    val acordado = app.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "elysium:descanso")
    acordado.acquire(9_000)
    Thread {
      try { Sinal.acabouODescanso(app, JSONObject(dados)) } catch (_: Exception) { /* dados de uma versão antiga */ } finally {
        runCatching { if (acordado.isHeld) acordado.release() }
        fim.finish()
      }
    }.start()
  }
}
