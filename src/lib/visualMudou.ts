/** Avisa que ele trocou o visual aqui (tema, cor, modo ou desenho), para o PC trocar junto (temaJunto.ts). */
const ouvintes = new Set<() => void>();
let calado = false;
export function marcarVisual(): void { if (!calado) ouvintes.forEach((f) => f()); }
/** Troca que veio do PC: não volta para ele. */
export function semMarcar(fn: () => void): void { calado = true; try { fn(); } finally { calado = false; } }
export const ouvirVisual = (f: () => void): (() => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

const doPc = new Set<(tema: unknown) => void>();
/** Quadro `{ type: 'tema', tema }` do WebSocket. */
export function receberFrameTema(data: Record<string, unknown>): void { doPc.forEach((f) => f(data.tema)); }
export const ouvirTemaDoPc = (f: (tema: unknown) => void): (() => void) => { doPc.add(f); return () => { doPc.delete(f); }; };
