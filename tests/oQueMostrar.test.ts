import { describe, expect, it } from 'vitest';
import { oQueMostrar } from '../src/lib/conexao/oQueMostrar';

describe('oQueMostrar (13/12)', () => {
  it('Só celular com chaves: nenhum aviso do PC, em qualquer estado', () => {
    for (const e of ['offline', 'token', 'bloqueado', 'reconectando', 'conectado'] as const) expect(oQueMostrar(e, 'celular', true)).toBe('nada');
  });
  it('Automático com chaves: PC offline vira a pílula discreta', () => {
    expect(oQueMostrar('offline', 'auto', true)).toBe('pilula-pc-fora');
    expect(oQueMostrar('token', 'auto', true)).toBe('normal');
    expect(oQueMostrar('conectado', 'auto', true)).toBe('normal');
  });
  it('Só PC ou sem chaves: o aviso de sempre', () => {
    expect(oQueMostrar('offline', 'pc', true)).toBe('normal');
    expect(oQueMostrar('offline', 'celular', false)).toBe('normal');
    expect(oQueMostrar('offline', 'auto', false)).toBe('normal');
  });
});
