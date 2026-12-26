import { beforeEach, describe, expect, it, vi } from 'vitest';

// 16/12: o Hoje sem internet — cópia no aparelho, fila de mudanças e sincronia com o PC.
const { RpcHttpError, callRpc } = vi.hoisted(() => ({
  RpcHttpError: class extends Error { constructor(readonly status: number, msg: string) { super(msg); } },
  callRpc: vi.fn(),
}));
vi.mock('../src/lib/rpc', () => ({ callRpc: (...a: unknown[]) => callRpc(...a), RpcHttpError }));

import { _zerarHoje, adiarPara, aplicar, aplicarFila, copiaDoHoje, diaDe, idsDaResposta, mudancasNaFila, mudarHoje, sincronizarHoje, textoDaPilula, trocarIds, useHoje, type CopiaHoje, type Operacao } from '../src/lib/hojeOffline';
import { montarPlanoAMao } from '../src/lib/planoLocal';
import { jaTocouAqui, lembretesDosPlanos } from '../src/lib/lembretePlano';
import type { Pairing } from '../src/lib/pairing';
import type { PainelHoje, Plano, Tarefa } from '../src/lib/rpc';
void useHoje;

const item = (id: string, titulo: string, extra = {}) => ({ id, titulo, feito: false, ...extra });
const plano = (itens = [item('a', 'Tema'), item('b', 'Pendrive')]): Plano =>
  ({ id: 'p1', titulo: 'Xbox', tipo: 'compras', emoji: '🛒', itens, criadoEm: 0, atualizadoEm: 0 }) as Plano;
const tarefa = (id: string, texto: string): Tarefa => ({ id, texto, feita: false, criadaEm: 0, origem: 'manual' });
const copia = (): CopiaHoje => ({
  painel: { habitos: [{ id: 'h1', nome: 'Água', feitoHoje: false, valeHoje: true }], tarefas: [tarefa('t1', 'Pagar a conta')] } as unknown as PainelHoje,
  planos: [plano()], tarefas: [tarefa('t1', 'Pagar a conta')], listas: [{ id: 'l1', nome: 'Compras', atualizadaEm: 0, itens: [{ id: 'i1', texto: 'leite', feito: false, em: 0 }] }], em: 1,
});
const op = (metodo: Operacao['metodo'], params: Record<string, unknown>, em = 1000): Operacao => ({ id: `o${Math.random()}`, metodo, params, em });

describe('a fila muda a cópia na hora', () => {
  it('planos: marcar, tirar, editar, pôr, trocar para seções, apagar', () => {
    let c = aplicar(copia(), op('planos.marcar', { plano: 'p1', item: 'a', feito: true }));
    expect(c.planos![0].itens[0].feito).toBe(true);
    c = aplicar(c, op('planos.editarItem', { plano: 'p1', item: 'b', preco: 30 }));
    expect(c.planos![0].itens[1].preco).toBe(30);
    c = aplicar(c, op('planos.adicionarItem', { plano: 'p1', titulo: 'Cabo HDMI', tempId: 'tmp-x', secao: 'Comprar' }));
    expect(c.planos![0].itens.at(-1)).toMatchObject({ id: 'tmp-x', titulo: 'Cabo HDMI', secao: 'Comprar' });
    c = aplicar(c, op('planos.removerItem', { plano: 'p1', item: 'a' }));
    expect(c.planos![0].itens.map((i) => i.id)).toEqual(['b', 'tmp-x']);
    c = aplicar(c, op('planos.editar', { id: 'p1', modelo: 'secoes' }));
    expect(c.planos![0].modelo).toBe('secoes');
    expect(c.planos![0].itens.every((i) => i.secao)).toBe(true);
    expect(aplicar(c, op('planos.apagar', { id: 'p1' })).planos).toEqual([]);
  });
  it('tarefas: concluir, anotar com dia e hora, adiar', () => {
    let c = aplicar(copia(), op('tarefas.concluir', { id: 't1' }));
    expect(c.tarefas![0].feita).toBe(true);
    expect(c.painel!.tarefas![0].feita).toBe(true);
    c = aplicar(c, op('tarefas.criar', { texto: 'Dentista', tempId: 'tmp-t', quando: '2026-12-20T14:30' }));
    expect(c.tarefas!.at(-1)).toMatchObject({ id: 'tmp-t', texto: 'Dentista', prazo: new Date('2026-12-20T14:30').getTime() });
    expect(adiarPara(undefined, '1h', 1000)).toBe(1000 + 3600_000);
  });
  it('hábito do dia e listas', () => {
    const hoje = diaDe(Date.now());
    expect(aplicar(copia(), op('habitos.marcar', { id: 'h1', feito: true, dia: hoje })).painel!.habitos[0].feitoHoje).toBe(true);
    let c = aplicar(copia(), op('listas.add', { lista: 'Compras', texto: 'pão, café', tempId: 'tmp-l' }));
    expect(c.listas![0].itens.map((i) => i.texto)).toEqual(['leite', 'pão', 'café']);
    c = aplicar(c, op('listas.toggle', { listaId: 'l1', itemId: 'i1', feito: true }));
    expect(c.listas![0].itens[0].feito).toBe(true);
    expect(aplicar(c, op('listas.remove', { listaId: 'l1', itemId: 'i1' })).listas![0].itens).toHaveLength(2);
  });
  it('id provisório vira o do PC nas mudanças seguintes', () => {
    const fila = [op('planos.marcar', { plano: 'p1', item: 'tmp-x', feito: true })];
    expect(trocarIds(fila, { 'tmp-x': 'real9' })[0].params.item).toBe('real9');
    const pos = op('planos.adicionarItem', { plano: 'p1', titulo: 'Cabo HDMI', tempId: 'tmp-x' });
    expect(idsDaResposta(pos, { plano: plano([item('a', 'Tema'), item('real9', 'Cabo HDMI')]) })).toEqual({ 'tmp-x': 'real9' });
    expect(idsDaResposta(op('tarefas.criar', { texto: 'x', tempId: 'tmp-t' }), { tarefa: tarefa('t9', 'x') })).toEqual({ 'tmp-t': 't9' });
  });
  it('pílula', () => {
    expect(textoDaPilula('sem-conexao', 3, 0)).toBe('Sem conexão · 3 mudanças esperando');
    expect(textoDaPilula('sem-conexao', 0, 1000, 1000 + 2 * 3600_000)).toBe('Sem conexão · atualizado há 2 h');
    expect(textoDaPilula('sincronizado', 0, 0)).toBe('Sincronizado');
    expect(textoDaPilula('pronto', 0, 0)).toBeNull();
  });
});

