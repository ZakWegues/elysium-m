import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Desejo, JogoGratis, JogoNaTela, RetratoJogos } from '../src/lib/rpc';

const chamadas: { metodo: string; params: Record<string, unknown> }[] = [];
let responde: (metodo: string, params: Record<string, unknown>) => unknown = () => { throw new Error('sem rede'); };
vi.mock('../src/lib/rpc', () => {
  class RpcHttpError extends Error { constructor(readonly status: number, m: string) { super(m); } }
  return { RpcHttpError, callRpc: async (_p: unknown, metodo: string, params: Record<string, unknown> = {}) => { chamadas.push({ metodo, params }); return responde(metodo, params); } };
});
vi.mock('../src/lib/aviso', () => ({ avisar: vi.fn() }));
vi.mock('../src/lib/telaDiag', () => ({ diagTela: () => {}, erroCurto: String }));

import { RpcHttpError } from '../src/lib/rpc';
import { definirPcAtivo } from '../src/lib/pcAtivo';
import { comFila, comPrecos, mudarDesejo, ofertasDe } from '../src/lib/jogos';
import * as loja from '../src/lib/jogos';
import { ateQuando, coresDaCapa, dadoDoJogo, espaco, horaDaCopia, lerAlvo, LUME, meusJogos, oDoTopo, ORDEM_DO_LUME, placarDoJogo, POUCOS, quandoFoi, reais, tempoJogado } from '../src/lib/jogosTexto';
import { arteDeJogos } from '../src/lib/jogosArte';
import { lerBusca, lerGratis, lerPreco, lerPromocoes } from '../src/lib/lojasDeJogos';

const H = 3_600_000, D = 24 * H, agora = new Date(2026, 11, 24, 12, 0).getTime(), pairing = { token: 't' } as never;
const jogo = (id: string, o: Partial<JogoNaTela> = {}): JogoNaTela => ({ id, nome: id, loja: 'steam', bytes: null, ultimaVez: null, total: 0, semana: 0, maior: 0, favorito: false, escondido: false, aberto: false, ...o });
const desejo = (appid: number, o: Partial<Desejo> = {}): Desejo => ({ appid, nome: `J${appid}`, imagem: null, alvo: null, preco: 50, de: 100, desconto: 50, em: 1, sabe: null, ...o });
const gratis = (nome: string, o: Partial<JogoGratis> = {}): JogoGratis => ({ nome, de: 90, inicio: agora - D, fim: agora + D, imagem: null, url: 'https://x', surpresa: false, ...o });

