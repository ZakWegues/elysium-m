import { describe, expect, it } from 'vitest';
import { familiaEscura, getPalette, resolverAparencia, semVidro } from '../src/theme/palettes';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contraste = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

describe('tema Básico (13/12)', () => {
  it('claro, escuro e automático: só o Básico clareia', () => {
    expect(familiaEscura('dark', 'claro')).toBe(false);
    expect(familiaEscura('dark', 'escuro', true)).toBe(true);
    expect(familiaEscura('dark', 'auto', true)).toBe(false);
    expect(familiaEscura('dark', 'auto', false)).toBe(true);
    expect(familiaEscura('glass', 'claro', true)).toBe(true);
    expect(resolverAparencia('claro')).toBe('claro');
    expect(resolverAparencia('lixo')).toBe('auto');
    expect(semVidro('dark')).toBe(true);
    expect(semVidro('glass')).toBe(false);
  });

  it('texto lê bem nos dois modos (WCAG AA ≥ 4,5:1)', () => {
    for (const claro of [false, true]) for (const n of ['elisio', 'mare', 'crepusculo', 'neon'] as const) {
      const p = getPalette(n, 'dark', claro);
      expect(contraste(p.text, p.background)).toBeGreaterThan(4.5);
      expect(contraste(p.textMuted, p.background)).toBeGreaterThan(4.5);
      expect(contraste(p.text, p.surface)).toBeGreaterThan(4.5);
      expect(contraste(p.onBotaoForte, p.botaoForte)).toBeGreaterThan(4.5);
      expect(contraste(p.primary, p.background)).toBeGreaterThan(3);
    }
  });
});
