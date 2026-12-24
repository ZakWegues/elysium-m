import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AREAS } from '../src/theme/areas';
import { lerDesigns } from '../src/lib/designs';
import { camadas, CHEIAS, COR_DA_AREA, CORES_DO_ICONE, FORMAS, svgDoIcone, temIcone, TINTA, type Forma, type NomeDeIcone } from '../src/lib/formasDosIcones';

const NOMES = Object.keys(FORMAS) as NomeDeIcone[];
const arquivos = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? arquivos(p) : /\.tsx?$/.test(f) ? [p] : []; });

describe('família de ícones', () => {
  it('todo ícone desenha nas duas peles, com caminho inteiro', () => {
    for (const n of NOMES) for (const pele of ['basico', 'colorido'] as const) {
      const c = camadas(n, pele);
      expect(c.length, n).toBeGreaterThan(0);
      for (const p of c) { expect(p.d, n).toMatch(/^M[\d\s.,a-zA-Z-]+$/); expect(p.d, n).not.toMatch(/NaN|undefined/); expect(p.cheio || p.traco, n).toBeTruthy(); }
    }
  });
  it('Básico tem uma cor só, a que veio; Colorido usa a do assunto', () => {
    for (const n of NOMES) {
      expect(camadas(n, 'basico').every((p) => [TINTA, 'luz', undefined].includes(p.cheio) && [TINTA, undefined].includes(p.traco)), n).toBe(true);
      const cor = (FORMAS[n] as Forma).cor;
      if (cor) { expect(CORES_DO_ICONE[cor], n).toBeTruthy(); expect(camadas(n, 'colorido').some((p) => p.cheio === TINTA || p.traco === TINTA), n).toBe(false); }
      else expect(camadas(n, 'colorido'), n).toEqual(camadas(n, 'basico'));
    }
  });
  it('o SVG do widget não deixa referência solta', () => {
    for (const n of NOMES) expect(svgDoIcone(n, '#123456', 24, 'colorido')).not.toMatch(/currentColor|undefined|url\(#(?!il|ig)/);
  });
  it('os atalhos da mesa têm desenho e a fonte antiga não voltou', () => {
    const mesa = readFileSync('src/lib/mesa.ts', 'utf8');
    const lista = /ICONES[^=]*=\s*\[([^\]]+)\]/.exec(mesa)?.[1].match(/'([a-z0-9-]+)'/g)?.map((s) => s.slice(1, -1)) ?? [];
    expect(lista.length).toBeGreaterThan(10);
    expect(lista.filter((n) => !temIcone(n))).toEqual([]);
    expect(arquivos('src').filter((a) => readFileSync(a, 'utf8').includes('@expo/vector-icons'))).toEqual([]);
  });
  it('sem escolha, os ícones seguem a Início', () => {
    expect(lerDesigns(JSON.stringify({ inicio: 'colorido' })).icones).toBe('colorido');
    expect(lerDesigns(JSON.stringify({ inicio: 'colorido', icones: 'basico' })).icones).toBe('basico');
    expect(lerDesigns(null).icones).toBe('basico');
    expect(lerDesigns(null, '1').icones).toBe('colorido');
  });
  it('toda área tem cor na família, e ela manda no ícone Colorido e só nele', () => {
    expect(Object.keys(COR_DA_AREA).sort()).toEqual([...AREAS].sort());
    const s = (c: ReturnType<typeof camadas>) => JSON.stringify(c);
    expect(s(camadas('music', 'colorido', 'verde'))).not.toBe(s(camadas('music', 'colorido')));
    expect(s(camadas('music', 'basico', 'verde'))).toBe(s(camadas('music', 'basico')));
    expect(s(camadas('x', 'colorido', 'verde'))).toBe(s(camadas('x', 'colorido')));
  });
  it('uma chave só no app inteiro: a de vidro', () => {
    expect(arquivos('src').filter((a) => /<Switch\b/.test(readFileSync(a, 'utf8')))).toEqual([]);
  });
  it('branco se lê na cor cheia, de ponta a ponta', () => {
    const luz = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const fracas = Object.entries(CHEIAS).filter(([, par]) => par.some((h) => 1.05 / (luz(h) + 0.05) < 4.5)).map(([n]) => n);
    expect(fracas).toEqual([]);
  });
});
