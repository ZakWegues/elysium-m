import { describe, expect, it } from 'vitest';
import { chanceDeLembrar, depoisDaResposta, diasAteVoltar, emQuanto, memoriaDoCartao, paraHoje, POR_DIA, responder, somarAoDia, vencidos, voltaEm, type CartaoRever, type Memoria, type Nota } from '../src/lib/fsrs';

const passar = (notas: Nota[], dias: (m: Memoria, i: number) => number) => {
  let m: Memoria | null = null, d = 0; const volta: number[] = [];
  notas.forEach((n, i) => { m = depoisDaResposta(m, n, d); d = dias(m, i); volta.push(d); });
  return { m: m!, volta };
};

describe('FSRS-6 contra os exemplos oficiais (py-fsrs, test_basic.py)', () => {
  it('estado da memória: test_memo_state', () => {
    // Notas 1,3,3,3,3,3 com os intervalos 0,0,1,3,8,21.
    const ivl = [0, 0, 1, 3, 8, 21]; let m: Memoria | null = null;
    ([1, 3, 3, 3, 3, 3] as Nota[]).forEach((n, i) => { m = depoisDaResposta(m, n, ivl[i]!); });
    expect(m!.s).toBeCloseTo(53.62691, 3);
    expect(m!.d).toBeCloseTo(6.3574867, 3);
  });
  it('intervalos: test_review_card (a parte depois dos passos de minutos)', () => {
    // Bom, Bom (mesmo dia) e daí em diante: 2, 11, 46, 163, 498.
    expect(passar([3, 3, 3, 3, 3, 3], (m, i) => (i === 0 ? 0 : Math.round(m.s))).volta).toEqual([0, 2, 11, 46, 163, 498]);
  });
  it('Fácil dez vezes no mesmo dia derruba a dificuldade para 1: test_repeated_correct_reviews', () => {
    expect(passar(Array(10).fill(4), () => 0).m.d).toBe(1);
  });
  it('na estabilidade, a chance é 90%', () => { expect(chanceDeLembrar(12, 12)).toBeCloseTo(0.9, 6); expect(diasAteVoltar(0.2)).toBe(1); expect(diasAteVoltar(9999)).toBe(365); });
});

const HOJE = '2026-12-21';
const c = (x: Partial<CartaoRever> = {}): CartaoRever => ({ caixa: 1, proxima: HOJE, ...x });

describe('os cartões', () => {
  it('dia do calendário, com virada de ano', () => { expect(somarAoDia('2026-12-30', 3)).toBe('2027-01-02'); expect(somarAoDia('2028-03-01', -1)).toBe('2028-02-29'); });
  it('vem das 5 caixas sem perder o que já sabia', () => {
    const m = memoriaDoCartao(c({ caixa: 4, acertos: 3, erros: 1 }))!;
    expect(m).toMatchObject({ s: 14, ultimo: '2026-12-07' });
    expect(m.d).toBeGreaterThan(memoriaDoCartao(c({ caixa: 4, acertos: 4, erros: 0 }))!.d);
    expect(memoriaDoCartao(c())).toBeNull();
    // PC antigo não manda acertos e erros: a caixa já diz.
    expect(memoriaDoCartao(c({ caixa: 3 }))!.s).toBe(7);
  });
  it('as quatro respostas sobem na ordem e Errei volta amanhã', () => {
    for (const x of [c(), c({ caixa: 3, acertos: 2 }), c({ s: 40, d: 9, ultimo: '2026-11-11' }), c({ s: 300, d: 2, ultimo: '2025-12-21' }), c({ s: 5, d: 5, ultimo: HOJE })]) {
      const v = voltaEm(x, HOJE);
      expect(v[1]).toBe(1); expect(v[2]).toBeLessThanOrEqual(v[3]); expect(v[4]).toBeGreaterThanOrEqual(v[3]); expect(v[4]).toBeLessThanOrEqual(365);
    }
  });
  it('responder grava a memória, a conta e o dia; a caixa segue para o app antigo', () => {
    const r = responder(c({ caixa: 2, acertos: 1, erros: 0 }), 3, HOJE);
    expect(r).toMatchObject({ ultimo: HOJE, acertos: 2, erros: 0 });
    expect(r.proxima).toBe(somarAoDia(HOJE, voltaEm(c({ caixa: 2, acertos: 1, erros: 0 }), HOJE)[3]));
    expect(responder(r, 1, HOJE)).toMatchObject({ proxima: '2026-12-22', caixa: 1, erros: 1 });
  });
  it('fila do dia: o mais fraco primeiro, novo por último, e um teto por dia', () => {
    const fraco = { id: 'fraco', ...c({ s: 2, d: 5, ultimo: '2026-12-11' }) }, firme = { id: 'firme', ...c({ s: 30, d: 5, ultimo: '2026-11-21' }) }, novo = { id: 'novo', ...c() }, depois = { id: 'depois', ...c({ proxima: '2026-12-22' }) };
    expect(vencidos([novo, firme, depois, fraco], HOJE).map((x) => x.id)).toEqual(['fraco', 'firme', 'novo']);
    const muitos = Array.from({ length: 50 }, () => c());
    expect(paraHoje(muitos, HOJE)).toHaveLength(POR_DIA);
    const feitos = Array.from({ length: 15 }, () => c({ ultimo: HOJE, proxima: '2026-12-24', s: 3, d: 5 }));
    expect(paraHoje([...muitos, ...feitos], HOJE)).toHaveLength(POR_DIA - 15);
    expect(paraHoje(muitos, HOJE, 10)).toHaveLength(10);
  });
  it('fala em português', () => { expect([1, 4, 21, 90].map(emQuanto)).toEqual(['amanhã', 'em 4 dias', 'em 3 semanas', 'em 3 meses']); });
});
