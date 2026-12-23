import type { Conexao } from './rpc';

const ORDEM: Record<Conexao['estado'], number> = { parado: 0, ok: 1, desligado: 2 };

/** O que parou primeiro; depois o que funciona; por último o que nunca foi ligado. Pura. */
export const ordenarConexoes = (itens: Conexao[]): Conexao[] => [...itens].sort((a, b) => ORDEM[a.estado] - ORDEM[b.estado]);

/** "Funcionando", "Desligado" ou "Parado desde 14:10" (outro dia: "Parado desde 22/12"). Pura. */
export function textoDoEstado(c: Pick<Conexao, 'estado' | 'desde'>, agora = Date.now()): string {
  if (c.estado === 'ok') return 'Funcionando';
  if (c.estado === 'desligado') return 'Desligado';
  if (!c.desde) return 'Parado';
  const d = new Date(c.desde), dois = (n: number) => String(n).padStart(2, '0');
  const hoje = new Date(agora).toDateString() === d.toDateString();
  return `Parado desde ${hoje ? `${dois(d.getHours())}:${dois(d.getMinutes())}` : `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`}`;
}
