import { beforeEach, describe, expect, it, vi } from 'vitest';

// 21/12: treino feito sem o PC — fica na fila do aparelho até o PC aceitar.
const { RpcHttpError, callRpc } = vi.hoisted(() => ({
  RpcHttpError: class extends Error { constructor(readonly status: number, msg: string) { super(msg); } },
  callRpc: vi.fn(),
}));
vi.mock('../src/lib/rpc', () => ({ callRpc: (...a: unknown[]) => callRpc(...a), RpcHttpError }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { _zerarAcademia, apagarTreinoFeito, carregarAcademia, decidirAndamento, definirAtivo, salvarFichaNova, salvarPreferencias, salvarTreinoFeito, sincronizarAcademia, sincronizarAndamento, treinoAtivoAgora } from '../src/lib/academiaLocal';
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

  it('preferências: a última vale, PC antigo (404) não trava a fila e a cópia dele não as apaga', async () => {
    await AsyncStorage.setItem('academia-copia', JSON.stringify(vazia()));
    callRpc.mockRejectedValue(new TypeError('Network request failed'));
    await salvarPreferencias(pc, (p) => ({ ...p, placas: [20, 10] }));
    await salvarPreferencias(pc, (p) => ({ ...p, barras: { Supino: 15 } }));
    expect(await fila()).toEqual(['academia.preferencias']);
    callRpc.mockImplementation(async (_p: unknown, m: string) => { if (m === 'academia.preferencias') throw new RpcHttpError(404, 'método desconhecido'); return m === 'academia.copia' ? vazia() : { ok: true }; });
    expect(await sincronizarAcademia(pc)).toBe(true);
    expect(await fila()).toEqual([]);
    expect(JSON.parse((await AsyncStorage.getItem('academia-copia'))!).preferencias).toMatchObject({ placas: [20, 10], barras: { Supino: 15 } });
  });

  it('a ficha editada sobe com o id de cada treino (renomear não perde o histórico)', async () => {
    pcResponde();
    await salvarFichaNova(pc, [{ id: 'aaaaaa', nome: 'Peito', ordem: 0, exercicios: [] }]);
    expect(callRpc.mock.calls.find((c) => c[1] === 'academia.salvarFicha')![2]).toMatchObject({ treinos: [{ id: 'aaaaaa', nome: 'Peito', exercicios: [] }] });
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
    expect(c[2]).toMatchObject({ id: 't-aaaaaa' });
    expect(c[3]).toMatchObject({ confirmed: true });
  });

  it('terminou sem o PC: ele só fica sabendo do fim junto com as séries', async () => {
    callRpc.mockRejectedValue(new TypeError('Network request failed'));
    const a = { id: 't-eeeeee', nome: 'Treino A', inicio: T0, ultimaSerieEm: null, descansoAte: null, descansoTotal: 0, exercicios: [] };
    definirAtivo(a); definirAtivo(null);
    await salvarTreinoFeito(pc, treino('t-eeeeee'), { ...a, rev: 1, vc: { c: 1, p: 0 } });
    callRpc.mockClear();
    await sincronizarAndamento(pc);
    expect(callRpc.mock.calls[0][2]).not.toHaveProperty('encerrou');
    callRpc.mockClear(); pcResponde();
    await sincronizarAcademia(pc);
    expect(callRpc.mock.calls.find((c) => c[1] === 'academia.salvarTreino')![2]).toMatchObject({ versao: { c: 1, p: 0 } });
  });
});

describe('21/12: o mesmo treino no PC e no celular', () => {
  beforeEach(async () => { callRpc.mockReset(); await AsyncStorage.clear(); _zerarAcademia(); });
  const andando = (id: string, rev: number) => ({ id, rev, nome: `v${rev}`, inicio: T0, ultimaSerieEm: null, descansoAte: null, descansoTotal: 0, exercicios: [] });

  it('decide quem vale', () => {
    const vazio = { andamento: null, encerrados: [] };
    expect(decidirAndamento(null, { andamento: andando('t-a', 2), encerrados: [] }, -1, [])?.id).toBe('t-a');
    expect(decidirAndamento(null, { andamento: andando('t-a', 2), encerrados: [] }, -1, ['t-a'])).toBeNull();
    expect(decidirAndamento(andando('t-a', 3), { andamento: andando('t-a', 2), encerrados: [] }, 2, [])?.rev).toBe(3);
    expect(decidirAndamento(andando('t-a', 3), { andamento: andando('t-a', 5), encerrados: [] }, 3, [])?.rev).toBe(5);
    expect(decidirAndamento(andando('t-a', 3), { ...vazio, encerrados: ['t-a'] }, 3, [])).toBeNull();
    // Marcou séries sem o PC e lá o treino já tinha sido fechado: não some.
    expect(decidirAndamento(andando('t-a', 6), { ...vazio, encerrados: ['t-a'] }, 3, [])?.rev).toBe(6);
    expect(decidirAndamento(andando('t-b', 1), { andamento: andando('t-a', 5), encerrados: [] }, -1, [])?.id).toBe('t-b');
  });
  it('conta o descarte ao PC uma vez, mesmo que ele só volte depois', async () => {
    callRpc.mockRejectedValue(new TypeError('Network request failed'));
    definirAtivo(andando('t-a', 0)); definirAtivo(null);
    await sincronizarAndamento(pc);
    callRpc.mockClear();
    callRpc.mockResolvedValue({ andamento: null, encerrados: ['t-a'] });
    await sincronizarAndamento(pc); await sincronizarAndamento(pc);
    expect(callRpc.mock.calls.map((c) => (c[2] as { encerrou?: string }).encerrou)).toEqual(['t-a', undefined]);
  });
  it('pega o treino que começou no PC', async () => {
    callRpc.mockResolvedValue({ andamento: andando('t-pc', 4), encerrados: [] });
    await sincronizarAndamento(pc);
    expect(treinoAtivoAgora()).toMatchObject({ id: 't-pc', rev: 4 });
    definirAtivo({ ...treinoAtivoAgora()!, nome: 'mudou' });
    expect(treinoAtivoAgora()?.rev).toBe(5);
  });
});
