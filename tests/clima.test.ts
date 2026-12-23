import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// 22/12: o clima precisa aparecer com o PC fechado.
const { callRpc } = vi.hoisted(() => ({ callRpc: vi.fn() }));
vi.mock('../src/lib/rpc', () => ({ callRpc: (...a: unknown[]) => callRpc(...a) }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { climaDoAparelho, lerClima, lerLugares, lugaresSalvos, procurarCidade, tirarLugar, usarLugar } from '../src/lib/clima';
import type { Pairing } from '../src/lib/pairing';
import { climaGuardado, lerPrevisao, type Clima, type RespostaTempo } from '../src/lib/tempo';

const pc = { ip: '1.2.3.4', port: 4200, token: 'x' } as unknown as Pairing;
const AGORA = new Date(2026, 8, 18, 13, 20);
const previsao: RespostaTempo = {
  current: { temperature_2m: 21.6, weather_code: 61 },
  hourly: { time: Array.from({ length: 11 }, (_, i) => `2026-09-18T${13 + i}:00`), temperature_2m: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31], weather_code: Array(11).fill(3) },
  daily: { time: ['2026-09-18', '2026-09-19'], temperature_2m_max: [28, 26], temperature_2m_min: [18, 15], weather_code: [3, 0] },
};
const doPc = (): Clima => ({ cidade: 'Recife', temperatura: 25, max: 28, min: 18, descricao: 'nublado', icone: 'cloud', chuvaHoje: false, lat: -8.05, lon: -34.88, em: Date.now() });
const semPc = () => callRpc.mockRejectedValue(new TypeError('Network request failed'));
const internet = (j: unknown) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => j })));
const semInternet = () => vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Network request failed'); }));

beforeEach(async () => { vi.useFakeTimers(); vi.setSystemTime(AGORA); callRpc.mockReset(); await AsyncStorage.clear(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('22/12: clima sem depender do PC', () => {
  it('com o PC, usa o dele e guarda a cidade; com o PC fechado, consulta direto', async () => {
    callRpc.mockResolvedValue(doPc()); internet(previsao);
    expect((await lerClima(pc)).temperatura).toBe(25);
    expect(fetch).not.toHaveBeenCalled();
    semPc();
    expect(await lerClima(pc)).toMatchObject({ cidade: 'Recife', temperatura: 21.6, descricao: 'chuva', lat: -8.05 });
  });

  it('PC que não responde não prende a tela', async () => {
    callRpc.mockResolvedValue(doPc()); await lerClima(pc);
    callRpc.mockReturnValue(new Promise(() => {})); internet(previsao);
    const p = lerClima(pc);
    await vi.advanceTimersByTimeAsync(5000);
    expect((await p).temperatura).toBe(21.6);
  });

  it('sem saber a cidade diz isso; sem internet, a última leitura continua no aparelho', async () => {
    semPc(); semInternet();
    await expect(lerClima(pc)).rejects.toMatchObject({ motivo: 'sem-cidade' });
    callRpc.mockResolvedValue(doPc()); await lerClima(pc);
    semPc();
    await expect(lerClima(pc)).rejects.toMatchObject({ motivo: 'sem-rede' });
    expect((await climaDoAparelho())?.temperatura).toBe(25);
  });

  it('PC sem cidade definida responde só o motivo: não vira clima', async () => {
    callRpc.mockResolvedValue({ erro: 'sem-cidade' });
    await expect(lerClima(pc)).rejects.toMatchObject({ motivo: 'sem-cidade' });
    expect(await climaDoAparelho()).toBeNull();
  });

  it('troca de lugar com o PC fechado vale na hora e sobe quando ele volta', async () => {
    callRpc.mockResolvedValue(doPc()); await lerClima(pc);
    semPc(); internet(previsao);
    const olinda = { cidade: 'Olinda', regiao: 'Pernambuco, Brasil', lat: -8.01, lon: -34.85 };
    await usarLugar(olinda);
    expect(await climaDoAparelho()).toBeNull();
    expect((await lerClima(pc)).cidade).toBe('Olinda');
    expect(await lugaresSalvos()).toMatchObject({ atual: olinda, pendente: true, salvos: [{ cidade: 'Recife' }, olinda] });
    // O PC voltou: primeiro recebe a troca, depois responde o clima do lugar novo.
    callRpc.mockImplementation(async (_p: unknown, m: string, x: { atual: unknown; salvos: unknown[] }) =>
      (m === 'clima.lugares.guardar' ? { atual: x.atual, salvos: x.salvos } : { ...doPc(), ...olinda }));
    expect((await lerClima(pc)).temperatura).toBe(25);
    expect(callRpc.mock.calls.slice(-2).map((c) => c[1])).toEqual(['clima.lugares.guardar', 'weather.now']);
    expect((await lugaresSalvos()).pendente).toBeUndefined();
  });

  it('a lista do PC vale aqui, menos quando há mudança daqui esperando', async () => {
    const [r, o] = [{ cidade: 'Recife', lat: -8.05, lon: -34.88 }, { cidade: 'Olinda', lat: -8.01, lon: -34.85 }];
    callRpc.mockResolvedValue({ atual: r, salvos: [r, o] });
    expect((await lerLugares(pc)).salvos).toHaveLength(2);
    await tirarLugar(o);
    expect(await lerLugares(pc)).toMatchObject({ salvos: [r], tirados: [o] });
  });

  it('acha a cidade pelo nome', async () => {
    internet({ results: [{ name: 'Recife', latitude: -8.05, longitude: -34.88, admin2: 'Recife', admin1: 'Pernambuco', country: 'Brasil' }] });
    expect(await procurarCidade(' Recife ')).toEqual([{ cidade: 'Recife', lat: -8.05, lon: -34.88, regiao: 'Pernambuco, Brasil' }]);
    internet({});
    expect(await procurarCidade('xyzxyz')).toEqual([]);
  });

  it('a leitura guardada perde as horas que já passaram e vence no dia seguinte', () => {
    const c = lerPrevisao(previsao, 'Recife', AGORA);
    expect(c.horas!.map((h) => h.hora)).toEqual([14, 15, 16, 17, 18, 19]);
    const depois = climaGuardado(c, new Date(2026, 8, 18, 15, 5), 12)!;
    expect(depois.horas!.map((h) => h.hora)).toEqual([16, 17, 18, 19, 20, 21]);
    expect(depois.dia24![0].hora).toBe(16);
    expect(climaGuardado(c, new Date(2026, 8, 18, 17, 5), 3)).toBeNull();
    expect(climaGuardado(c, new Date(2026, 8, 19, 0, 5), 12)).toBeNull();
  });
});
