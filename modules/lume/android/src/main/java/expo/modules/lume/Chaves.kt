package expo.modules.lume

import java.text.Normalizer

/** Uma chave do celular: a ordem ("chave_wifi_1"), o que contar quando deu certo e a página de Configurações dela. */
internal data class Chave(val acao: String, val fala: String, val pagina: String, val nome: String)

/**
 * "Liga o Wi-Fi do celular", "acende a lanterna", "brilho em 40%" (02/01): entendido aqui mesmo, sem PC e sem IA.
 * Antes ia ao PC e voltava pela permissão de tocar na tela; faltando um dos dois, não acontecia nada. Pura.
 */
internal object Chaves {
  private class Regra(val nome: Regex, val chave: String, val fala: String, val pagina: String, /** um PC não tem: vale sem dizer "celular" */ val soAqui: Boolean = false)
  private val REGRAS = listOf(
    Regra(Regex("modo aviao"), "aviao", "o modo avião", "AIRPLANE_MODE", true),
    Regra(Regex("dados(?: moveis)?|internet movel|4g|5g"), "dados", "os dados móveis", "NETWORK_OPERATOR", true),
    Regra(Regex("nfc"), "nfc", "o NFC", "NFC", true),
    Regra(Regex("rotacao(?: automatica)?(?: da tela)?|giro automatico"), "giro", "a rotação automática", "DISPLAY", true),
    Regra(Regex("wi-?fi|internet do wi-?fi"), "wifi", "o Wi-Fi", "WIFI"),
    Regra(Regex("bluetooth|blutooth|blutuf"), "bluetooth", "o Bluetooth", "BLUETOOTH"),
    Regra(Regex("localizacao|gps"), "local", "a localização", "LOCATION_SOURCE"),
    Regra(Regex("(?:modo |tema )?(?:escuro|noturno)"), "escuro", "o modo escuro", "DISPLAY"),
    Regra(Regex("(?:modo )?(?:de )?economia(?: de (?:bateria|energia))?"), "economia", "a economia de bateria", "BATTERY_SAVER"),
    Regra(Regex("(?:modo )?nao (?:perturbe|incomode)"), "silencio", "o Não perturbe", "ZEN_MODE"),
  )
  private val NORMAL = Regex("[\\u0300-\\u036f]")
  private val DAQUI = Regex("\\b(?:aqui )?(?:no|do|pelo|neste|nesse|deste|desse) (?:meu )?(?:celular|telefone|aparelho)\\b")
  private val DO_PC = Regex("\\b(?:pc|computador|notebook)\\b")
  private val VIA = Regex("\\b(?:via|pelo|com|usa|use|usando)(?: o)? (?:sh?|x)i[mn]?[zs]u[kc][uo]\\b")
  private val RODEIO = Regex("^(?:(?:lume|ely|ei|o|oi|agora|ai|por favor|pode|mano|cara|entao|tem como|voce pode|vc pode|consegue|da pra|eu quero que voce|quero que voce)[, ]+)+")
  /** "Coloca o celular no modo avião": o aparelho no meio da frase não muda o pedido. */
  private val APARELHO = Regex("^(\\w+) (?:o )?(?:meu )?(?:celular|telefone) (?=(?:no|em|do) )")
  private val RABO = Regex("(?:[, ]+(?:ai|agora|por favor|pra mim|para mim|mano|cara))+$")
  private val LIGA = Regex("(?:lig|ativ|habilit|acend|coloc|bot|deix|poe|ponh)\\w*(?: (?:no|em|n?[oa]s?))? (.+)")
  private val DESLIGA = Regex("(?:deslig|desativ|desabilit|apag|tir|sai)\\w*(?: (?:d?[oa]s?))? (.+)")
  private val BRILHO = Regex("(?:(?:bot|coloc|deix|poe|ponh|mud)\\w* )?(?:o )?brilho (?:da tela )?(?:no|na|em|a|pra|para) (maximo|talo|minimo|metade|\\d{1,3})(?: ?%| por cento)?")
  private val VOLUME = Regex("(?:(?:bot|coloc|deix|poe|ponh|mud)\\w* )?(?:o )?(?:volume|som) (?:no|na|em|a|pra|para) (maximo|talo|ultimo|metade|\\d{1,3})(?: ?%| por cento)?")

