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
import android.os.Handler
import android.os.Looper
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
 *
 * 13/12 (o dono: "o modo ao vivo parou de funcionar"):
 *  - **retomada**: o servidor manda `sessionResumptionUpdate` com um handle; com `goAway` (a conexão
 *    vai fechar, ~10 min) ou uma queda que ninguém pediu, reconecta sozinho com o handle (até 3
 *    vezes seguidas, com espera crescente) e a conversa continua de onde estava;
 *  - `contextWindowCompression` (janela deslizante): sessão longa não estoura o contexto;
 *  - sem o `pingInterval` do OkHttp (o ping sem pong derrubava a sessão com "sent ping but didn't
 *    receive pong");
 *  - o motivo da queda vai legível para o JS ("a chave foi recusada", "cota do Gemini"…);
 *  - setup recusado com a busca do Google ligada: tenta de novo uma vez sem ela;
 *  - **pausar**: para de mandar o microfone e silencia a Ely sem fechar a sessão.
 *
 * 22/12 (o dono: "não tá deixando eu pedir para escrever alguma coisa no meu PC"): com `ferramentas`
 * (as declarações que o PC manda), a sessão pede ações por `toolCall`. Aqui só passa adiante: o JS
 * roda no PC e devolve a mensagem pronta por `mandar`.
 */
class Sessao(
  private val audio: AudioManager,
  private val chave: String,
  private val modelo: String,
  private val sistema: String,
  private val voz: String,
  /** As declarações das ferramentas do PC em JSON; vazio = sem PC, com a busca do Google. */
  private val ferramentas: String,
  private val aoEstado: (String, String) -> Unit,
  private val aoFalar: (String, String, Boolean) -> Unit,
  private val aoPedir: (String) -> Unit,
) {
  @Volatile var mudo = false
  @Volatile var pausada = false
    private set
  @Volatile private var ativa = false
  @Volatile private var pronta = false
  private var ws: WebSocket? = null
  private var mic: AudioRecord? = null
  private var alto: AudioTrack? = null
  private var threadMic: Thread? = null
  private var modoAntes = AudioManager.MODE_NORMAL
  private var vivaVozAntes = false
  private var audioLigado = false
  private var handle: String? = null
  private var tentativas = 0
  private var comBusca = true
  private val principal = Handler(Looper.getMainLooper())
  private val cliente = OkHttpClient.Builder().readTimeout(0, TimeUnit.MILLISECONDS).build()

  fun iniciar() {
    ativa = true
    aoEstado("conectando", "")
    conectar()
  }

  /**
   * 13/12 noite (o dono: "quando eu clico ele fica falando que está ligando, e só se eu pausar e
   * despausar ele funciona"): sem `setupComplete` em 9 s, a conexão é refeita sozinha — a 1ª vez sem a
   * busca do Google (o setup com ferramenta às vezes não volta), a 2ª igual; na 3ª, o motivo.
   */
  private var tentativasDeSetup = 0
  private val semSetup = Runnable {
    if (!ativa || pronta) return@Runnable
    tentativasDeSetup++
    val velho = ws
    ws = null
    try { velho?.cancel() } catch (_: Exception) {}
    if (tentativasDeSetup >= 3) { aoEstado("erro", "o Gemini não respondeu ao ligar (3 tentativas)"); parar(); return@Runnable }
    if (tentativasDeSetup == 1) comBusca = false
    aoEstado("retomando", "")
    conectar()
  }

  private fun conectar() {
    pronta = false
    principal.removeCallbacks(semSetup)
    principal.postDelayed(semSetup, 9_000)
    val url = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=$chave"
    val atual = cliente.newWebSocket(Request.Builder().url(url).build(), object : WebSocketListener() {
      override fun onOpen(webSocket: WebSocket, response: Response) { webSocket.send(setup()) }
      override fun onMessage(webSocket: WebSocket, text: String) { if (webSocket === ws) receber(text) }
      override fun onMessage(webSocket: WebSocket, bytes: ByteString) { if (webSocket === ws) receber(bytes.utf8()) }
      override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
        if (webSocket !== ws) return
        caiu(response?.code ?: 0, t.message ?: "falhou")
      }
      override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
        if (webSocket !== ws) return
        if (code == 1000 && !ativa) return
        caiu(code, reason)
      }
    })
    ws = atual
  }

  /** A conexão caiu sem ele pedir: retoma, tenta sem a busca ou desiste com o motivo. */
  private fun caiu(codigo: Int, motivo: String) {
    if (!ativa) return
    val antesDoSetup = !pronta
    ws = null
    // Setup recusado (1007 = pedido inválido) com a busca ligada: tenta uma vez sem ela.
    if (antesDoSetup && comBusca && (codigo == 1007 || codigo == 1008) && handle == null) {
      comBusca = false
      principal.postDelayed({ if (ativa) conectar() }, 300)
      return
    }
    val recusa = codigo == 401 || codigo == 403 || codigo == 1008 && Regex("key|api", RegexOption.IGNORE_CASE).containsMatchIn(motivo)
    if (!recusa && handle != null && tentativas < 3) {
      tentativas++
      aoEstado("retomando", "")
      principal.postDelayed({ if (ativa) conectar() }, 400L * tentativas)
      return
    }
    aoEstado("erro", motivoLegivel(codigo, motivo))
    parar()
  }

  private fun setup(): String {
    val s = JSONObject()
      .put("model", "models/$modelo")
      .put("generationConfig", JSONObject()
        .put("responseModalities", JSONArray().put("AUDIO"))
        .put("speechConfig", JSONObject().put("voiceConfig", JSONObject().put("prebuiltVoiceConfig", JSONObject().put("voiceName", voz)))))
      .put("systemInstruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", sistema))))
      .put("inputAudioTranscription", JSONObject())
      .put("outputAudioTranscription", JSONObject())
      .put("sessionResumption", JSONObject().apply { handle?.let { put("handle", it) } })
      .put("contextWindowCompression", JSONObject().put("slidingWindow", JSONObject()))
    val doPc = runCatching { JSONArray(ferramentas) }.getOrNull()?.takeIf { it.length() > 0 }
    if (doPc != null) s.put("tools", JSONArray().put(JSONObject().put("functionDeclarations", doPc)))
    else if (comBusca) s.put("tools", JSONArray().put(JSONObject().put("googleSearch", JSONObject())))
    return JSONObject().put("setup", s).toString()
  }

  private var falando = false
  private val ouvido = StringBuilder()
  private val dito = StringBuilder()

  private fun receber(texto: String) {
    val j = try { JSONObject(texto) } catch (_: Exception) { return }
    if (j.has("setupComplete")) {
      principal.removeCallbacks(semSetup)
      pronta = true
      tentativas = 0
      tentativasDeSetup = 0
      // O estado sai ANTES de ligar o áudio, e o áudio liga fora da linha do socket: ligar o modo de
      // chamada/o microfone pode demorar no aparelho e não pode segurar as mensagens nem o "Ouvindo".
      aoEstado(if (pausada) "pausado" else "ouvindo", "")
      if (!audioLigado) {
        audioLigado = true
        Thread {
          try { ligarAudio() } catch (e: Exception) {
            aoEstado("erro", "o microfone não abriu (${e.message ?: e.javaClass.simpleName})"); parar()
          }
        }.start()
      }
      return
    }
    j.optJSONObject("sessionResumptionUpdate")?.let { u ->
      if (u.optBoolean("resumable", true)) u.optString("newHandle").takeIf { it.isNotEmpty() }?.let { handle = it }
    }
    if (j.has("goAway")) {
      // A conexão vai fechar: troca por uma nova com o handle, sem ele perceber.
      val velho = ws
      if (handle != null) {
        aoEstado("retomando", "")
        conectar()
        try { velho?.close(1000, "trocando") } catch (_: Exception) {}
      }
      return
    }
    j.optJSONObject("toolCall")?.optJSONArray("functionCalls")?.let { pedidos ->
      // A fala dele sai antes do pedido: é por ela que o PC decide o que pode.
      if (ouvido.isNotEmpty()) { aoFalar("eu", ouvido.toString(), true); ouvido.setLength(0) }
      aoPedir(pedidos.toString())
      return
    }
    val sc = j.optJSONObject("serverContent") ?: return
    sc.optJSONObject("inputTranscription")?.optString("text")?.let { if (it.isNotEmpty()) { ouvido.append(it); aoFalar("eu", ouvido.toString(), false) } }
    sc.optJSONObject("outputTranscription")?.optString("text")?.let { if (it.isNotEmpty()) { dito.append(it); aoFalar("ely", dito.toString(), false) } }
    if (sc.optBoolean("interrupted")) { alto?.pause(); alto?.flush(); if (!pausada) alto?.play(); falando = false; aoEstado("ouvindo", "interrompida") }
    val partes = sc.optJSONObject("modelTurn")?.optJSONArray("parts")
    if (partes != null) {
      if (ouvido.isNotEmpty()) { aoFalar("eu", ouvido.toString(), true); ouvido.setLength(0) }
      for (i in 0 until partes.length()) {
        val dados = partes.optJSONObject(i)?.optJSONObject("inlineData")?.optString("data") ?: continue
        if (dados.isEmpty() || pausada) continue
        val pcm = Base64.decode(dados, Base64.DEFAULT)
        if (!falando) { falando = true; aoEstado("falando", "") }
        alto?.write(pcm, 0, pcm.size)
      }
    }
    if (sc.optBoolean("turnComplete")) {
      if (ouvido.isNotEmpty()) { aoFalar("eu", ouvido.toString(), true); ouvido.setLength(0) }
      if (dito.isNotEmpty()) { aoFalar("ely", dito.toString(), true); dito.setLength(0) }
      falando = false
      if (!pausada) aoEstado("ouvindo", "")
    }
  }

  /** Uma mensagem pronta do JS (a resposta de uma ferramenta ou um recado). */
  fun mandar(json: String): Boolean = pronta && ws?.send(json) == true

  /** Pausar: o microfone para de mandar e a Ely para de falar; a sessão continua aberta. */
  fun pausar(p: Boolean) {
    if (pausada == p) return
    pausada = p
    if (p) { alto?.pause(); alto?.flush(); falando = false; aoEstado("pausado", "") }
    else { alto?.play(); aoEstado("ouvindo", "") }
  }

  @SuppressLint("MissingPermission")
  private fun ligarAudio() {
    if (!ativa) return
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
        // Durante a troca de conexão (retomada) o pedaço é jogado fora: ws é null ou ainda sem setup.
        if (n <= 0 || mudo || pausada || !pronta) continue
        val b64 = Base64.encodeToString(bloco, 0, n, Base64.NO_WRAP)
        ws?.send("{\"realtimeInput\":{\"audio\":{\"data\":\"$b64\",\"mimeType\":\"audio/pcm;rate=16000\"}}}")
      }
    }.also { it.start() }
  }

  @Synchronized fun parar() {
    if (!ativa) return
    ativa = false
    principal.removeCallbacksAndMessages(null)
    try { ws?.close(1000, "tchau") } catch (_: Exception) {}
    ws = null
    try { mic?.stop() } catch (_: Exception) {}
    try { threadMic?.join(300) } catch (_: Exception) {}
    threadMic = null
    mic?.release(); mic = null
    try { alto?.stop() } catch (_: Exception) {}
    alto?.release(); alto = null
    if (audioLigado) {
      audio.mode = modoAntes
      @Suppress("DEPRECATION")
      audio.isSpeakerphoneOn = vivaVozAntes
    }
    aoEstado("fim", "")
  }

  companion object {
    /** O motivo em português. Pura (testada no JS pela mesma tabela). */
    fun motivoLegivel(codigo: Int, motivo: String): String {
      val m = motivo.lowercase()
      return when {
        codigo == 401 || codigo == 403 || "api key" in m || "permission" in m -> "a chave do Gemini foi recusada"
        codigo == 429 || "quota" in m || "resource exhausted" in m || "rate" in m -> "a cota grátis do Gemini acabou por agora"
        codigo == 404 || "not found" in m -> "o modelo ao vivo mudou de nome"
        codigo == 1007 -> "o Gemini recusou a configuração (${motivo.take(80)})"
        "unable to resolve" in m || "failed to connect" in m || "timeout" in m || "connection" in m -> "sem internet no celular"
        else -> "${if (codigo > 0) "$codigo " else ""}${motivo.take(80)}".trim()
      }
    }
  }
}
