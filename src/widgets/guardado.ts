/**
 * 02/12 (o dono: "o widget Hoje é transparente, só apareceu uma vez"): com o app fechado o widget é
 * montado numa tarefa em segundo plano com 30 s no total; partida a frio + consultas ao PC passavam
 * disso, e o último desenho bom morava só na memória — sobrava o widget vazio. Agora os DADOS do
 * último desenho bom ficam guardados no aparelho e o widget se desenha com eles na hora, antes de
 * buscar o novo. Aqui, a parte pura.
 */

/** Os widgets que leem o PC (a Ely não lê nada: desenha na hora sempre). */
export const COM_DADOS = ['Estado', 'Hoje', 'Clima'] as const;

export function chaveDosDados(nome: string): string {
  return `widget:dados:${nome}`;
}

/** Desenha o guardado antes do fresco? Só para quem lê o PC e quando há algo guardado de verdade. */
export function desenharGuardadoAntes(nome: string, guardado: string | null): boolean {
  if (!(COM_DADOS as readonly string[]).includes(nome) || !guardado) return false;
  try { const d = JSON.parse(guardado) as { online?: unknown }; return typeof d === 'object' && d !== null && d.online === true; }
  catch { return false; }
}

/** Uma linha curta para o log do PC: nome, tamanho, fase e tempo. Sem conteúdo nenhum. */
export function linhaDeDiagnostico(nome: string, colunas: number, linhas: number, fase: string, ms?: number): string {
  return `${nome} ${colunas}x${linhas} ${fase}${ms !== undefined ? ` ${ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`}` : ''}`.slice(0, 200);
}
