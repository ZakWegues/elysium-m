import { describe, expect, it } from 'vitest';
import { aplicar, diaDe, type CopiaHoje } from '../src/lib/hojeOffline';
import { prazosDoDia } from '../src/lib/hojeNova';
import type { PainelHoje, Plano } from '../src/lib/rpc';

const AGORA = new Date(2026, 11, 16, 10, 0).getTime();
const INICIO = new Date(2026, 11, 16).getTime();
const DIA = 86_400_000;
const item = (id: string, extra = {}) => ({ id, titulo: id, feito: false, ...extra });

describe('Para hoje (Fase 3)', () => {
  it('prazos da ETEC: atrasados até uma semana, hoje e amanhã; marcado hoje fica', () => {
    const r = prazosDoDia([
      item('depois', { prazo: INICIO + 3 * DIA }),
      item('amanha', { prazo: INICIO + DIA + 1000 }),
      item('velho', { prazo: INICIO - 10 * DIA }),
      item('ontem', { prazo: INICIO - DIA }),
      item('marcadoHoje', { prazo: INICIO + 5000, feito: true, feitoEm: INICIO + 3600_000 }),
      item('entregueAntes', { prazo: INICIO + 6000, feito: true, feitoEm: INICIO - 1000 }),
      item('semPrazo'),
    ], AGORA);
    expect(r.map((i) => i.id)).toEqual(['ontem', 'marcadoHoje', 'amanha']);
  });

  it('marcar sem internet guarda a hora (o item marcado continua no dia, riscado)', () => {
    const c: CopiaHoje = { painel: null, planos: [{ id: 'etec', itens: [item('a', { prazo: Date.now() + 3600_000 })] } as unknown as Plano], tarefas: null, listas: null, em: 1 };
    const agora = Date.now();
    const marcado = aplicar(c, { id: 'o', metodo: 'planos.marcar', params: { plano: 'etec', item: 'a', feito: true }, em: agora });
    expect(marcado.planos![0].itens[0]).toMatchObject({ feito: true, feitoEm: agora });
    expect(prazosDoDia(marcado.planos![0].itens)).toHaveLength(1);
    const desmarcado = aplicar(marcado, { id: 'o2', metodo: 'planos.marcar', params: { plano: 'etec', item: 'a', feito: false }, em: agora });
    expect(desmarcado.planos![0].itens[0].feitoEm).toBeUndefined();
  });

  it('bloco do estudo marcado na fila; de outro dia não muda nada', () => {
    const c: CopiaHoje = { painel: { paraHoje: { etec: null, estudo: [{ id: 'revisao', titulo: 'Revisar', detalhe: '', feito: false }] } } as unknown as PainelHoje, planos: null, tarefas: null, listas: null, em: 1 };
    const hoje = aplicar(c, { id: 'o', metodo: 'estudo.marcar', params: { bloco: 'revisao', feito: true, dia: diaDe(Date.now()) }, em: Date.now() });
    expect(hoje.painel!.paraHoje!.estudo[0].feito).toBe(true);
    const outro = aplicar(c, { id: 'o', metodo: 'estudo.marcar', params: { bloco: 'revisao', feito: true, dia: '2020-01-01' }, em: 0 });
    expect(outro.painel!.paraHoje!.estudo[0].feito).toBe(false);
  });
});

describe('Academia no Para hoje (Fase 4)', () => {
  it('treino marcado na fila; outro dia ou outro treino não muda', () => {
    const c: CopiaHoje = { painel: { paraHoje: { etec: null, estudo: [], treino: { id: 'a', nome: 'Treino A', exercicios: 8, feito: false } } } as unknown as PainelHoje, planos: null, tarefas: null, listas: null, em: 1 };
    const dia = diaDe(Date.now());
    expect(aplicar(c, { id: 'o', metodo: 'treinos.marcar', params: { id: 'a', feito: true, dia }, em: Date.now() }).painel!.paraHoje!.treino!.feito).toBe(true);
    expect(aplicar(c, { id: 'o', metodo: 'treinos.marcar', params: { id: 'b', feito: true, dia }, em: Date.now() }).painel!.paraHoje!.treino!.feito).toBe(false);
    expect(aplicar(c, { id: 'o', metodo: 'treinos.marcar', params: { id: 'a', feito: true, dia: '2020-01-01' }, em: 0 }).painel!.paraHoje!.treino!.feito).toBe(false);
  });
});
