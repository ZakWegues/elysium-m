package expo.modules.audioaovivo

import android.annotation.SuppressLint
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.util.Base64
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Uma conversa ao vivo. Fluxo do Gemini Live (BidiGenerateContent):
 * setup → setupComplete → áudio do microfone em pedaços de 100 ms (realtimeInput) → o servidor
 * manda o áudio da resposta (inlineData PCM 24 kHz), a transcrição dos dois lados e
 * `interrupted` quando ele fala por cima (aí a fila do alto-falante é descartada na hora).
 *
 * O microfone é o de chamada (VOICE_COMMUNICATION) com cancelamento de eco: a Ely falando no
 * alto-falante não conta como ele falando.
 */
class Sessao(
  private val audio: AudioManager,
  private val chave: String,
  private val modelo: String,
  private val sistema: String,
  private val voz: String,
  private val aoEstado: (String, String) -> Unit,
  private val aoFalar: (String, String, Boolean) -> Unit,
) {
  @Volatile var mudo = false
  @Volatile private var ativa = false
  private var ws: WebSocket? = null
  private var mic: AudioRecord? = null
  private var alto: AudioTrack? = null
  private var threadMic: Thread? = null
  private var modoAntes = AudioManager.MODE_NORMAL
  private var vivaVozAntes = false
  private val cliente = OkHttpClient.Builder().readTimeout(0, TimeUnit.MILLISECONDS).pingInterval(20, TimeUnit.SECONDS).build()

  fun iniciar() {
    ativa = true
    aoEstado("conectando", "")
    val url = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=$chave"
    ws = cliente.newWebSocket(Request.Builder().url(url).build(), object : WebSocketListener() {
      override fun onOpen(webSocket: WebSocket, response: Response) { webSocket.send(setup()) }
      override fun onMessage(webSocket: WebSocket, text: String) { receber(text) }
      override fun onMessage(webSocket: WebSocket, bytes: ByteString) { receber(bytes.utf8()) }
      override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
        if (ativa) aoEstado("erro", response?.code?.let { "HTTP $it" } ?: (t.message ?: "falhou"))
        parar()
      }
      override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
        if (ativa) aoEstado(if (code == 1000) "fim" else "erro", reason.take(200))
        parar()
      }
    })
  }

  private fun setup(): String {
    val s = JSONObject()
      .put("model", "models/$modelo")
      .put("generationConfig", JSONObject()
        .put("responseModalities", JSONArray().put("AUDIO"))
        .put("speechConfig", JSONObject().put("voiceConfig", JSONObject().put("prebuiltVoiceConfig", JSONObject().put("voiceName", voz)))))
      .put("systemInstruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", sistema))))
      .put("tools", JSONArray().put(JSONObject().put("googleSearch", JSONObject())))
      .put("inputAudioTranscription", JSONObject())
      .put("outputAudioTranscription", JSONObject())
    return JSONObject().put("setup", s).toString()
  }

  private var falando = false
  private val ouvido = StringBuilder()
  private val dito = StringBuilder()

  private fun receber(texto: String) {
    val j = try { JSONObject(texto) } catch (_: Exception) { return }
    if (j.has("setupComplete")) { ligarAudio(); aoEstado("ouvindo", ""); return }
    if (j.has("goAway")) { aoEstado("fim", "o Gemini encerrou a sessão"); parar(); return }
    val sc = j.optJSONObject("serverContent") ?: return
    sc.optJSONObject("inputTranscription")?.optString("text")?.let { if (it.isNotEmpty()) { ouvido.append(it); aoFalar("eu", ouvido.toString(), false) } }
    sc.optJSONObject("outputTranscription")?.optString("text")?.let { if (it.isNotEmpty()) { dito.append(it); aoFalar("ely", dito.toString(), false) } }
    if (sc.optBoolean("interrupted")) { alto?.pause(); alto?.flush(); alto?.play(); falando = false; aoEstado("ouvindo", "interrompida") }
    val partes = sc.optJSONObject("modelTurn")?.optJSONArray("parts")
    if (partes != null) {
      if (ouvido.isNotEmpty()) { aoFalar("eu", ouvido.toString(), true); ouvido.setLength(0) }
      for (i in 0 until partes.length()) {
        val dados = partes.optJSONObject(i)?.optJSONObject("inlineData")?.optString("data") ?: continue
        if (dados.isEmpty()) continue
        val pcm = Base64.decode(dados, Base64.DEFAULT)
        if (!falando) { falando = true; aoEstado("falando", "") }
        alto?.write(pcm, 0, pcm.size)
      }
    }
    if (sc.optBoolean("turnComplete")) {
      if (ouvido.isNotEmpty()) { aoFalar("eu", ouvido.toString(), true); ouvido.setLength(0) }
      if (dito.isNotEmpty()) { aoFalar("ely", dito.toString(), true); dito.setLength(0) }
      falando = false
      aoEstado("ouvindo", "")
    }
  }

  @SuppressLint("MissingPermission")
  private fun ligarAudio() {
    modoAntes = audio.mode
    @Suppress("DEPRECATION")
    vivaVozAntes = audio.isSpeakerphoneOn
    audio.mode = AudioManager.MODE_IN_COMMUNICATION
    @Suppress("DEPRECATION")
    audio.isSpeakerphoneOn = true

    val tamSaida = AudioTrack.getMinBufferSize(24_000, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
    alto = AudioTrack.Builder()
      .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
      .setAudioFormat(AudioFormat.Builder().setSampleRate(24_000).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
      .setBufferSizeInBytes(maxOf(tamSaida, 24_000 * 2))
      .setTransferMode(AudioTrack.MODE_STREAM)
      .build().also { it.play() }

    val tamEntrada = maxOf(AudioRecord.getMinBufferSize(16_000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), 3200 * 2)
    val r = AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, 16_000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, tamEntrada)
    if (AcousticEchoCanceler.isAvailable()) AcousticEchoCanceler.create(r.audioSessionId)?.enabled = true
    if (NoiseSuppressor.isAvailable()) NoiseSuppressor.create(r.audioSessionId)?.enabled = true
    mic = r
    r.startRecording()
    threadMic = Thread {
      val bloco = ByteArray(3200) // 100 ms a 16 kHz, 16 bits
      while (ativa) {
        val n = r.read(bloco, 0, bloco.size)
        if (n <= 0 || mudo) continue
        val b64 = Base64.encodeToString(bloco, 0, n, Base64.NO_WRAP)
        ws?.send("{\"realtimeInput\":{\"audio\":{\"data\":\"$b64\",\"mimeType\":\"audio/pcm;rate=16000\"}}}")
      }
    }.also { it.start() }
  }

  @Synchronized fun parar() {
    if (!ativa) return
    ativa = false
    try { ws?.close(1000, "tchau") } catch (_: Exception) {}
    ws = null
    try { mic?.stop() } catch (_: Exception) {}
    try { threadMic?.join(300) } catch (_: Exception) {}
    threadMic = null
    mic?.release(); mic = null
    try { alto?.stop() } catch (_: Exception) {}
    alto?.release(); alto = null
    audio.mode = modoAntes
    @Suppress("DEPRECATION")
    audio.isSpeakerphoneOn = vivaVozAntes
    aoEstado("fim", "")
  }
}
