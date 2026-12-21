/**
 * 20/12 (sistema de design) — o jeito de escrever do app, num lugar só.
 *
 * · Verbo no botão, sempre o mesmo para a mesma coisa (abaixo). Nunca "OK" sozinho.
 * · Erro diz o que aconteceu e o que fazer: "Sem conexão com o PC. Tente de novo quando ele ligar."
 *   Nunca "Não deu", "Erro" ou "Algo quebrou".
 * · Rótulo curto; detalhe numa linha. Texto corrido só dentro de conteúdo (apostila, resumo).
 * · Confirmação de algo que não volta: pergunta com o verbo ("Descartar o treino?") e o botão
 *   com o mesmo verbo ("Descartar").
 */
export const VERBO = {
  comecar: 'Começar',
  continuar: 'Continuar',
  salvar: 'Salvar',
  salvo: 'Salvo',
  cancelar: 'Cancelar',
  descartar: 'Descartar',
  apagar: 'Apagar',
  desfazer: 'Desfazer',
  tentarDeNovo: 'Tentar de novo',
  terminar: 'Terminar',
  voltar: 'Voltar',
  ver: 'Ver',
} as const;

/** "Sem conexão com o PC" e o que fazer — o erro que mais aparece, escrito uma vez. */
export const SEM_PC = 'Sem conexão com o PC. Funciona de novo quando ele estiver ligado.';

/** Erro de uma ação: o que não aconteceu + o motivo, sem jargão. Pura. */
export function erroDe(acao: string, motivo?: string | null): string {
  const m = (motivo ?? '').trim();
  if (!m || /failed to fetch|network|timeout|abort/i.test(m)) return `Não consegui ${acao}. ${SEM_PC}`;
  return `Não consegui ${acao}: ${m.charAt(0).toLowerCase()}${m.slice(1)}`;
}
