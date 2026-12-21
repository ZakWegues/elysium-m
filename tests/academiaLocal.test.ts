import { beforeEach, describe, expect, it, vi } from 'vitest';

// 21/12: treino feito sem o PC — fica na fila do aparelho até o PC aceitar.
const { RpcHttpError, callRpc } = vi.hoisted(() => ({
  RpcHttpError: class extends Error { constructor(readonly status: number, msg: string) { super(msg); } },
  callRpc: vi.fn(),
}));
vi.mock('../src/lib/rpc', () => ({ callRpc: (...a: unknown[]) => callRpc(...a), RpcHttpError }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { _zerarAcademia, apagarTreinoFeito, carregarAcademia, salvarTreinoFeito, sincronizarAcademia } from '../src/lib/academiaLocal';
import type { Pairing } from '../src/lib/pairing';
import type { CopiaAcademia, TreinoFeito } from '../src/lib/rpc';

const pc = { ip: '1.2.3.4', port: 4200, token: 'x' } as unknown as Pairing;
const T0 = Date.UTC(2026, 11, 21, 18);
const vazia = (): CopiaAcademia => ({ treinos: [], vez: null, treinosNoMes: 0, temFichaAnterior: false, em: T0, exercicios: {}, historico: [] });
const treino = (id: string): TreinoFeito => ({ id, nome: 'Treino A', inicio: T0, fim: T0 + 3600_000, exercicios: [{ nome: 'Supino', series: [{ tipo: 'normal', kg: 40, reps: 10 }] }] });
const resumo = { treino: 'Treino A', minutos: 60, series: 1, volume: 400, exercicios: 1, recordes: [], volumeAntes: null };
const fila = async () => (JSON.parse((await AsyncStorage.getItem('academia-fila')) ?? '[]') as { metodo: string }[]).map((o) => o.metodo);
const enviados = () => callRpc.mock.calls.filter((c) => c[1] === 'academia.salvarTreino').map((c) => (c[2] as { treino: TreinoFeito }).treino.id);
const pcResponde = (salvar: () => unknown = () => ({ resumo })) => callRpc.mockImplementation(async (_p: unknown, m: string) => (m === 'academia.copia' ? vazia() : m === 'academia.salvarTreino' ? salvar() : { ok: true }));

describe('21/12: fila da Academia', () => {
  beforeEach(async () => { callRpc.mockReset(); await AsyncStorage.clear(); _zerarAcademia(); });

  it('sem rede guarda; com o PC de volta sobe uma vez só', async () => {
    callRpc.mockRejectedValue(new TypeError('Network request failed'));
    expect(await salvarTreinoFeito(pc, treino('t-aaaaaa'))).toBeNull();
    expect(await fila()).toEqual(['academia.salvarTreino']);
    callRpc.mockClear(); pcResponde();
    expect(await sincronizarAcademia(pc)).toBe(true);
    await sincronizarAcademia(pc);
    expect(enviados()).toEqual(['t-aaaaaa']);
    expect(await fila()).toEqual([]);
  });

  it('PC antigo (404), erro dele (500) ou token vencido não perdem o treino', async () => {
    for (const erro of [new RpcHttpError(404, 'método desconhecido'), new RpcHttpError(500, 'falhou'), new Error('token inválido ou expirado')]) {
      _zerarAcademia(); await AsyncStorage.clear();
      callRpc.mockRejectedValue(erro);
      await salvarTreinoFeito(pc, treino('t-bbbbbb'));
      expect(await fila()).toEqual(['academia.salvarTreino']);
    }
  });

  it('dado inválido (400) sai da fila e não trava os próximos', async () => {
    pcResponde(() => { throw new RpcHttpError(400, 'carga inválida'); });
    await salvarTreinoFeito(pc, treino('t-cccccc'));
    expect(await fila()).toEqual([]);
  });

  it('mudança feita enquanto relia do PC também sobe', async () => {
    let soltar: () => void = () => {};
    const preso = new Promise<void>((ok) => { soltar = ok; });
    let primeira = true;
    callRpc.mockImplementation(async (_p: unknown, m: string) => {
      if (m === 'academia.copia') { if (primeira) { primeira = false; await preso; } return vazia(); }
      return m === 'academia.salvarTreino' ? { resumo } : { ok: true };
    });
    const relendo = sincronizarAcademia(pc);
    await carregarAcademia();
    const salvando = salvarTreinoFeito(pc, treino('t-dddddd'));
    await new Promise((ok) => setTimeout(ok, 5));
    soltar();
    await relendo;
    expect((await salvando)?.series).toBe(1);
    expect(enviados()).toEqual(['t-dddddd']);
    expect(await fila()).toEqual([]);
  });

  it('apagar vai confirmado', async () => {
    pcResponde();
    await apagarTreinoFeito(pc, 't-aaaaaa');
    const c = callRpc.mock.calls.find((x) => x[1] === 'academia.apagarTreino')!;
    expect(c[2]).toEqual({ id: 't-aaaaaa' });
    expect(c[3]).toMatchObject({ confirmed: true });
  });
});
