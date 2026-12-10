/**
 * 09/12 — a prévia da tela do PC (o dono: "pausar preview e iniciar preview, para consumir menos").
 *
 * Três qualidades: o tamanho pedido não muda o tempo de captura no PC (~640 ms fixos do
 * desktopCapturer), mas muda a banda e o trabalho do celular para decodificar — e a cadência
 * muda quantas capturas o PC faz por minuto. Pura.
 */

export type Qualidade = 'economia' | 'normal' | 'nitida';

export const QUALIDADES: Record<Qualidade, { rotulo: string; maxWidth: number; quality: number; cadaMs: number }> = {
  economia: { rotulo: 'Economia', maxWidth: 640, quality: 45, cadaMs: 2500 },
  normal: { rotulo: 'Normal', maxWidth: 1100, quality: 60, cadaMs: 1200 },
  nitida: { rotulo: 'Nítida', maxWidth: 1600, quality: 75, cadaMs: 900 },
};

export const ORDEM_QUALIDADE: Qualidade[] = ['economia', 'normal', 'nitida'];

export function qualidadeValida(v: unknown): Qualidade {
  return v === 'economia' || v === 'nitida' ? v : 'normal';
}

/** Sem toque na aba PC por 3 min, a prévia pausa sozinha. */
export const PARADA_MS = 3 * 60_000;

/** A prévia captura agora? Só à vista, não pausada e com alguém mexendo há pouco. */
export function deveCapturar(e: { pausada: boolean; aVista: boolean; ultimoToque: number; agora: number }): boolean {
  return !e.pausada && e.aVista && e.agora - e.ultimoToque < PARADA_MS;
}