describe('sincronia', () => {
  const pairing = {} as Pairing;
  beforeEach(() => { _zerarHoje(); callRpc.mockReset(); });

  it('sem conexão: fica na fila e aparece; com o PC de volta, sobe em ordem com o `em` e o id de verdade', async () => {
    callRpc.mockRejectedValue(new TypeError('Network request failed'));
    await mudarHoje(pairing, 'tarefas.criar', { texto: 'Comprar pão' });
    const tmp = copiaDoHoje().tarefas;
    expect(tmp).toBeNull(); // sem cópia ainda: só a fila
    // volta o PC
    const chamadas: [string, Record<string, unknown>][] = [];
    callRpc.mockImplementation(async (_p: unknown, metodo: string, params: Record<string, unknown>) => {
      chamadas.push([metodo, params]);
      if (metodo === 'tarefas.criar') return { tarefa: tarefa('t9', 'Comprar pão'), tarefas: [] };
      if (metodo === 'hoje.painel') return { habitos: [], tarefas: [] };
      if (metodo === 'planos.listar') return { planos: [] };
      if (metodo === 'tarefas.list') return { tarefas: [tarefa('t9', 'Comprar pão')] };
      if (metodo === 'listas.list') return { listas: [] };
      return {};
    });
    await mudarHoje(pairing, 'tarefas.concluir', { id: 'x' });
    const enviados = chamadas.filter(([m]) => m.startsWith('tarefas.') && m !== 'tarefas.list');
    expect(enviados.map(([m]) => m)).toEqual(['tarefas.criar', 'tarefas.concluir']);
    expect(typeof enviados[0][1].em).toBe('number');
    expect(copiaDoHoje().tarefas?.[0].id).toBe('t9');
  });

  it('404 (já não existe no PC) sai da fila sem erro; 400 vira erro para quem mudou', async () => {
    callRpc.mockImplementation(async (_p: unknown, metodo: string) => {
      if (metodo === 'planos.marcar') throw new RpcHttpError(404, 'plano ou item não encontrado');
      if (metodo === 'tarefas.adiar') throw new RpcHttpError(400, 'não dá para adiar');
      return metodo === 'planos.listar' ? { planos: [] } : metodo === 'tarefas.list' ? { tarefas: [] } : metodo === 'listas.list' ? { listas: [] } : {};
    });
    await expect(mudarHoje(pairing, 'planos.marcar', { plano: 'p', item: 'i', feito: true })).resolves.toBeUndefined();
    await expect(mudarHoje(pairing, 'tarefas.adiar', { id: 't', para: 'amanha' })).rejects.toThrow('não dá para adiar');
  });

  it('26/12: código vencido e PC com erro não perdem a mudança; erro que não passa sai na quinta vez', async () => {
    callRpc.mockRejectedValue(new Error('token inválido ou expirado'));
    await mudarHoje(pairing, 'tarefas.reabrir', { id: 'x' });
    expect(mudancasNaFila()).toBe(1);
    callRpc.mockRejectedValue(new RpcHttpError(500, 'falhou'));
    for (let i = 0; i < 4; i++) await sincronizarHoje(pairing);
    expect(mudancasNaFila()).toBe(1);
    await sincronizarHoje(pairing);
    expect(mudancasNaFila()).toBe(0);
  });

  it('26/12: a tela ainda com o id provisório mexe na tarefa de verdade', async () => {
    const mandados: Record<string, unknown>[] = [];
    callRpc.mockImplementation(async (_p: unknown, metodo: string, params: Record<string, unknown>) => {
      if (metodo === 'tarefas.concluir') mandados.push(params);
      if (metodo === 'tarefas.criar') { mandados.push(params); return { tarefa: tarefa('t9', 'Comprar pão') }; }
      return metodo === 'planos.listar' ? { planos: [] } : metodo === 'tarefas.list' ? { tarefas: [tarefa('t9', 'Comprar pão')] } : metodo === 'listas.list' ? { listas: [] } : {};
    });
    await mudarHoje(pairing, 'tarefas.criar', { texto: 'Comprar pão' });
    await mudarHoje(pairing, 'tarefas.concluir', { id: mandados[0].tempId });
    expect(mandados[1].id).toBe('t9');
  });
});