  private val TIMER = Regex("(?:\\w+ )?(?:um |o )?(?:timer|temporizador|cronometro) (?:de |pra |para |por |em )?(\\d{1,3}|uma?|meia) ?(seg|min|hora)\\w*( meia)?")
  private val ALARME = Regex("(?:(?:(?:bot|coloc|marc|cri|lig|poe|ponh)\\w* )?(?:um |o )?(?:alarme|despertador) (?:pras? |para |as |das )(?:as )?|(?:me )?acord\\w* (?:as |pras ))(\\d{1,2})(?:[:h](\\d{2}))?(?: ?h(?:oras?)?)?(?: (?:da |de )?(manha|tarde|noite|madrugada))?")
  /** "Timer de 10 minutos", "me acorda às 7:30": no Relógio do aparelho. */
  private fun relogio(p: String): Chave? {
    TIMER.matchEntire(p)?.let {
      val (q, u, meia) = it.destructured
      val n = (if (q.startsWith("u")) 1.0 else if (q == "meia") 0.5 else q.toDouble()) + (if (meia.isNotEmpty()) 0.5 else 0.0)
      val s = Math.round(n * (if (u == "hora") 3600 else if (u == "min") 60 else 1)).toInt()
      return if (s in 1..86_400) Chave("timer_$s", "Timer ligado: ${if (s % 60 == 0) "${s / 60} min" else "$s s"}.", "", "o timer") else null
    }
    val (hora, minuto, parte) = (ALARME.matchEntire(p) ?: return null).destructured
    val m = minuto.ifEmpty { "0" }.toInt(); var h = hora.toInt(); if (parte in listOf("tarde", "noite") && h < 12) h += 12
    return if (h < 24 && m < 60) Chave("alarme_%02d%02d".format(h, m), "Alarme marcado para %d:%02d.".format(h, m), "", "o alarme") else null
  }

  private fun norm(t: String) = Normalizer.normalize(t, Normalizer.Form.NFD).replace(NORMAL, "").lowercase().replace(Regex("\\s+"), " ").trim()
  private fun quanto(t: String, menor: Int) = when (t) { "maximo", "talo", "ultimo" -> 100; "metade" -> 50; "minimo" -> menor; else -> t.toInt().coerceIn(menor, 100) }

  /** "Abre o YouTube": o nome do app, se o pedido é só isso e é deste celular. Quem confere se existe é `Apps.exato`. */
  fun app(pedido: String, aqui: Boolean): String {
    val t = norm(pedido); if (t.length > 60 || DO_PC.containsMatchIn(t) || !(aqui || DAQUI.containsMatchIn(t))) return ""
    return Regex("(?:abr|inici)\\w* (?:o |a )?(?:app |aplicativo )?(?:do |da )?([a-z0-9][a-z0-9 .+&!-]{1,30})").matchEntire(t.replace(DAQUI, " ").replace(Regex("[.!?]+$"), "").replace(Regex("\\s+"), " ").trim().replace(RODEIO, "").replace(RABO, "").trim())?.groupValues?.get(1).orEmpty()
  }

