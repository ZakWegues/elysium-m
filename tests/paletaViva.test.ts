import { describe, expect, it } from 'vitest';
import { luminancia, paletaViva } from '../src/widgets/icones';

const contraste = (hex: string) => 1.05 / (luminancia(hex) + 0.05);

describe('gradiente vivo (09/12)', () => {
  it('quatro tons fundos, todos com texto branco legível (≥ 4,5)', () => {
    for (const cores of [['#FFE600', '#00E5FF'], ['#DC1E28', '#1E3CDC', '#FAC800', '#22AA44'], ['#F0F0F0'], null]) {
      const p = paletaViva(cores, '#5B3FD6');
      expect(p.fundo).toHaveLength(4);
      for (const c of p.fundo) expect(contraste(c)).toBeGreaterThanOrEqual(4.5);
      expect(p.brilho).toHaveLength(2);
    }
  });
  it('a cor de cada parte da capa continua reconhecível (o matiz fica)', () => {
    const p = paletaViva(['#DC1E28', '#1E3CDC'], '#000000');
    expect(p.fundo[0]).toMatch(/^#[89A-F][0-9A-F]0{0,1}/);
    expect(parseInt(p.fundo[1].slice(5, 7), 16)).toBeGreaterThan(parseInt(p.fundo[1].slice(1, 3), 16));
  });
});
