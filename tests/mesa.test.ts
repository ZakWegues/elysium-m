import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-clipboard', () => ({ setStringAsync: async () => true, getStringAsync: async () => '' }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));
const chamadas: { m: string; p: unknown; o: unknown }[] = [];
vi.mock('../src/lib/rpc', () => ({ callRpc: async (_p: unknown, m: string, p: unknown, o: unknown) => { chamadas.push({ m, p, o }); return m === 'screen.screenshot' ? { message: 'ok' } : {}; } }));
vi.mock('../src/lib/telemetry', () => ({ openTelemetryStream: () => () => {} }));

const { acentoDaCapa, andamentoDaMesa, ehNavegador, executarAtalho, layoutDaMesa, luzDoAtalho, nomeCurto, posicaoAgora, proximoDeHoje, teclaQueCabe, teclasDoAtalho, tempo } = await import('../src/lib/mesa');
const pc = { endpoints: ['192.168.0.2'], activeIp: '192.168.0.2', port: 4200, token: 't' };

describe('Modo Mesa (25/11)', () => {
  it('o relógio da música anda só tocando e para no fim', () => {
    const m = { pos: 10, posEm: 1_000, dur: 200, tocando: true };
    expect(posicaoAgora(m, 6_000)).toBe(15);
    expect(posicaoAgora({ ...m, tocando: false }, 60_000)).toBe(10);
    expect(posicaoAgora({ ...m, posEm: 0 }, 60_000)).toBe(10);
    expect(posicaoAgora(m, 10_000_000)).toBe(200);
  });

  it('tempo em m:ss e h:mm:ss', () => {
    expect(tempo(0)).toBe('0:00');
    expect(tempo(187.9)).toBe('3:07');
    expect(tempo(3729)).toBe('1:02:09');
  });

  it('o layout segue o jeito do celular', () => {
    expect(layoutDaMesa(390, 844)).toEqual({ deitado: false, colunas: 4 });
    expect(layoutDaMesa(844, 390)).toEqual({ deitado: true, colunas: 4 });
    // A página de 4 × 4 cabe inteira: deitado, a altura manda; em pé, quase quadrada.
    const d = teclaQueCabe(430, 300, 8);
    expect(d.lado * 4 + 24).toBeLessThanOrEqual(430);
    expect(d.alto * 4 + 24).toBeLessThanOrEqual(300);
    expect(teclaQueCabe(361, 0, 8)).toEqual({ lado: 84, alto: 72 });
    expect(ehNavegador('Chrome')).toBe(true);
    expect(ehNavegador('SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify')).toBe(false);
  });

  it('teclas de um atalho', () => {
    expect(teclasDoAtalho('Ctrl + Shift+Esc')).toEqual(['ctrl', 'shift', 'esc']);
    expect(teclasDoAtalho('a+'.repeat(20)).length).toBe(8);
  });

  it('cada atalho vira a chamada certa', async () => {
    chamadas.length = 0;
    await executarAtalho(pc, { id: '1', tipo: 'acao', rotulo: 'Bloquear', icone: 'lock', valor: 'bloquear' }, null);
    await executarAtalho(pc, { id: '2', tipo: 'acao', rotulo: 'Mic', icone: 'mic', valor: 'microfone' }, { volume: 50, mudo: false, micMudo: true });
    await executarAtalho(pc, { id: '3', tipo: 'teclas', rotulo: 'TM', icone: 'zap', valor: 'ctrl+shift+esc' }, null);
    await executarAtalho(pc, { id: '4', tipo: 'acao', rotulo: 'Área', icone: 'monitor', valor: 'area' }, null);
    expect(chamadas.map((c) => c.m)).toEqual(['power.control', 'microfone.mudo', 'input.combo', 'input.combo']);
    expect(chamadas[0]).toMatchObject({ p: { operation: 'lock' }, o: { confirmed: true } });
    expect(chamadas[1].p).toEqual({ mudo: false });
    expect(chamadas[2].p).toEqual({ keys: ['ctrl', 'shift', 'esc'] });
    expect(chamadas[3].p).toEqual({ keys: ['win', 'd'] });
  });

  it('cor da capa escura demais fica a do tema', () => {
    expect(acentoDaCapa('#000000', '#abc')).toBe('#abc');
    expect(acentoDaCapa('#ff6a3d', '#abc')).toBe('#ff6a3d');
    expect(acentoDaCapa('', '#abc')).toBe('#abc');
  });

  it('nome curto da saída de som', () => {
    expect(nomeCurto('SAMSUNG (NVIDIA High Definition Audio)')).toBe('SAMSUNG');
    expect(nomeCurto('Fones')).toBe('Fones');
  });
});

