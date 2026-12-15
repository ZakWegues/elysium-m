import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));
const callRpc = vi.fn(async () => ({ mensagem: 'ok', planos: [] }));
vi.mock('../src/lib/rpc', () => ({ callRpc: (...a: unknown[]) => callRpc(...(a as [])) }));

import { dataDaEtapa, linhaDoTotal, precoDe, precoDoItem, reais, secoesDoPlano, totalDoPlano } from '../src/lib/planos';
import { _zerarPlanosLocais, fraseDoPlanoLocal, lerPlanoLocal, mudarPlanoLocal, pedePlano, planosLocais, subirPlanosLocais } from '../src/lib/planoLocal';
import type { Plano } from '../src/lib/rpc';

const item = (titulo: string, extra: Partial<Plano['itens'][number]> = {}) => ({ id: titulo, titulo, feito: false, ...extra });
const XBOX: Plano = {
  id: 'x', titulo: 'Xbox 360', tipo: 'geral', emoji: '🎮', modelo: 'secoes', criadoEm: 0, atualizadoEm: 0,
  itens: [item('Loja', { secao: 'Baixar' }), item('Pendrive 64 GB', { secao: 'Comprar', preco: 30, feito: true }), item('Cabo HDMI', { secao: 'Comprar' }), item('Limpeza', { secao: 'Fazer', preco: 100 })],
};

describe('modelos de plano no celular (14/12)', () => {
  it('total, o que falta e os sem preço', () => {
    expect(totalDoPlano(XBOX)).toEqual({ total: 130, falta: 100, semPreco: 1, comPreco: 2 });
    expect(linhaDoTotal(XBOX)).toBe('R$ 130 · falta R$ 100 · 1 sem preço');
    expect(linhaDoTotal({ tipo: 'filmes', itens: [item('Beetlejuice')] })).toBe('');
  });

  it('seções na ordem, "Outros" no fim', () => {
    expect(secoesDoPlano({ itens: [item('a'), ...XBOX.itens] }).map((s) => s.nome)).toEqual(['Baixar', 'Comprar', 'Fazer', 'Outros']);
  });

  it('preço: R$ ganha do 64 GB; pesquisado vem com ~', () => {
    expect(precoDe('pendrive 64GB por uns R$30')).toBe(30);
    expect(precoDe('pendrive 64GB')).toBeNull();
    expect(reais(1250.5)).toBe('R$ 1.250,50');
    expect(precoDoItem(item('cabo', { preco: 32, precoEstimado: 'R$ 25–40' }))).toBe('~R$ 32');
    expect(precoDoItem(item('cabo', { precoEstimado: 'R$ 25–40' }))).toBe('R$ 25–40');
  });

  it('etapa: hoje, amanhã, atrasada', () => {
    const agora = new Date(2026, 11, 14, 10).getTime();
    expect(dataDaEtapa(item('a', { prazo: new Date(2026, 11, 14, 20).getTime() }), agora)).toEqual({ texto: 'hoje', atrasada: false });
    expect(dataDaEtapa(item('a', { prazo: new Date(2026, 11, 12).getTime() }), agora)).toEqual({ texto: '12/12', atrasada: true });
    expect(dataDaEtapa(item('a'), agora)).toBeNull();
  });
});

describe('plano sem o PC (14/12)', () => {
  it('pede plano: Hoje, meta, lista de tarefas; ver os planos não', () => {
    expect(pedePlano('bota isso tudo na minha aba hoje como lista de tarefas')).toBe(true);
    expect(pedePlano('coloca isso como meta')).toBe(true);
    expect(pedePlano('quais são os meus planos?')).toBe(false);
    expect(pedePlano('que horas são')).toBe(false);
  });

  it('lê o JSON do modelo e faz a frase', () => {
    const l = lerPlanoLocal('```json\n{"titulo":"Xbox 360","modelo":"secoes","itens":[{"titulo":"Loja","secao":"Baixar"},{"titulo":"Pendrive","secao":"Comprar","preco":"R$30"},{"titulo":""}]}\n```');
    expect(l).toEqual({ titulo: 'Xbox 360', modelo: 'secoes', itens: [{ titulo: 'Loja', secao: 'Baixar' }, { titulo: 'Pendrive', secao: 'Comprar', preco: 30 }] });
    expect(lerPlanoLocal('nada')).toBeNull();
    expect(lerPlanoLocal('{"titulo":"x","modelo":"lista","itens":["a"]}')?.modelo).toBe('checklist');
    expect(fraseDoPlanoLocal(XBOX)).toBe('Pus "Xbox 360" no Hoje com Baixar (1), Comprar (2), Fazer (1) — R$ 130 · falta R$ 100 · 1 sem preço. O PC está fora agora: guardei aqui e passo para ele quando voltar.');
  });

  it('sobe quando o PC volta, com seções, preços e o que já foi feito', async () => {
    _zerarPlanosLocais();
    // Põe um plano local direto (o caminho do modelo é testado acima).
    (planosLocais() as unknown[]).push({ ...XBOX, id: 'local-1', local: true, pedido: 'xbox' });
    mudarPlanoLocal('local-1', (p) => ({ ...p, titulo: 'Xbox' }));
    expect(planosLocais()[0].titulo).toBe('Xbox');
    expect(await subirPlanosLocais({} as never)).toBe(1);
    expect(callRpc).toHaveBeenCalledWith({}, 'planos.criar', expect.objectContaining({
      pedido: 'xbox', titulo: 'Xbox', modelo: 'secoes', ja_fez: ['Pendrive 64 GB'],
      itens: expect.arrayContaining([{ titulo: 'Pendrive 64 GB', secao: 'Comprar', preco: 30 }]),
    }));
    expect(planosLocais()).toEqual([]);
  });
});
