/**
 * 26/12 — o caderno de erros: a questão errada volta até ele acertar em dias diferentes. Pura e igual
 * nos dois (vai para o PC por scripts/copiar-do-celular.mjs).
 *
 * Cada questão guarda as respostas com a hora, e a situação é refeita a partir delas. Por isso tanto
 * faz a ordem em que o celular e o PC se juntam, e a mesma resposta mandada de novo não conta em dobro.
 */

/** [quando, 1 se acertou]. */
export type RespostaNoCaderno = [em: number, certa: 0 | 1];
export const ACERTOS_PARA_SAIR = 2;
const MAX_RESPOSTAS = 12;

const diaDe = (em: number): string => { const x = new Date(em); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

export function somarResposta(r: RespostaNoCaderno[] | undefined, em: number, certa: boolean): RespostaNoCaderno[] {
  const antes = r ?? [];
  if (antes.some((x) => x[0] === em)) return antes;
  return [...antes, [em, certa ? 1 : 0] as RespostaNoCaderno].sort((a, b) => a[0] - b[0]).slice(-MAX_RESPOSTAS);
}

/** `acertos`: em quantos dias acertou depois do último erro. `hoje`: dá para refazer agora (quem acertou hoje espera amanhã). */
export function situacao(r: RespostaNoCaderno[] | undefined, agora = Date.now()): { acertos: number; saiu: boolean; hoje: boolean } {
  const dias = new Set<string>();
  for (const [em, certa] of r ?? []) { if (certa) dias.add(diaDe(em)); else dias.clear(); }
  const saiu = dias.size >= ACERTOS_PARA_SAIR;
  return { acertos: dias.size, saiu, hoje: !saiu && !dias.has(diaDe(agora)) };
}

type NoCaderno = { r?: RespostaNoCaderno[] };
export const noCaderno = <T extends NoCaderno>(erros: readonly T[]): T[] => erros.filter((e) => !situacao(e.r).saiu);
export const errosDeHoje = <T extends NoCaderno>(erros: readonly T[], agora = Date.now()): T[] => erros.filter((e) => situacao(e.r, agora).hoje);
