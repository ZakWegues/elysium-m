import { beforeEach, describe, expect, it, vi } from 'vitest';

// 21/12 (Etapa 4): o Estudo monta e corrige no aparelho; o que ele fez sobe quando o PC aparecer.
const { RpcHttpError, callRpc } = vi.hoisted(() => ({
  RpcHttpError: class extends Error { constructor(readonly status: number, msg: string) { super(msg); } },
  callRpc: vi.fn(),
}));
vi.mock('../src/lib/rpc', () => ({ callRpc: (...a: unknown[]) => callRpc(...a), RpcHttpError }));
const { gerarSozinha, temChaves } = vi.hoisted(() => ({ gerarSozinha: vi.fn(), temChaves: vi.fn() }));
vi.mock('../src/lib/elySozinha', () => ({ gerarSozinha, temChaves, fraseDoErro: String }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { _zerarEstudo, carregarEstudo, corrigirRedacao, definirSessao, escolherProva, estudoAgora, guardarOutraExplicacao, guardarRascunho, marcarLeitura, registrarSessao, responderCartao, sincronizarEstudo, type SessaoAtiva } from '../src/lib/estudoLocal';
import {
  cartoesDeHoje, COPIA_VAZIA, copiaComCartao, copiaComSessao, corrigir, diaDe, fasesDe, montar, PACOTE,
  porMateria, proximaFase, semana, temaDe, temaDoDia, temasFracos, TEMAS_ESTUDO, type SessaoFeita,
} from '../src/lib/estudoSessao';
import type { Pairing } from '../src/lib/pairing';
import type { CopiaEstudo } from '../src/lib/rpc';

const pc = { ip: '1.2.3.4', port: 4200, token: 'x' } as unknown as Pairing;
const T0 = new Date(2026, 11, 21, 15).getTime();
const DIA = 86_400_000;
const copia = (m: Partial<CopiaEstudo> = {}): CopiaEstudo => ({ ...COPIA_VAZIA, dia: diaDe(T0), ...m });
const feita = (id: string, m: Partial<SessaoFeita> = {}): SessaoFeita => ({ id, tipo: 'tema', prova: 'fuvest', em: T0, respostas: [
  { id: 'q1', tema: 'hist-idade-media', acertou: true },
  { id: 'q2', tema: 'hist-idade-media', acertou: false, questao: { e: 'Pergunta', a: ['a', 'b', 'c', 'd', 'e'], c: 2, x: 'Porque sim' } },
], ...m });

describe('conteúdo pronto', () => {
  it('todo tema tem resumo, questões válidas e vídeos do YouTube', () => {
    expect(TEMAS_ESTUDO.length).toBe(Object.keys(PACOTE.temas).length);
    for (const t of TEMAS_ESTUDO) {
      const c = PACOTE.temas[t.id]!;
      expect(c.t.length, t.id).toBeGreaterThan(400);
      expect(c.q.length, t.id).toBeGreaterThanOrEqual(3);
      for (const q of c.q) { expect(q.a, q.id).toHaveLength(5); expect(new Set(q.a).size, q.id).toBe(5); expect(q.c).toBeGreaterThanOrEqual(0); expect(q.c).toBeLessThan(5); expect(q.x.length, q.id).toBeGreaterThan(10); }
      expect(c.v.length, t.id).toBeGreaterThanOrEqual(2);
      for (const v of c.v) expect(v.url).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
    }
    for (const o of PACOTE.obras) expect(o.q, o.id).toHaveLength(5);
  });

  it('o gabarito não fica sempre na mesma letra', () => {
    const letras = Object.values(PACOTE.temas).flatMap((t) => t.q.map((q) => q.c));
    for (let l = 0; l < 5; l++) expect(letras.filter((x) => x === l).length / letras.length, `letra ${l}`).toBeGreaterThan(0.08);
  });
});

describe('montar sem internet', () => {
  it('cada tipo dá a quantidade certa, sem questão repetida', () => {
    const casos: [Parameters<typeof montar>[0], number][] = [
      [{ tipo: 'materia' }, 10], [{ tipo: 'materia', materia: 'hist' }, 10],
      [{ tipo: 'leitura', obra: PACOTE.obras[0]!.id }, 5], [{ tipo: 'matematica', tipos: [], nivel: 2, quantidade: 10 }, 10], [{ tipo: 'tema', tema: 'mat-estatistica' }, 8],
    ];
    for (const [p, n] of casos) { const q = montar(p, copia()); expect(q, JSON.stringify(p)).toHaveLength(n); expect(new Set(q.map((x) => x.id)).size).toBe(n); expect(q.every((x) => temaDe(x.tema))).toBe(true); }
    expect(montar({ tipo: 'erros' }, copia())).toEqual([]);
    const hist = montar({ tipo: 'materia', materia: 'hist' }, copia());
    expect(hist.every((q) => temaDe(q.tema)!.materia === 'hist')).toBe(true);
  });

  it('tema de Matemática mistura o banco com o gerador, para não acabar', () => {
    const doBanco = new Set(PACOTE.temas['mat-estatistica']!.q.map((q) => q.id));
    expect(montar({ tipo: 'tema', tema: 'mat-estatistica' }, copia()).filter((q) => doBanco.has(q.id))).toHaveLength(5);
  });

  it('as que ele já viu ficam por último', () => {
    const tema = 'hist-idade-media'; const todas = PACOTE.temas[tema]!.q;
    const extra = Array.from({ length: 8 }, (_, i) => ({ ...todas[0]!, id: `ia-${i}`, tema }));
    const vistas = Object.fromEntries(todas.map((q) => [q.id, 1]));
    expect(montar({ tipo: 'tema', tema }, copia({ vistas }), extra).every((q) => q.id.startsWith('ia-'))).toBe(true);
  });
});

describe('contas do desempenho', () => {
  it('corrige: em branco conta como erro, nem vista não conta', () => {
    const qs = montar({ tipo: 'materia' }, copia()).slice(0, 3);
    const s = corrigir({ id: 'c-1', tipo: 'mini', prova: 'fuvest', questoes: qs }, { [qs[0]!.id]: qs[0]!.c, [qs[1]!.id]: null }, T0);
    expect(s.respostas.map((r) => r.acertou)).toEqual([true, false]);
    expect(s.respostas[1]!.questao?.c).toBe(qs[1]!.c);
  });

  it('a sessão entra na cópia: placar, caderno de erros, histórico e plano do dia', () => {
    const plano = [{ id: 'b1', tipo: 'tema', tema: 'hist-idade-media', titulo: 'x', detalhe: '', feito: false, essencial: true }] as unknown as CopiaEstudo['plano'];
    const c = copiaComSessao(copia({ plano }), feita('c-1'));
    expect(c.temas['hist-idade-media']).toMatchObject({ ok: 1, n: 2 });
    expect(c.erros.map((e) => e.id)).toEqual(['q2']);
    expect(c.historico).toEqual([{ tipo: 'tema', prova: 'fuvest', ok: 1, n: 2, em: T0 }]);
    expect(c.plano[0]!.feito).toBe(true);
  });

  it('semana e variação só com respostas bastantes', () => {
    const h = (dias: number, ok: number, n: number) => ({ tipo: 'materia' as const, prova: 'fuvest' as const, ok, n, em: T0 - dias * DIA });
    expect(semana([h(1, 8, 10), h(9, 6, 10)], T0)).toEqual({ ok: 8, n: 10, variacao: 20 });
    expect(semana([h(1, 8, 10), h(9, 3, 5)], T0).variacao).toBeNull();
  });

  it('fracos, tema do dia e matérias', () => {
    const temas = { 'hist-idade-media': { ok: 1, n: 4, em: T0 }, 'bio-genetica': { ok: 2, n: 4, em: T0 }, 'geo-cartografia': { ok: 0, n: 2, em: T0 } };
    expect(temasFracos(temas).map((t) => t.id)).toEqual(['hist-idade-media', 'bio-genetica']);
    expect(temaDoDia(copia({ temas }), T0).id).toBe('hist-idade-media');
    expect(temaDoDia(copia(), T0).id).not.toBe(temaDoDia(copia(), T0 + DIA).id);
    expect(porMateria(temas).find((m) => m.id === 'hist')).toMatchObject({ ok: 1, n: 4, vistos: 1 });
  });

  it('cartão certo volta mais tarde, errado volta amanhã', () => {
    const c = copia({ cartoes: [{ id: 'k', frente: 'f', verso: 'v', caixa: 2, proxima: '2026-12-20' }, { id: 'z', frente: 'f', verso: 'v', caixa: 1, proxima: '2026-12-24' }] });
    expect(cartoesDeHoje(c, T0).map((k) => k.id)).toEqual(['k']);
    expect(copiaComCartao(c, 'k', 3, T0).cartoes[0]!.proxima > '2026-12-24').toBe(true);
    expect(copiaComCartao(c, 'k', 1, T0).cartoes[0]).toMatchObject({ caixa: 1, proxima: '2026-12-22' });
  });

  it('data oficial entra no lugar da previsão da mesma fase', () => {
    const p = PACOTE.provas.find((x) => x.id === 'fuvest')!; const ano = p.fases[0]!.data.slice(0, 4);
    const f = fasesDe(p, [{ prova: 'Fuvest', fase: '1ª fase', data: `${ano}-11-15` }]);
    expect(f[0]).toMatchObject({ data: `${ano}-11-15`, previsao: false });
    expect(f[1]!.previsao).toBe(true);
    expect(proximaFase('fuvest', [], T0)!.dias).toBeGreaterThan(0);
  });
});

describe('guardar e subir', () => {
  const metodos = () => callRpc.mock.calls.map((c) => c[1] as string);
  const fila = async () => (JSON.parse((await AsyncStorage.getItem('estudo-fila')) ?? '[]') as { metodo: string }[]).map((o) => o.metodo);
  beforeEach(async () => { callRpc.mockReset(); await AsyncStorage.clear(); _zerarEstudo(); await carregarEstudo(); });

  it('sem PC conta aqui e espera; com ele de volta sobe na ordem, uma vez', async () => {
    callRpc.mockRejectedValue(new TypeError('Network request failed'));
    await registrarSessao(pc, feita('c-1'));
    await marcarLeitura(pc, 'geografia', true);
    await responderCartao(pc, 'k', 3);
    expect(estudoAgora()).toMatchObject({ fila: 3, semPc: true });
    expect(estudoAgora().copia.temas['hist-idade-media']!.n).toBe(2);
    expect(await fila()).toEqual(['estudo.registrar', 'estudo.marcarLeitura', 'cartoes.responder']);
    callRpc.mockReset(); callRpc.mockImplementation(async (_p: unknown, m: string) => (m === 'estudo.copia' ? copia({ lidas: ['geografia'] }) : { ok: true }));
    expect(await sincronizarEstudo(pc)).toBe(true);
    await sincronizarEstudo(pc);
    expect(metodos()).toEqual(['estudo.registrar', 'estudo.marcarLeitura', 'cartoes.responder', 'estudo.copia', 'estudo.copia']);
    expect(callRpc.mock.calls[2]![2]).toMatchObject({ id: 'k', op: expect.stringMatching(/^op-/) });
    expect(estudoAgora()).toMatchObject({ fila: 0, semPc: false });
  });

  it('PC antigo (404) não perde a sessão; dado inválido (400) e cartão apagado (404) não travam a fila', async () => {
    callRpc.mockRejectedValue(new RpcHttpError(404, 'método desconhecido'));
    await registrarSessao(pc, feita('c-1'));
    expect(await fila()).toEqual(['estudo.registrar']);
    callRpc.mockImplementation(async (_p: unknown, m: string) => { if (m === 'estudo.copia') return copia(); throw new RpcHttpError(m === 'estudo.registrar' ? 400 : 404, 'não'); });
    await responderCartao(pc, 'sumiu', 2);
    expect(await fila()).toEqual([]);
  });

  it('o app fechou entre guardar o resultado e apagar a sessão: não soma de novo ao abrir', async () => {
    callRpc.mockRejectedValue(new TypeError('Network request failed'));
    const s: SessaoAtiva = { id: 'c-7', tipo: 'materia', titulo: 'x', prova: 'fuvest', questoes: montar({ tipo: 'materia' }, copia()), i: 0, resp: {}, inicio: T0, fimEm: null };
    definirSessao(s);
    await registrarSessao(pc, feita('c-7'));
    await registrarSessao(pc, feita('c-7'));
    expect(await fila()).toEqual(['estudo.registrar']);
    expect(estudoAgora().copia.temas['hist-idade-media']!.n).toBe(2);
    _zerarEstudo(); await carregarEstudo();
    expect(estudoAgora().sessao).toBeNull();
    expect(estudoAgora().fila).toBe(1);
  });

  it('redação sem o PC: o celular corrige, guarda e sobe com o mesmo id', async () => {
    const texto = 'palavra '.repeat(60).trim();
    const nota = JSON.stringify({ criterios: [{ nota: 15 }, { nota: 10 }, { nota: 10 }], trechos: [], melhorar: [], resumo: 'ok' });
    callRpc.mockRejectedValue(new TypeError('Network request failed'));
    temChaves.mockResolvedValue(false);
    await expect(corrigirRedacao(pc, { prova: 'fuvest', texto })).rejects.toThrow('Network');
    temChaves.mockResolvedValue(true); gerarSozinha.mockResolvedValue(nota);
    const c = await corrigirRedacao(pc, { prova: 'fuvest', texto });
    await vi.waitFor(() => expect(estudoAgora().semPc).toBe(true));
    expect(c).toMatchObject({ nota: 35, max: 50 });
    expect(estudoAgora().copia.redacoes).toMatchObject([{ id: c.id, nota: 35, prova: 'fuvest' }]);
    callRpc.mockReset(); callRpc.mockImplementation(async (_p: unknown, m: string) => (m === 'estudo.copia' ? copia() : {}));
    await sincronizarEstudo(pc);
    expect(callRpc.mock.calls[0]).toMatchObject([pc, 'estudo.redacao', { id: c.id, pronta: { nota: 35 } }, { timeoutMs: 150000 }]);
  });

  it('redação: se o PC respondeu que não deu, ou se é foto, o celular não corrige por conta', async () => {
    temChaves.mockResolvedValue(true);
    callRpc.mockRejectedValue(new RpcHttpError(400, 'curta demais'));
    await expect(corrigirRedacao(pc, { prova: 'enem', texto: 'x' })).rejects.toThrow('curta demais');
    callRpc.mockRejectedValue(new TypeError('Network request failed'));
    await expect(corrigirRedacao(pc, { prova: 'enem', imagem: { mime: 'image/jpeg', base64: 'x' } })).rejects.toThrow('Network');
    expect(gerarSozinha).not.toHaveBeenCalled();
  });

  it('a outra explicação guardada aqui não some quando a cópia do PC chega', async () => {
    guardarOutraExplicacao('hist-idade-media', 'De outro jeito');
    callRpc.mockResolvedValue(copia({ outras: { 'hist-brasil-colonia': 'Do PC' } }));
    await sincronizarEstudo(pc);
    expect(estudoAgora().copia.outras).toEqual({ 'hist-idade-media': 'De outro jeito', 'hist-brasil-colonia': 'Do PC' });
  });

  it('sessão pela metade, prova escolhida e rascunho sobrevivem a fechar o app', async () => {
    const s: SessaoAtiva = { id: 'c-9', tipo: 'mini', titulo: 'Mini-simulado', prova: 'enem', questoes: montar({ tipo: 'materia' }, copia()), i: 4, resp: {}, inicio: T0, fimEm: T0 + 1 };
    definirSessao(s); escolherProva('enem'); guardarRascunho('livre-enem', 'Texto');
    await Promise.resolve();
    _zerarEstudo(); expect(estudoAgora().sessao).toBeNull();
    await carregarEstudo();
    expect(estudoAgora().sessao).toMatchObject({ id: 'c-9', i: 4 });
    expect(estudoAgora()).toMatchObject({ prova: 'enem', rascunhos: { 'livre-enem': 'Texto' } });
  });
});
