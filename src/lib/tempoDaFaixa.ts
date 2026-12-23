/** 23/12 — a barra da música: do dedo para o tempo da faixa. Puras. */
export const fracaoDoDedo = (x: number, largura: number): number => (largura > 0 ? Math.min(1, Math.max(0, x / largura)) : 0);

/** O pulo nunca cai no último segundo: lá o Spotify já troca de faixa. */
export const msDoDedo = (fracao: number, durMs: number): number => Math.round(Math.min(Math.max(0, durMs - 1500), Math.max(0, fracao * durMs)));

export const minutos = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
