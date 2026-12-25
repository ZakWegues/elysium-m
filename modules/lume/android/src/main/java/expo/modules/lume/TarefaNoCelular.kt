package expo.modules.lume

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import expo.modules.confianca.LigacaoAoPc
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Uma tarefa do Lume nos apps do celular: pede ao PC (`lume.celular`), faz cada ordem com o
 * `LumeAcesso` e devolve o que aconteceu, até vir o fim. Uma por vez, em fio próprio.
 */
internal object TarefaNoCelular {
  @Volatile var rodando = false
    private set
  private val principal = Handler(Looper.getMainLooper())

  /** Começa (chamar fora da linha principal). "ok", "conversa" (quem responde é a Ely) ou o texto do erro. */
  fun comecar(c: Context, pedido: String, quem: String? = null): String {
    val mao = LumeAcesso.atual ?: return "Ligue a permissão do Lume nos apps, em Ajustes, Lume."
    if (rodando) return "Estou no meio de outra tarefa."
    val todos = Config.enderecos(c); val token = Config.token(c)
    if (todos.isEmpty() || token.isEmpty()) return "Pareie o celular com o PC primeiro."
    // Daqui vêm ordens de tocar na tela e vão fotos dela: por http, quem está no Wi-Fi veria e mandaria.
    val enderecos = todos.filter(LigacaoAoPc::protegida)
    if (enderecos.isEmpty()) return "Só mexo nos apps com a conexão segura. Atualize o ELYSIUM do PC e abra este app perto dele uma vez."
    val (r, base) = Rede.rpc(enderecos, token, "lume.celular", JSONObject().put("comecar", pedido).put("decidir", true), quem = quem) ?: return "Não consegui falar com o PC. Quem pensa é ele, então precisa estar ligado e com o ELYSIUM atualizado."
    if (r.has("erro")) return r.optString("erro")
    if (!r.optBoolean("lume", true)) return "conversa"
    val id = r.optString("id"); if (id.isEmpty()) return "O ELYSIUM do PC precisa ser atualizado."
    mao.limpar()
    rodando = true
    Thread({ laco(mao, enderecos, token, id, base) }, "lume-celular").start()
    return "ok"
  }

  /** O que é só desta tarefa: a próxima pode começar com a pílula desta ainda na tela. */
  private class Andamento {
    @Volatile var camada: CamadaDoLume? = null
    @Volatile var acabou = false
    @Volatile var parando: Thread? = null
    /** Quem parou: botao, toque, tela, permissao ou rede. Vai ao PC, sem nada do que estava na tela. */
    @Volatile var motivo: String? = null
  }

  /** Quanto o fim fica na tela: o que deu errado ou é longo pede mais tempo de leitura. Pura. */
  internal fun tempoDoFim(texto: String, deuCerto: Boolean): Long = if (deuCerto && texto.length <= 80) 6_500 else 12_000

  private fun laco(mao: LumeAcesso, enderecos: List<String>, token: String, id: String, primeira: String) {
    val a = Andamento(); var base = primeira
    fun ao(metodo: String, p: JSONObject) = Thread { Rede.rpc(enderecos, token, metodo, p, quem = base) }.apply { start() }
    fun parar(motivo: String?) {
      if (a.parando?.isAlive != true) a.parando = ao("lume.parar", JSONObject().put("id", id).put("motivo", motivo))
    }
    val pronta = CountDownLatch(1)
    principal.post {
      try {
        a.camada = mao.montar(
          aoParar = { if (a.acabou) mao.desmontar() else { mao.interromper("parado", "parar", "botao"); parar("botao") } },
          aoResponder = { ao("lume.responder", JSONObject().put("sim", it)) },
          aoDizer = { ao("lume.recado", JSONObject().put("texto", it)) },
        )
      } catch (_: Exception) {
        // Sem a pílula, `camada` fica vazia e a tarefa nem começa.
      } finally {
        pronta.countDown()
      }
    }
    var fim = ""; var deuCerto = false; var respostas = JSONArray(); val feitas = HashSet<Int>(); var ultimoContato = SystemClock.elapsedRealtime()
    try {
      // Sem o Parar à vista, não mexe em nada.
      pronta.await(4, TimeUnit.SECONDS)
      if (a.camada == null) { fim = "Não consegui mostrar o botão Parar, então nem comecei. Tente de novo."; parar(null) }
      while (fim.isEmpty()) {
        mao.paradaDeFora?.let { parar(it) }
        val v = Rede.rpc(enderecos, token, "lume.celular", JSONObject().put("id", id).put("respostas", respostas).put("motivo", a.motivo), prazoMs = 20_000, quem = base, manter = true)
        if (v == null) {
          // A rede piscou: as respostas continuam guardadas e vão na próxima.
          if (a.parando != null) { fim = "Parei."; break }
          if (SystemClock.elapsedRealtime() - ultimoContato > 25_000) { fim = "Perdi o contato com o PC, então parei."; parar("rede"); break }
          Thread.sleep(700); continue
        }
        base = v.second; ultimoContato = SystemClock.elapsedRealtime(); respostas = JSONArray()
        val e = v.first.optJSONObject("estado") ?: JSONObject()
        principal.post { if (!a.acabou) a.camada?.mostrar(e.optString("agora"), e.optString("pergunta"), e.optString("confirma")) }
        v.first.optJSONObject("fim")?.let { fim = it.optString("texto").ifEmpty { "Pronto." }; deuCerto = it.optString("fim") == "feito" }
        val cmds = v.first.optJSONArray("cmds") ?: JSONArray()
        for (i in 0 until cmds.length()) {
          val o = cmds.getJSONObject(i); val n = o.getInt("n")
          if (!feitas.add(n)) continue
          val r = JSONObject().put("n", n)
          try { r.put("ok", mao.fazer(o.getString("cmd"), o.optJSONObject("dados") ?: JSONObject())) }
          catch (x: LumeAcesso.Falha) { r.put("erro", x.message); x.parado?.let { r.put("parado", it) }; x.motivo?.let { a.motivo = it } }
          catch (x: Exception) { r.put("erro", x.message ?: "falhou no celular") }
          respostas.put(r)
        }
      }
    } catch (x: Exception) {
      fim = "Parei: ${x.message ?: "algo falhou no celular"}"
    } finally {
      a.acabou = true
      principal.post { a.camada?.terminar(fim) }
      // A pílula já pode ser a de outra tarefa: só tira a desta.
      principal.postDelayed({ if (mao.camada === a.camada) mao.desmontar() }, tempoDoFim(fim, deuCerto))
      // Um Parar ainda em viagem chegaria ao PC no meio da próxima tarefa e pararia ela.
      runCatching { a.parando?.join(4_000) }
      rodando = false
    }
  }
}