describe('Modo Mesa colorido (23/12)', () => {
  const T0 = new Date(2026, 11, 23, 15, 0).getTime(), MIN = 60_000;
  const nada = { foco: null, timer: null, diferenca: 0 };
  const serie = (feita: boolean) => ({ tipo: 'normal' as const, kg: 20, reps: 10, feita });
  const treino = { id: 't', nome: 'Treino A', inicio: T0 - 12 * MIN, ultimaSerieEm: T0 - MIN, descansoAte: null as number | null, descansoTotal: 0, exercicios: [{ nome: 'Supino', descansoS: 90, series: [serie(true), serie(true), serie(false), serie(false)] }] };

  it('uma coisa só na faixa: treino, depois foco, depois timer', () => {
    const foco = { ate: T0 + 10 * MIN, minutos: 25 }, timer = { nome: 'Macarrão', fimEm: T0 + 4 * MIN, duracaoMs: 8 * MIN };
    expect(andamentoDaMesa(treino, { foco, timer, diferenca: 0 }, T0)).toMatchObject({ tipo: 'treino', detalhe: '2 de 4 séries', ms: 12 * MIN, medida: 0.5 });
    expect(andamentoDaMesa({ ...treino, descansoAte: T0 + 45_000 }, nada, T0)).toMatchObject({ detalhe: 'Descanso', ms: 45_000 });
    expect(andamentoDaMesa(null, { foco, timer, diferenca: 0 }, T0)).toMatchObject({ tipo: 'foco', ms: 10 * MIN, medida: 0.6 });
    expect(andamentoDaMesa(null, { foco: null, timer, diferenca: 0 }, T0)).toMatchObject({ tipo: 'timer', titulo: 'Macarrão', ms: 4 * MIN, medida: 0.5 });
    expect(andamentoDaMesa(null, nada, T0)).toBeNull();
  });
  it('vencido não aparece, contando pelo relógio do PC; treino esquecido também não', () => {
    const foco = { ate: T0 + MIN, minutos: 25 };
    expect(andamentoDaMesa(null, { foco, timer: null, diferenca: 2 * MIN }, T0)).toBeNull();
    expect(andamentoDaMesa({ ...treino, ultimaSerieEm: T0 - 5 * 3600_000, inicio: T0 - 6 * 3600_000 }, nada, T0)).toBeNull();
  });
  it('a lâmpada só existe no que liga e desliga', () => {
    const som = { volume: 50, mudo: false, micMudo: true }, e = { som, midia: null, ...nada };
    expect(luzDoAtalho({ tipo: 'acao', valor: 'microfone' }, e)).toBe(false);
    expect(luzDoAtalho({ tipo: 'acao', valor: 'microfone' }, { ...e, som: { ...som, micMudo: null } })).toBeUndefined();
    expect(luzDoAtalho({ tipo: 'acao', valor: 'foco' }, { ...e, foco: { ate: T0 + MIN, minutos: 25 } }, T0)).toBe(true);
    expect(luzDoAtalho({ tipo: 'acao', valor: 'timer' }, e, T0)).toBe(false);
    expect(luzDoAtalho({ tipo: 'acao', valor: 'print' }, e)).toBeUndefined();
    expect(luzDoAtalho({ tipo: 'teclas', valor: 'f11' }, e)).toBeUndefined();
  });
  it('foco ligado: a mesma tecla desliga', async () => {
    const a = { id: 'f', tipo: 'acao' as const, rotulo: 'Foco 25 min', icone: 'target', valor: 'foco' };
    chamadas.length = 0;
    await executarAtalho(pc, a, null, true);
    await executarAtalho(pc, a, null, false);
    expect(chamadas.map((c) => c.m)).toEqual(['foco.stop', 'foco.start']);
  });
  it('sem resposta do PC a grade não vira lista vazia (um atalho novo apagaria os que estão lá)', () => {
    expect(readFileSync('src/components/mesa/GradeAtalhos.tsx', 'utf8')).not.toMatch(/setLista\(\[\]\)/);
  });
  it('o próximo compromisso é o de hoje que ainda não passou', () => {
    const painel = { geradoEm: T0, tarefas: [{ id: '1', texto: 'Já foi', prazo: T0 - MIN, feita: false }, { id: '2', texto: 'Feita', prazo: T0 + MIN, feita: true }], lembretes: [{ id: 'l', texto: 'Dentista', em: T0 + 30 * MIN }], rotinasHoje: [] } as never;
    expect(proximoDeHoje(painel, T0)).toMatchObject({ texto: 'Dentista', hora: '15h30' });
    expect(proximoDeHoje({ ...(painel as object), geradoEm: T0 - 2 * 86_400_000 } as never, T0)).toBeNull();
    expect(proximoDeHoje(null, T0)).toBeNull();
  });
});
