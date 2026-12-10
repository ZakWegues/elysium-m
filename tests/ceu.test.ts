import { describe, expect, it } from 'vitest';
import { ceuDaHora, faseDoCeu, nivelUv, pontoCardeal, posicaoDoSol } from '../src/lib/ceu';
import { luminancia } from '../src/widgets/icones';

const h = (hh: number, mm = 0) => hh * 60 + mm;
const contraste = (a: string, b: string) => {
  const [x, y] = [luminancia(a.slice(0, 7)), luminancia(b.slice(0, 7))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('céu pela hora real (09/12)', () => {
  it('as 8 fases pelo nascer (06:00) e pôr do sol (18:00)', () => {
    const n = h(6), p = h(18);
    expect([h(3), h(5), h(8), h(12), h(16), h(17, 40), h(18, 30), h(21)].map((a) => faseDoCeu(a, n, p)))
      .toEqual(['madrugada', 'aurora', 'manha', 'meiodia', 'tarde', 'por', 'crepusculo', 'noite']);
  });
  it('chuva escurece o mesmo céu; o texto sempre lê bem', () => {
    const sol = ceuDaHora(h(12), '06:00', '18:00', 'sol', 25);
    const chuva = ceuDaHora(h(12), '06:00', '18:00', 'chuva', 25);
    const lum = (f: string[]) => f.reduce((s, c) => s + luminancia(c), 0);
    expect(lum(chuva.fundo)).toBeLessThan(lum(sol.fundo));
    for (const cond of ['sol', 'noite', 'nublado', 'chuva', 'tempestade', 'neve', 'neblina'] as const) {
      for (const hora of [h(3), h(6), h(9), h(12), h(16), h(17, 50), h(18, 40), h(22)]) {
        const c = ceuDaHora(hora, '06:00', '18:00', cond, 20);
        for (const f of c.fundo) expect(contraste(c.texto, f)).toBeGreaterThanOrEqual(3);
      }
    }
  });
  it('sol no arco, UV em palavras e de onde vem o vento', () => {
    expect(posicaoDoSol(h(12), '06:00', '18:00')).toBe(0.5);
    expect(posicaoDoSol(h(22), '06:00', '18:00')).toBeNull();
    expect(nivelUv(1)).toBe('baixo');
    expect(nivelUv(6.3)).toBe('alto');
    expect(nivelUv(12)).toBe('extremo');
    expect(pontoCardeal(135)).toBe('SE');
    expect(pontoCardeal(350)).toBe('N');
    expect(pontoCardeal(270)).toBe('O');
  });
});
