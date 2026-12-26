import { beforeEach, describe, expect, it, vi } from 'vitest';

const caixa = new Map<string, string>();
let cheio = false;
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {
  getItem: async (k: string) => caixa.get(k) ?? null,
  setItem: async (k: string, v: string) => { if (cheio) throw new Error('disco cheio'); caixa.set(k, v); },
  removeItem: async (k: string) => { caixa.delete(k); },
} }));
const avisos: string[] = [];
vi.mock('../src/lib/aviso', () => ({ avisar: (t: string) => { avisos.push(t); } }));
vi.mock('../src/lib/telaDiag', () => ({ diagTela: () => {}, erroCurto: String }));
const marcados: string[] = [];
let falhaEm = '';
vi.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { WEEKLY: 'weekly', DAILY: 'daily' },
  cancelScheduledNotificationAsync: async () => {},
  scheduleNotificationAsync: async (n: { identifier: string }) => { if (n.identifier === falhaEm) throw new Error('sem alarme'); marcados.push(n.identifier); },
}));
vi.mock('../src/lib/notificacoes', () => ({ notificacoesAtivas: async () => true }));

beforeEach(() => { caixa.clear(); cheio = false; avisos.length = 0; marcados.length = 0; falhaEm = ''; vi.resetModules(); });

describe('guardar no aparelho', () => {
  it('grava e lê de volta', async () => {
    const g = await import('../src/lib/guardar');
    expect(await g.guardarJson('a', { x: 1 })).toBe(true);
    expect(await g.lerJson('a', null)).toEqual({ x: 1 });
    expect(await g.lerJson('nada', [])).toEqual([]);
  });
  it('sem espaço: avisa uma vez só, não a cada toque', async () => {
    const g = await import('../src/lib/guardar');
    cheio = true;
    expect(await g.guardarJson('a', 1)).toBe(false);
    await g.guardarJson('a', 2);
    expect(avisos).toHaveLength(1);
  });
  it('leitura estragada separa uma cópia antes de recomeçar', async () => {
    const g = await import('../src/lib/guardar');
    caixa.set('fila', '[{"id":"1"');
    expect(await g.lerJson('fila', [])).toEqual([]);
    expect(caixa.get('fila-estragado')).toBe('[{"id":"1"');
  });
});

describe('lembrete do plano que não marcou', () => {
  const plano = (id: string) => ({ id, titulo: id, emoji: 'x', itens: [{ id: '1', titulo: 'a', feito: false }], lembrete: { hora: '19:00' } }) as never;
  it('fica de fora da lista e é marcado na próxima volta', async () => {
    const m = await import('../src/lib/lembretePlano');
    falhaEm = 'plano-b-todo';
    await m.agendarLembretesDosPlanos([plano('a'), plano('b')]);
    expect((await m.lembretesAgendados()).map((l) => l.plano)).toEqual(['a']);
    falhaEm = '';
    await m.agendarLembretesDosPlanos([plano('a'), plano('b')]);
    expect(marcados).toEqual(['plano-a-todo', 'plano-b-todo']);
    expect((await m.lembretesAgendados()).map((l) => l.plano)).toEqual(['a', 'b']);
  });
});
