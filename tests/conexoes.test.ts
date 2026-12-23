import { describe, expect, it } from 'vitest';
import { ordenarConexoes, textoDoEstado } from '../src/lib/conexoes';

describe('conexões', () => {
  it('o que parou vem primeiro e o desligado por último', () => {
    const c = (id: string, estado: 'ok' | 'parado' | 'desligado') => ({ id, titulo: id, estado, detalhe: '' });
    expect(ordenarConexoes([c('a', 'desligado'), c('b', 'ok'), c('c', 'parado')]).map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });
  it('diz a hora de hoje ou o dia', () => {
    const agora = new Date(2026, 11, 23, 15).getTime();
    expect(textoDoEstado({ estado: 'parado', desde: new Date(2026, 11, 23, 9, 5).getTime() }, agora)).toBe('Parado desde 09:05');
    expect(textoDoEstado({ estado: 'parado', desde: new Date(2026, 11, 22, 9, 5).getTime() }, agora)).toBe('Parado desde 22/12');
    expect(textoDoEstado({ estado: 'parado' }, agora)).toBe('Parado');
    expect(textoDoEstado({ estado: 'ok', desde: 1 }, agora)).toBe('Funcionando');
  });
});
