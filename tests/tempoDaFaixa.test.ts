import { describe, expect, it } from 'vitest';
import { fracaoDoDedo, minutos, msDoDedo } from '../src/lib/tempoDaFaixa';

describe('23/12: a barra da música arrastada', () => {
  it('o dedo fora da barra para nas pontas', () => {
    expect(fracaoDoDedo(-20, 200)).toBe(0);
    expect(fracaoDoDedo(50, 200)).toBe(0.25);
    expect(fracaoDoDedo(400, 200)).toBe(1);
    expect(fracaoDoDedo(10, 0)).toBe(0);
  });
  it('vira tempo da faixa, sem cair no fim e trocar de música', () => {
    expect(msDoDedo(0.5, 240_000)).toBe(120_000);
    expect(msDoDedo(1, 240_000)).toBe(238_500);
    expect(msDoDedo(-1, 240_000)).toBe(0);
    expect(msDoDedo(1, 900)).toBe(0);
  });
  it('mostra minutos', () => { expect(minutos(241_900)).toBe('4:01'); expect(minutos(-5)).toBe('0:00'); });
});