describe('Jogos: palavras e contas', () => {
  it('tempo, dia, espaço e preço em palavras simples', () => {
    expect([20_000, 45 * 60_000, H, 3 * H + 20 * 60_000, 11 * H + 40 * 60_000].map(tempoJogado)).toEqual(['menos de 1 min', '45 min', '1 h', '3 h 20 min', '11 h']);
    expect([0, 1, 5, 40].map((d) => quandoFoi(agora - d * D, agora))).toEqual(['hoje', 'ontem', 'há 5 dias', '14 de nov']);
    expect([agora + H, agora + D, agora + 3 * D, agora + 12 * D].map((t) => ateQuando(t, agora))).toEqual(['hoje, 13h', 'amanhã, 12h', 'domingo, 12h', '5 de jan de 2027']);
    expect(horaDaCopia(agora - 2 * H, agora)).toBe('hoje, 10:00');
    expect(horaDaCopia(agora - 4 * D, agora)).toBe('há 4 dias');
    expect([espaco(3.5 * 2 ** 30), espaco(90 * 2 ** 30), espaco(300 * 2 ** 20)]).toEqual(['3,5 GB', '90 GB', '300 MB']);
    expect([reais(0), reais(9.9), reais(1234.5)]).toEqual(['De graça', 'R$ 9,90', 'R$ 1.234,50']);
    expect(['', '49,90', '49.90', '1.000', '1.000,50', '0', 'abc'].map(lerAlvo)).toEqual([null, 49.9, 49.9, 1000, 1000.5, undefined, undefined]);
  });
  it('o topo: aberto, último jogado, de graça ou qualquer um; sem o PC nada está aberto', () => {
    const jogos = [jogo('a', { ultimaVez: 5 }), jogo('b', { ultimaVez: 9, aberto: false }), jogo('c', { aberto: true }), jogo('d', { ultimaVez: 99, escondido: true })];
    expect(oDoTopo({ jogos }, [], true)).toMatchObject({ tipo: 'jogando', jogo: { id: 'c' } });
    expect(oDoTopo({ jogos }, [], false)).toMatchObject({ tipo: 'ultimo', jogo: { id: 'b' } });
    expect(oDoTopo({ jogos: [jogo('x')] }, [gratis('Mystery', { surpresa: true }), gratis('G')], true)).toMatchObject({ tipo: 'gratis', jogo: { nome: 'G' } });
    expect(oDoTopo({ jogos: [jogo('x')] }, [], true)).toMatchObject({ tipo: 'pronto', jogo: { id: 'x' } });
    expect(oDoTopo(null, [], false)).toBeNull();
  });
  it('com poucos jogos o do topo não se repete embaixo; com muitos, ou procurando, ele aparece', () => {
    const n = (q: number) => Array.from({ length: q }, (_, i) => jogo(`j${i}`, { ultimaVez: i + 1 })), base = { busca: '', ordem: 'ultimo' as const, escondidos: false, topo: 'j0' };
    expect(meusJogos(n(POUCOS), base).map((j) => j.id)).toEqual(['j3', 'j2', 'j1']);
    expect(meusJogos(n(POUCOS + 1), base)).toHaveLength(POUCOS + 1);
    expect(meusJogos(n(2), { ...base, busca: 'J0' }).map((j) => j.id)).toEqual(['j0']);
    expect(meusJogos([jogo('Ação', { escondido: true }), jogo('b')], { ...base, busca: 'acao' }).map((j) => j.id)).toEqual(['Ação']);
    expect(meusJogos([jogo('a', { total: 9 }), jogo('b', { total: 5, favorito: true })], { ...base, ordem: 'mais' }).map((j) => j.id)).toEqual(['b', 'a']);
  });
  it('um dado por jogo', () => {
    expect(dadoDoJogo(jogo('a', { aberto: true }), 'ultimo', true)).toBe('Aberto agora');
    expect(dadoDoJogo(jogo('a', { aberto: true, ultimaVez: agora }), 'ultimo', false, agora)).toBe('Hoje');
    expect(dadoDoJogo(jogo('a'), 'mais', true)).toBe('Sem tempo ainda');
  });
  it('os nove do Lume, com placar e desenho; no Básico nenhum desenho tem rosa', () => {
    const p = { partidas: 5, vitorias: 3, derrotas: 2, recorde: 512, ultima: { em: 1, texto: '' } };
    expect(ORDEM_DO_LUME.map((id) => [id, placarDoJogo(id, p)])).toMatchObject([['xadrez', 'Ganhou 3 de 5'], ['damas', 'Ganhou 3 de 5'], ['geoguessr', '5 partidas'], ['poker', '5 partidas'], ['sudoku', 'Ganhou 3 de 5'], ['2048', 'Recorde: 512'], ['termo', 'Ganhou 3 de 5'], ['minado', 'Ganhou 3 de 5'], ['paciencia', '5 partidas']]);
    for (const id of ORDEM_DO_LUME) { expect(placarDoJogo(id, undefined)).toBe(LUME[id].frase); expect(arteDeJogos(id, true)).toMatch(/^<svg.*<\/svg>$/); }
    for (const id of [...ORDEM_DO_LUME, 'controle'] as const) expect(arteDeJogos(id, false), id).not.toMatch(/#ff9[0-9a-f]c|#c93b80|#7e1f4e|#ffd1e6/i);
  });
  it('qualquer cor de capa deixa a letra branca e o botão legíveis', () => {
    const luz = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
    for (const c of ['#FFFFFF', '#000000', '#FFFF00', '#00FF00', '#0000FF', '#FF0000', '#7F7F7F', '#1F8FB8']) {
      const { fundo, luz: l } = coresDaCapa([c]);
      for (const f of fundo) expect(1.05 / (luz(f) + 0.05), c).toBeGreaterThan(4.5);
      expect((luz(l) + 0.05) / (luz('#14101a') + 0.05), c).toBeGreaterThan(4.5);
    }
  });
});

describe('Jogos: lojas lidas direto do celular', () => {
  it('Epic: de graça é quem paga 0; metade do preço não é', () => {
    const o = (paga: number) => ({ promotionalOffers: [{ startDate: '2026-12-20T16:00:00Z', endDate: '2026-12-31T16:00:00Z', discountSetting: { discountPercentage: paga } }] });
    const j = { data: { Catalog: { searchStore: { elements: [
      { title: 'Um', promotions: { promotionalOffers: [o(0)], upcomingPromotionalOffers: [] }, price: { totalPrice: { originalPrice: 5999, currencyCode: 'BRL', currencyInfo: { decimals: 2 } } }, keyImages: [{ type: 'OfferImageTall', url: 'https://cdn1.epicgames.com/1.jpg' }], catalogNs: { mappings: [{ pageSlug: 'um-abc' }] } },
      { title: 'Meio', promotions: { promotionalOffers: [o(50)], upcomingPromotionalOffers: [] } }, { title: 'Sem', promotions: null },
    ] } } } };
    expect(lerGratis(j)).toMatchObject([{ nome: 'Um', de: 59.99, imagem: 'https://cdn1.epicgames.com/1.jpg', url: 'https://store.epicgames.com/pt-BR/p/um-abc', surpresa: false }]);
    expect(lerGratis('lixo')).toEqual([]);
    // Preço em dólar não vira "R$", e imagem de fora das lojas não é buscada.
    const x = structuredClone(j).data.Catalog.searchStore.elements[0]!;
    x.price!.totalPrice.currencyCode = 'USD'; x.keyImages![0]!.url = 'https://epicgames.com.outro.test/1.jpg';
    expect(lerGratis({ data: { Catalog: { searchStore: { elements: [x] } } } })).toMatchObject([{ nome: 'Um', de: null, imagem: null }]);
  });
  it('Steam: só preço em real, sem repetir, da maior para a menor', () => {
    const i = (o: object) => ({ id: 10, type: 0, name: 'A', discount_percent: 40, final_price: 5990, original_price: 9990, currency: 'BRL', ...o });
    const l = lerPromocoes({ specials: { items: [i({}), i({ id: 11, name: 'B', currency: 'USD' }), i({ id: 12, name: 'C', discount_percent: 80 })] }, top_sellers: { items: [i({ name: 'Á' }), i({ id: 13, name: 'D', discount_percent: 10 })] } });
    expect(l.map((x) => [x.nome, x.desconto, x.preco])).toEqual([['C', 80, 59.9], ['A', 40, 59.9]]);
    expect(lerPreco({ 7: { data: { price_overview: { final: 1000, initial: 2000, discount_percent: 50, currency: 'BRL' } } } }, 7)).toEqual({ preco: 10, de: 20, desconto: 50 });
    expect(lerPreco({ 7: { data: { price_overview: { final: 1000, currency: 'EUR' } } } }, 7)).toBeNull();
    expect(lerBusca({ items: [{ type: 'app', id: 1, name: 'X', tiny_image: 'http://x', price: { final: 100, initial: 100, currency: 'BRL' } }, { type: 'sub', id: 2, name: 'Y' }] })).toEqual([{ appid: 1, nome: 'X', imagem: null, preco: 1, de: 1 }]);
  });
  it('o que venceu some, e a hora é a da loja mais velha', () => {
    const o = ofertasDe({ gratis: { em: 50, itens: [gratis('fim', { fim: agora - 1 }), gratis('ja'), gratis('depois', { inicio: agora + H })] }, promocoes: { em: 20, itens: [{ nome: 'v', desconto: 50, preco: 1, ate: agora - 1 }, { nome: 'p', desconto: 50, preco: 1 }] } }, agora, true);
    expect([o.gratis.map((x) => x.nome), o.emBreve.map((x) => x.nome), o.promocoes.map((x) => x.nome), o.em, o.velha]).toEqual([['ja'], ['depois'], ['p'], 20, true]);
  });
});

describe('Jogos: cópia no aparelho e fila dos desejos', () => {
  const RETRATO: RetratoJogos = { jogando: null, destaque: null, jogos: [jogo('a', { ultimaVez: 3 })], achados: [], desejos: [desejo(1), desejo(2)], ofertas: { gratis: [], emBreve: [], promocoes: [], em: null, velha: false }, contaDesde: null };
  const guardado = () => (globalThis as unknown as { __asyncStorage: Map<string, string> }).__asyncStorage;
  let n = 0;
  beforeEach(() => { chamadas.length = 0; definirPcAtivo(`pc${++n}`, false); });
  const lida = (chave = `elysium.jogos__pc${n}`) => JSON.parse(guardado().get(chave) ?? 'null');

  it('a fila põe, muda o preço e tira por cima do que o PC mandou', () => {
    expect(comFila([desejo(1), desejo(2)], [{ appid: 1, desejo: null }, { appid: 2, desejo: desejo(2, { alvo: 30 }) }, { appid: 3, desejo: desejo(3) }]).map((d) => [d.appid, d.alvo])).toEqual([[3, null], [2, 30]]);
    expect(comPrecos([desejo(1), desejo(2), desejo(3)], new Map([[1, { preco: 5, de: 10, desconto: 50 }], [2, null]]), 9).map((d) => [d.preco, d.em])).toEqual([[5, 9], [null, 9], [50, 1]]);
  });
  it('com o PC guarda a cópia com a hora; sem ele a cópia fica e a tela sabe', async () => {
    responde = (m) => (m === 'jogos.estado' ? RETRATO : { placares: { xadrez: { partidas: 1, vitorias: 1, derrotas: 0, recorde: null, ultima: { em: 1, texto: 'ok' } } } });
    await loja.atualizarJogos(pairing);
    expect(lida()).toMatchObject({ meus: { jogos: [{ id: 'a' }] }, desejos: [{ appid: 1 }, { appid: 2 }], placares: { xadrez: { vitorias: 1 } } });
    expect(Date.now() - lida().em).toBeLessThan(5000);
    responde = () => { throw new Error('sem rede'); };
    await loja.atualizarJogos(pairing);
    expect(lida().meus.jogos).toHaveLength(1);
  });
  it('o coração sem o PC espera na fila e sobe quando ele volta; o que ele recusou sai', async () => {
    responde = () => { throw new Error('sem rede'); };
    await loja.atualizarJogos(pairing);
    await mudarDesejo(pairing, 7, desejo(7, { alvo: 20 }));
    await mudarDesejo(pairing, 1, null);
    await mudarDesejo(pairing, 8, desejo(8));
    expect(chamadas.filter((c) => c.metodo !== 'jogos.estado')).toEqual([]);
    expect(lida().fila).toHaveLength(3);
    responde = (m, p) => {
      if (m === 'jogos.estado') return RETRATO;
      if (m === 'jogos.desejar' && p.appid === 8) throw new RpcHttpError(400, 'A Steam não conhece esse jogo.');
      return m === 'jogos.placarDoLume' ? { placares: {} } : { desejos: m === 'jogos.desejar' ? [desejo(7), desejo(1), desejo(2)] : [desejo(7), desejo(2)] };
    };
    chamadas.length = 0;
    await loja.atualizarJogos(pairing);
    expect(chamadas.map((c) => [c.metodo, c.params])).toEqual([['jogos.estado', {}], ['jogos.desejar', { appid: 7, alvo: 20 }], ['jogos.tirarDesejo', { appid: 1 }], ['jogos.desejar', { appid: 8, alvo: null }], ['jogos.placarDoLume', {}]]);
    expect(lida()).toMatchObject({ fila: [], desejos: [{ appid: 7 }, { appid: 2 }] });
  });
  it('a loja fora do ar no PC não perde o desejo', async () => {
    responde = (m) => { if (m === 'jogos.estado') return RETRATO; if (m === 'jogos.desejar') throw new RpcHttpError(400, 'Não consegui falar com a Steam. Tente de novo daqui a pouco.'); return { placares: {} }; };
    await loja.atualizarJogos(pairing);
    await mudarDesejo(pairing, 9, desejo(9));
    expect(lida().fila).toMatchObject([{ appid: 9 }]);
  });
});