describe('plano à mão (sem internet)', () => {
  it('um por linha, preço dito vira preço, naturezas diferentes viram seções', () => {
    const p = montarPlanoAMao('Xbox', 'baixar o tema\npendrive R$ 30\nlimpeza do xbox R$ 100')!;
    expect(p.modelo).toBe('secoes');
    expect(p.itens).toEqual([
      { titulo: 'baixar o tema', secao: 'Baixar' },
      { titulo: 'pendrive', preco: 30, secao: 'Comprar' },
      { titulo: 'limpeza do xbox', preco: 100, secao: 'Fazer' },
    ]);
  });
  it('tudo da mesma natureza: checklist; modelo escolhido manda', () => {
    expect(montarPlanoAMao('Casa', 'arrumar a cama, lavar a louça')!.modelo).toBe('checklist');
    expect(montarPlanoAMao('', 'Duna\nO Senhor dos Anéis', 'fichas')).toMatchObject({ titulo: 'Duna', modelo: 'fichas' });
    expect(montarPlanoAMao('x', '  ')).toBeNull();
  });
});

describe('lembrete do plano no celular', () => {
  const comLembrete = { ...plano(), lembrete: { hora: '19:00', dias: [1, 3] } } as Plano;
  it('um por dia da semana, com o próximo item; sem lembrete ou completo, nada', () => {
    const ls = lembretesDosPlanos([comLembrete]);
    expect(ls.map((l) => l.id)).toEqual(['plano-p1-1', 'plano-p1-3']);
    expect(ls[0].corpo).toBe('Próximo: Tema');
    expect(lembretesDosPlanos([{ ...comLembrete, lembrete: { hora: '19:00', dias: [] } } as Plano])[0].id).toBe('plano-p1-todo');
    expect(lembretesDosPlanos([plano()])).toEqual([]);
    expect(lembretesDosPlanos([{ ...comLembrete, itens: [item('a', 'x', { feito: true })] } as Plano])).toEqual([]);
  });
  it('a entrega do PC na mesma hora não toca de novo', () => {
    const ls = lembretesDosPlanos([{ ...comLembrete, lembrete: { hora: '19:00', dias: [] } } as Plano]);
    const as19 = new Date(); as19.setHours(19, 2, 0, 0);
    expect(jaTocouAqui(ls, 'plano:p1', as19.getTime())).toBe(true);
    const as21 = new Date(); as21.setHours(21, 0, 0, 0);
    expect(jaTocouAqui(ls, 'plano:p1', as21.getTime())).toBe(false);
    expect(jaTocouAqui(ls, 'plano:outro', as19.getTime())).toBe(false);
  });
});

void aplicarFila;

describe('26/12: o dia montado', () => {
  const pc = { host: '192.168.0.2', port: 1, token: 't' } as unknown as Pairing;
  const blocos = [{ ref: 'tarefa:tmp-t', tipo: 'tarefa' as const, titulo: 'Ligar', hora: '18:00', min: 30 }];
  beforeEach(() => { _zerarHoje(); callRpc.mockReset(); });
  it('a tarefa que nasceu sem internet continua no dia com o id do PC', () => {
    const f = trocarIds([op('hoje.guardarDia', { blocos })], { 'tmp-t': 't9' });
    expect((f[0].params.blocos as typeof blocos)[0].ref).toBe('tarefa:t9');
  });
  it('PC antigo não conhece: o dia continua montado no celular', async () => {
    callRpc.mockImplementation(async (_p: unknown, m: string) => {
      if (m === 'hoje.guardarDia') throw new RpcHttpError(404, 'método desconhecido');
      return { 'hoje.painel': { habitos: [], tarefas: [] }, 'planos.listar': { planos: [] }, 'tarefas.list': { tarefas: [] }, 'listas.list': { listas: [] } }[m];
    });
    await sincronizarHoje(pc);
    await mudarHoje(pc, 'hoje.guardarDia', { blocos });
    await sincronizarHoje(pc);
    expect(copiaDoHoje().painel!.meuDia).toEqual({ dia: diaDe(Date.now()), blocos });
    expect(mudancasNaFila()).toBe(0);
  });
});
