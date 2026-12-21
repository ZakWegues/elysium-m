import { describe, expect, it } from 'vitest';
import { TIPOS_MAT, gerarQuestao, gerarSerie, num, type NivelMat } from '../src/lib/geradorMatematica';
import pacote from '../src/lib/conteudoEstudo.json';

const NIVEIS: NivelMat[] = [1, 2, 3];

describe('gerador de matemática', () => {
  it('todo tipo, em todo nível, tem 5 alternativas diferentes, com a certa entre elas', () => {
    for (const t of TIPOS_MAT) for (const n of NIVEIS) for (let s = 1; s <= 150; s++) {
      const q = gerarQuestao(t.id, n, s * 977);
      const onde = `${q.id}: ${q.e} → ${q.a.join(' | ')}`;
      expect(q.a.length, onde).toBe(5);
      expect(new Set(q.a).size, onde).toBe(5);
      expect(q.c, onde).toBeGreaterThanOrEqual(0);
      expect(`${q.e}${q.a.join('')}${q.x}`, onde).not.toMatch(/NaN|Infinity|undefined|e-\d|\+ −|− −/);
      expect(q.x.length, onde).toBeGreaterThan(15);
    }
  });

  it('a mesma semente dá a mesma questão', () => {
    for (const t of TIPOS_MAT) expect(gerarQuestao(t.id, 2, 42)).toEqual(gerarQuestao(t.id, 2, 42));
  });

  it('a resposta confere com a conta refeita a partir do enunciado', () => {
    const ns = (e: string) => [...e.matchAll(/\d[\d.]*(?:,\d+)?/g)].map((m) => Number(m[0].replace(/\./g, '').replace(',', '.')));
    for (let s = 1; s <= 200; s++) {
      const certa = (tipo: string, n: NivelMat) => { const q = gerarQuestao(tipo, n, s * 2); return { q, v: ns(q.e), r: q.a[q.c]! }; };
      const pa = certa('pa', 1); expect(pa.r).toBe(num(pa.v[0]! + (pa.v[2]! - 1) * pa.v[1]!));
      const js = certa('juros-simples', 1); expect(js.r).toContain(num((js.v[0]! * js.v[1]! * js.v[2]!) / 100));
      const po = certa('porcentagem', 1); expect(po.r).toBe(num((po.v[0]! * po.v[1]!) / 100));
      const ci = certa('espacial', 2); expect(ci.r).toBe(`${num(ci.v[0]! ** 2 * ci.v[1]!)}π cm³`);
      const eq = certa('equacao2', 1); const x = Number(eq.r); expect(x * x - eq.v[0]! * x + eq.v[1]!).toBe(0);
      const si = certa('sistema', 2); const c = Number(si.r); expect(4 * c + 2 * (si.v[0]! - c)).toBe(si.v[1]);
      const rt = certa('regra-de-tres', 2); expect(ns(rt.r)[0]! * rt.v[2]!).toBeCloseTo(rt.v[0]! * rt.v[1]!, 1);
      const co = certa('juros-compostos', 1); expect(co.r).toContain(num(co.v[0]! * (1 + co.v[1]! / 100) ** 2));
      const lc = certa('trigonometria', 3); const l = ns(lc.r)[0]!; expect(l * l).toBe(lc.v[0]! ** 2 + lc.v[1]! ** 2 - lc.v[0]! * lc.v[1]!);
      const pe = certa('estatistica', 3); // média ponderada bate com o alvo
      if (pe.v.length === 6) expect((pe.v[0]! * pe.v[1]! + pe.v[2]! * pe.v[3]! + ns(pe.r)[0]! * pe.v[4]!) / (pe.v[1]! + pe.v[3]! + pe.v[4]!)).toBeCloseTo(pe.v[5]!, 6);
    }
  });

  it('os enunciados novos também conferem, e a letra certa se espalha', () => {
    const ns = (e: string) => [...e.matchAll(/\d[\d.]*(?:,\d+)?/g)].map((m) => Number(m[0].replace(/\./g, '').replace(',', '.')));
    for (let s = 1; s <= 200; s++) {
      const certa = (tipo: string, n: NivelMat) => { const q = gerarQuestao(tipo, n, s * 2 + 1); return { v: ns(q.e), r: ns(q.a[q.c]!)[0]!, q }; };
      const po = certa('porcentagem', 3); expect(po.r).toBeCloseTo((po.v[0]! * po.v[1]! + (100 - po.v[0]!) * po.v[2]!) / 100, 1);
      const rt = certa('regra-de-tres', 3); expect(rt.r * rt.v[3]! * rt.v[4]!).toBe(rt.v[0]! * rt.v[1]! * rt.v[2]!);
      const pr = certa('sistema', 2); expect(pr.r * pr.v[1]! - (pr.v[0]! - pr.r)).toBe(pr.v[3]);
      const mi = certa('sistema', 3); expect(mi.r * mi.v[1]! + (mi.v[2]! - mi.r) * mi.v[0]!).toBe(mi.v[2]! * mi.v[3]!);
      const id = certa('estatistica', 2); expect((id.v[0]! * id.v[1]! + id.r) / (id.v[0]! + 1)).toBe(id.v[2]);
      const sal = certa('equacao1', 3); const fr = sal.q.e.includes('terço') ? 3 : sal.q.e.includes('quarto') ? 4 : 5; expect(sal.r - sal.r / 2 - sal.r / fr).toBeCloseTo(sal.v[0]!, 6);
      const pi = certa('espacial', 2); expect(pi.r).toBeCloseTo((pi.v[0]! ** 2 * pi.v[1]!) / 3, 6);
    }
    const letras = [0, 0, 0, 0, 0];
    for (let s = 0; s < 100; s++) for (const q of gerarSerie({ nivel: ((s % 3) + 1) as NivelMat, quantidade: 21, semente: s * 104729 })) letras[q.c]!++;
    for (const l of letras) expect(l / 2100, letras.join()).toBeGreaterThan(0.16);
  });

  it('um tipo só não repete a mesma frase com outros números', () => {
    const l = gerarSerie({ tipos: ['probabilidade'], nivel: 3, quantidade: 10, semente: 11 });
    expect(l.filter((q) => q.e.includes('arremesso')).length).toBe(5);
  });

  it('a série reveza os tipos e não repete enunciado', () => {
    const l = gerarSerie({ tipos: ['pa', 'pg'], nivel: 1, quantidade: 10, semente: 7 });
    expect(l.length).toBe(10);
    expect(new Set(l.map((q) => q.e)).size).toBe(10);
    expect(l.filter((q) => q.id.startsWith('g-pa-')).length).toBe(5);
    expect(gerarSerie({ nivel: 2, quantidade: 21, semente: 3 }).map((q) => q.id.split('-').slice(1, -2).join('-')).sort()).toEqual(TIPOS_MAT.map((t) => t.id).sort());
  });

  it('os tipos caem em temas que existem no pacote e cobrem todos os de matemática', () => {
    const temas = pacote.materias.find((m) => m.id === 'mat')!.temas.map((t) => t.id);
    expect([...new Set(TIPOS_MAT.map((t) => t.tema))].sort()).toEqual([...temas].sort());
  });
});
