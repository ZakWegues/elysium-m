/**
 * Pergunta sobre algo recente (20/12, o dono: "quando eu pergunto algo recente, ele me dá
 * informação antiga"). A Ely respondia de memória — e a memória do modelo para antes de hoje: o
 * "modelo mais recente da Anthropic" saía como Claude 3.7, e Opus 5.5 "só existe na sua cabeça".
 * Quando isto dá sim, a resposta sai SEMPRE com uma pesquisa de agora, não da memória.
 *
 * Cópia do `elysium/src/services/atualidade.ts` (a Ely do celular sozinho usa a mesma regra).
 * O texto é comparado sem acento: `\b` do JavaScript não conhece "última" nem "amanhã".
 */

const sem = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const RECENTE = /\b(ultim[oa]s?|mais recentes?|mais nov[oa]s?|recem|recentes?|recentemente|lanc(ad[oa]s?|ou|aram|amentos?|ar|a)|saiu|sairam|vai sair|acabou de|atual|atuais|atualmente|hoje em dia|esta semana|essa semana|este mes|esse mes|este ano|esse ano|ontem|noticias?|aconteceu|acontecendo|quem ganhou|placar|cotacao|estreia|estreou|ainda (e|existe|esta|funciona))\b/;
const ANO = /\b20[2-9]\d\b/;
/** Modelos de IA e as empresas: mudam todo mês, a memória do modelo sempre está atrás. */
const IA = /\b(gpt|chatgpt|openai|claude|anthropic|opus|sonnet|haiku|fable|gemini|llama|grok|deepseek|qwen|mistral|copilot)\b/;
/** "Não, tô falando do…", "e o X?": continua a pergunta anterior. */
const CONTINUA = /^(nao\b|e (o|a|os|as)\b|mas\b|(to|estou|tou) falando|quero dizer|digo\b|e sobre)/;

/** Pura. `anterior` é o pedido anterior dele, para a continuação. */
export function pedeAtualidade(texto: string, anterior = ""): boolean {
  const t = sem(texto);
  if (RECENTE.test(t) || ANO.test(t) || IA.test(t)) return true;
  return !!anterior && CONTINUA.test(t.trim()) && t.length < 160 && pedeAtualidade(anterior);
}

/** A pergunta que vai para a pesquisa (com a anterior, se for continuação). Pura. */
export function perguntaParaPesquisa(texto: string, anterior = ""): string {
  const t = sem(texto);
  const continua = !!anterior && !RECENTE.test(t) && !ANO.test(t) && CONTINUA.test(t.trim());
  return continua ? `${anterior}\n(Complemento: ${texto})` : texto;
}

/** O bloco do prompt com a pesquisa de agora — ou o aviso de que ela falhou. Pura. */
export function blocoDaPesquisa(achado: string | null): string {
  if (achado && achado.trim()) {
    return `\n\n[PESQUISA DE AGORA NA WEB — é a informação atual; use isto, não a sua memória, e não invente além disso]\n${achado.trim().slice(0, 6000)}`;
  }
  return "\n\n[PESQUISA DE AGORA] Tentei pesquisar e não consegui agora. Diga que não conseguiu confirmar o que há de mais recente; não responda de memória como se fosse atual e nunca diga que algo não existe.";
}
