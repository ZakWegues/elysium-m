import type { EstadoDoMare } from './rpc';

/** 30/12 — o botão do Maré na aba PC. `fase` é o que este celular pediu; o resto vem do PC. */
export type FaseDoMare = 'parado' | 'abrindo' | 'fechando';

/** A frase e a cor da bolinha. Puro. */
export function situacaoDoMare(e: EstadoDoMare, fase: FaseDoMare): { texto: string; cor: string } {
  if (fase === 'abrindo') return { texto: 'Abrindo no PC…', cor: '#FFD257' };
  if (fase === 'fechando') return { texto: 'Fechando no PC…', cor: '#FFD257' };
  return e.aberto ? { texto: 'Aberto no PC', cor: '#5BE08A' } : { texto: 'Fechado no PC', cor: '#FFFFFF80' };
}

/** Pergunta o estado até ele ficar como se quer, ou até acabar o tempo. O último estado volta sempre que houver. */
export async function esperarMare(perguntar: () => Promise<EstadoDoMare>, aberto: boolean, { vezes = 40, cada = 1500, seguir = () => true }: { vezes?: number; cada?: number; seguir?: () => boolean } = {}): Promise<EstadoDoMare | null> {
  let ultimo: EstadoDoMare | null = null;
  for (let i = 0; i < vezes && seguir(); i++) {
    // Uma pergunta que falha (a rede piscou) não encerra a espera.
    ultimo = await perguntar().catch(() => ultimo);
    if (ultimo?.aberto === aberto) return ultimo;
    await new Promise((r) => setTimeout(r, cada));
  }
  return ultimo;
}
