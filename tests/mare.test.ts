import { describe, expect, it } from 'vitest';
import { esperarMare, situacaoDoMare } from '../src/lib/mare';

const fechado = { instalado: true, aberto: false, url: null }, aberto = { instalado: true, aberto: true, url: 'https://mare.exemplo.dev/' };

describe('30/12: o Maré na aba PC', () => {
  it('diz fechado, abrindo, fechando e aberto', () => {
    expect(situacaoDoMare(fechado, 'parado').texto).toMatch(/^Fechado/);
    expect(situacaoDoMare(fechado, 'abrindo').texto).toMatch(/^Abrindo/);
    expect(situacaoDoMare(aberto, 'fechando').texto).toMatch(/^Fechando/);
    expect(situacaoDoMare(aberto, 'parado').texto).toMatch(/^Aberto/);
  });
  it('espera abrir, aguenta a rede piscar e para quando a pessoa sai', async () => {
    const respostas = [() => Promise.resolve(fechado), () => Promise.reject(new Error('rede')), () => Promise.resolve(aberto)];
    let n = 0;
    expect(await esperarMare(() => respostas[n++](), true, { cada: 0 })).toEqual(aberto);
    expect(n).toBe(3);
    expect(await esperarMare(() => Promise.resolve(fechado), true, { cada: 0, vezes: 3 })).toEqual(fechado);
    expect(await esperarMare(() => Promise.resolve(aberto), true, { seguir: () => false })).toBeNull();
  });
});