  /** As chaves pedidas, na ordem. Vazio: é outra coisa, ou não dá para saber se é deste celular. `aqui`: o Lume está no modo celular. */
  fun entender(pedido: String, aqui: Boolean = false): List<Chave> {
    var t = norm(pedido)
    if (t.length > 160 || DO_PC.containsMatchIn(t)) return emptyList()
    val meu = aqui || DAQUI.containsMatchIn(t) || VIA.containsMatchIn(t)
    t = t.replace(VIA, " ").replace(DAQUI, " ").replace(Regex("[.!?]+$"), "").replace(Regex("\\s+"), " ").trim().replace(RODEIO, "").replace(APARELHO, "$1 ").replace(RABO, "").trim()
    // "7 e meia" e "1 hora e meia" são uma coisa só, não dois pedidos.
    t = t.replace(Regex("(\\d) e meia\\b"), "$1:30").replace(Regex("(\\d) e (\\d{2})\\b"), "$1:$2").replace(Regex("(hora|min\\w*) e mei[ao]\\b"), "$1 meia")
    val partes = t.split(Regex(",? e (?:depois |tambem )?|, ")).map { it.trim().trimEnd(',') }.filter { it.isNotEmpty() }
    var verbo: Boolean? = null
    return partes.map { p ->
      // "Liga o Wi-Fi e o Bluetooth": o verbo vale para a lista toda.
      val c = uma(p, meu, null) ?: verbo?.let { uma(p.replace(Regex("^(?:o|a|os|as) "), ""), meu, it) } ?: return emptyList()
      if (c.acao.startsWith("chave_") && !c.acao.startsWith("chave_brilho")) verbo = c.acao.endsWith("_1")
      c
    }
  }
  private fun uma(p: String, meu: Boolean, verbo: Boolean?): Chave? {
    if (Regex("(?:lig|acend)\\w* (?:a )?(?:lanterna|luz do flash|flash)").matches(p)) return Chave("lanterna", "Liguei a lanterna.", "", "a lanterna")
    if (Regex("(?:deslig|apag)\\w* (?:a )?(?:lanterna|luz do flash|flash)").matches(p)) return Chave("sem_lanterna", "Desliguei a lanterna.", "", "a lanterna")
    if (meu) {
      relogio(p)?.let { return it }
      BRILHO.matchEntire(p)?.let { val n = quanto(it.groupValues[1], 1); return Chave("chave_brilho_$n", "Brilho em $n%.", "DISPLAY", "o brilho") }
      VOLUME.matchEntire(p)?.let { val n = quanto(it.groupValues[1], 0); return Chave("volume_$n", "Volume em $n%.", "", "o volume") }
      if (Regex("(?:aument|sob)\\w* (?:o )?(?:volume|som)").matches(p)) return Chave("volume_mais", "Aumentei o volume.", "", "o volume")
      if (Regex("(?:diminu|abaix|baix)\\w* (?:o )?(?:volume|som)").matches(p)) return Chave("volume_menos", "Abaixei o volume.", "", "o volume")
      if (Regex("(?:paus|par)\\w* (?:a |o )?(?:musica|video|audio|som|podcast)|paus\\w*").matches(p)) return Chave("midia_pausar", "Pausei.", "", "o que está tocando")
      if (Regex("(?:continu|solt|retom|desp)\\w* (?:a |o )?(?:musica|video|audio|podcast)").matches(p)) return Chave("midia_tocar", "Voltou a tocar.", "", "o que está tocando")
      if (Regex("(?:pass|pul)\\w* (?:a |essa |de )?musica|(?:(?:pass|pul|toc)\\w* (?:pra |para )?(?:a )?)?proxima musica").matches(p)) return Chave("midia_proxima", "Passei a música.", "", "a música")
      if (Regex("volt\\w* (?:a )?musica|musica anterior").matches(p)) return Chave("midia_anterior", "Voltei a música.", "", "a música")
    }
    val sim: Boolean; val alvo: String
    if (verbo != null) { sim = verbo; alvo = p }
    else {
      val d = DESLIGA.matchEntire(p); val l = if (d == null) LIGA.matchEntire(p) else null
      sim = l != null; alvo = (d ?: l ?: return null).groupValues[1]
    }
    val r = REGRAS.firstOrNull { it.nome.matches(alvo) && (meu || it.soAqui) } ?: return null
    return Chave("chave_${r.chave}_${if (sim) 1 else 0}", "${if (sim) "Liguei" else "Desliguei"} ${r.fala}.", r.pagina, r.fala)
  }
}
