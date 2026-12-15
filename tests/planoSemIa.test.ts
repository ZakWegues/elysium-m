import { describe, expect, it } from 'vitest';
import { comModelo, secoesSugeridas } from '../src/lib/planos';
import { lerPlano } from '../src/lib/planoDaBolha';
import type { Plano } from '../src/lib/rpc';

// 15/12: trocar para Seções separa sozinho (antes ia tudo para "Outros") e o cartão do plano no chat.

const it6 = ["God's Tricks", 'Series 360', 'Orbita (xCloud)', 'Pendrive 64GB', 'Cabo HDMI', 'Limpeza do Xbox'];
const xbox = { id: 'x', titulo: 'Xbox e Compras', tipo: 'compras', emoji: '🛒', itens: it6.map((t, k) => ({ id: String(k), titulo: t, feito: false, ...(k === 3 ? { preco: 30 } : k === 5 ? { preco: 100 } : {}) })) } as unknown as Plano;

describe('seções automáticas', () => {
  it('os 6 do Xbox', () => {
    expect(secoesSugeridas(xbox.itens, 'compras')).toEqual(['Baixar', 'Baixar', 'Baixar', 'Comprar', 'Comprar', 'Fazer']);
  });
  it('comModelo põe a seção só em quem não tem', () => {
    const p = comModelo({ ...xbox, itens: [{ ...xbox.itens[0], secao: 'Jogos' }, ...xbox.itens.slice(1)] } as Plano, 'secoes');
    expect(p.modelo).toBe('secoes');
    expect(p.itens.map((i) => i.secao)).toEqual(['Jogos', 'Jogos', 'Baixar', 'Comprar', 'Comprar', 'Fazer']);
    expect(comModelo(xbox, 'checklist').itens[0].secao).toBeUndefined();
  });
});

describe('cartão do plano no chat', () => {
  it('lê o que o PC manda', () => {
    expect(lerPlano({ id: 'x', titulo: 'Xbox', emoji: '🛒', modelo: 'secoes', feitos: 1, total: 6, linhaDoTotal: 'R$ 149', secoes: [{ nome: 'Baixar', n: 3 }] }).plano)
      .toEqual({ id: 'x', titulo: 'Xbox', emoji: '🛒', modelo: 'secoes', feitos: 1, total: 6, linhaDoTotal: 'R$ 149', secoes: [{ nome: 'Baixar', n: 3 }] });
  });
  it('PC antigo ou lixo: nada', () => {
    expect(lerPlano(undefined)).toEqual({});
    expect(lerPlano({ titulo: 'sem id' })).toEqual({});
  });
});
