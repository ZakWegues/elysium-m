import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/ws', () => ({ openAuthedWebSocket: vi.fn() }));
vi.mock('../src/lib/rpc', () => ({ callRpc: vi.fn() }));
vi.mock('../src/lib/conexao/sinais', () => ({ canaisParados: () => false, marcarVivo: () => {} }));
vi.mock('react-native', () => ({ Image: () => null, StyleSheet: { create: (o: unknown) => o, absoluteFill: {} }, View: () => null }));
vi.mock('react-native-reanimated', () => ({ default: { View: () => null }, useAnimatedStyle: () => ({}) }));

import { ajusteDoVivo } from '../src/lib/inputCanal';
import { retanguloContain } from '../src/components/pc/QuadroAoVivo';

describe('trackpad ao vivo (14/12)', () => {
  it('rede lenta pede menos quadros e menores', () => {
    expect(ajusteDoVivo(null).fps).toBe(12);
    expect(ajusteDoVivo(40)).toEqual({ largura: 960, fps: 12, qualidade: 0.55 });
    expect(ajusteDoVivo(200).fps).toBe(8);
    expect(ajusteDoVivo(600)).toEqual({ largura: 640, fps: 5, qualidade: 0.45 });
  });

  it('o cursor cai no retângulo da imagem (contain), não na caixa inteira', () => {
    // Faixa larga 400×120 com tela 16:9 → imagem 213×120 centrada.
    const r = retanguloContain({ w: 400, h: 120 }, { w: 960, h: 540 });
    expect(Math.round(r.w)).toBe(213);
    expect(r.h).toBe(120);
    expect(Math.round(r.x)).toBe(93);
    expect(r.y).toBe(0);
    expect(retanguloContain({ w: 0, h: 0 }, { w: 960, h: 540 })).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  });
});
