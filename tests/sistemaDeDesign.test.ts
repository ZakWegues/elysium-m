import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getPalette, type Familia, type ThemeName } from '../src/theme/palettes';
import { AREAS, corDaArea } from '../src/theme/areas';
import { lerNumero, mostrarNumero, passar } from '../src/lib/numeros';

/** Luminância relativa (WCAG) de #rrggbb ou rgba sobre um fundo opaco. */
function rgb(c: string, fundo?: [number, number, number]): [number, number, number] {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(c.replace(/\s/g, '').replace(/,/g, ', '));
  if (m) {
    const a = m[4] === undefined ? 1 : Number(m[4]);
    const f = fundo ?? [0, 0, 0];
    return [0, 1, 2].map((i) => Number(m[i + 1]) * a + f[i] * (1 - a)) as [number, number, number];
  }
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lum([r, g, b]: [number, number, number]): number {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contraste(a: string, b: string): number {
  const fb = rgb(b);
  const [x, y] = [lum(rgb(a, fb)), lum(fb)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const TODAS: { nome: string; p: ReturnType<typeof getPalette> }[] = [];
for (const fam of ['dark', 'glass', 'stark'] as Familia[]) for (const t of ['elisio', 'mare', 'crepusculo', 'neon'] as ThemeName[]) {
  TODAS.push({ nome: `${fam}/${t}`, p: getPalette(t, fam) });
  if (fam === 'dark') TODAS.push({ nome: `claro/${t}`, p: getPalette(t, fam, true) });
}

describe('20/12: sistema de design — contraste em todas as paletas', () => {
  it.each(TODAS)('$nome: texto, apagado, ação e estados legíveis', ({ p }) => {
    expect(contraste(p.text, p.background)).toBeGreaterThanOrEqual(7);
    expect(contraste(p.text, p.surface)).toBeGreaterThanOrEqual(7);
    expect(contraste(p.textMuted, p.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5);
    for (const c of [p.error, p.success, p.warning, p.info, p.primary]) expect(contraste(c, p.surface)).toBeGreaterThanOrEqual(3);
    for (const a of AREAS) expect(contraste(corDaArea(a, p).cor, p.surface)).toBeGreaterThanOrEqual(3);
  });
});

describe('20/12: campo de número', () => {
  it('lê e mostra com vírgula, e o passo não sai do limite', () => {
    expect(lerNumero('42,5')).toBe(42.5);
    expect(lerNumero('')).toBeNull();
    expect(lerNumero('abc')).toBeNull();
    expect(mostrarNumero(42.5)).toBe('42,5');
    expect(mostrarNumero(40)).toBe('40');
    expect(passar('42,5', 2.5)).toBe('45');
    expect(passar('1', -2.5)).toBe('0');
    expect(passar('0,1', 0.2)).toBe('0,3');
  });
});

/**
 * Cada coisa tem uma cara só: Chip/Botão/Seção/Cartão moram em components/ui. Os arquivos abaixo
 * ainda têm a sua cópia e saem da lista conforme as etapas 2–5 os refazem — a lista só encolhe.
 */
const AINDA_COM_COPIA = new Set([
  'components/ComandosIa.tsx', 'components/FolhaCompartilhar.tsx', 'components/hoje/Academia.tsx', 'components/mesa/TocandoAgora.tsx',
  'components/musica/Sugestoes.tsx', 'components/pc/PreviaTelaCheia.tsx', 'screens/EstudoScreen.tsx', 'screens/TarefasScreen.tsx',
]);

describe('20/12: sem componente local que imita os de ui/', () => {
  it('só os arquivos da lista (que encolhe) ainda têm cópia', () => {
    const raiz = path.join(__dirname, '..', 'src');
    const achados: string[] = [];
    const andar = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const c = path.join(d, e.name);
        if (e.isDirectory()) { if (!c.includes(`${path.sep}ui`)) andar(c); continue; }
        if (!/\.tsx$/.test(e.name)) continue;
        const t = fs.readFileSync(c, 'utf8');
        if (/^function (Chip|Botao|Secao|Cartao)\b|const (botao|chip) = \(/m.test(t)) achados.push(path.relative(raiz, c).split(path.sep).join('/'));
      }
    };
    andar(raiz);
    expect(achados.filter((f) => !AINDA_COM_COPIA.has(f))).toEqual([]);
    expect([...AINDA_COM_COPIA].filter((f) => !achados.includes(f))).toEqual([]);
  });
});

describe('20/12: textos de erro', () => {
  it('erro de rede vira "sem conexão com o PC"; outro erro mostra o motivo', async () => {
    const { erroDe } = await import('../src/lib/textos');
    expect(erroDe('salvar', 'Failed to fetch')).toMatch(/^Não consegui salvar\. Sem conexão com o PC/);
    expect(erroDe('salvar', 'Ficha vazia')).toBe('Não consegui salvar: ficha vazia');
  });
});
