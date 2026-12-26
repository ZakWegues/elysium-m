import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));
import { emTodos, lerDesigns, LUGARES } from '../src/lib/designs';

const ler = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');
const ids = (fonte: string) => [...fonte.slice(fonte.indexOf('const CARDS')).matchAll(/^ {2}([a-z]+): \{$/gm)].map((m) => m[1]!);

describe('design de cada lugar (24/12)', () => {
  it('sem nada guardado, vale o de fábrica', () => {
    expect(lerDesigns(null)).toEqual({ inicio: 'basico', mesa: 'colorido', widgets: 'colorido', icones: 'basico', lume: 'galatico' });
  });
  it('quem tinha "Widgets coloridos" continua com a Início colorida, até escolher outra', () => {
    expect(lerDesigns(null, '1').inicio).toBe('colorido');
    expect(lerDesigns('{"inicio":"basico"}', '1').inicio).toBe('basico');
  });
  it('guardado estragado ou design que o lugar não tem cai no de fábrica', () => {
    expect(lerDesigns('{quebrado').mesa).toBe('colorido');
    expect(lerDesigns('null').mesa).toBe('colorido');
    expect(lerDesigns('{"inicio":"galatico","mesa":"basico"}')).toMatchObject({ inicio: 'basico', mesa: 'basico' });
  });
  it('usar em todos deixa de fora quem não tem aquele design', () => {
    expect(emTodos(lerDesigns(null), 'basico')).toEqual({ inicio: 'basico', mesa: 'basico', widgets: 'basico', icones: 'basico', lume: 'basico' });
    expect(emTodos(lerDesigns(null), 'galatico')).toMatchObject({ inicio: 'basico', lume: 'galatico' });
  });
  it('Básico e Colorido existem em todo lugar; o Galático, só no Lume', () => {
    for (const [l, { designs }] of Object.entries(LUGARES)) {
      expect(designs).toEqual(expect.arrayContaining(['basico', 'colorido']));
      expect(designs.includes('galatico')).toBe(l === 'lume');
    }
  });
});

describe('as mesmas funções em qualquer design (24/12)', () => {
  const cards = ler('src/screens/inicio/cards.tsx'), home = ler('src/screens/HomeScreen.tsx');
  it('a Início tem um catálogo só, e nem ele nem a tela perguntam qual é o design', () => {
    expect(cards.match(/const CARDS\b/g)).toHaveLength(1);
    expect(cards + home).not.toMatch(/useDesign\(|CARDS_COLORIDOS/);
  });
  // Lugar do PC ao lado: na máquina do dono; no CI, só o celular existe.
  const doPc = path.resolve(__dirname, '../../elysium/src/renderer/dashboard/js');
  it.skipIf(!fs.existsSync(doPc))('PC e celular têm os mesmos widgets, fora as exceções escritas', () => {
    const pc = ids(fs.readFileSync(path.join(doPc, 'inicio.js'), 'utf8').replace(/\r\n/g, '\n'));
    /** Mesmo widget, nome diferente em cada catálogo. */
    const MESMO: Record<string, string> = { caixa: 'recados', insights: 'avisos', timer: 'timers' };
    /** Só no PC: a rede do celular mora em Conexões. Só no celular: "Para ouvir" (no PC é da aba Música). Os que no PC moram no palco.js estão em NO_PALCO. */
    const SO_NO_PC = ['rede'], NO_PALCO = ['dia', 'academia', 'rapida', 'jogos'], SO_NO_CELULAR = ['ouvir', ...NO_PALCO];
    const palco = fs.readFileSync(path.join(doPc, 'palco.js'), 'utf8').replace(/\r\n/g, '\n');
    expect(NO_PALCO.filter((i) => !palco.includes(`\n  ${i}: {\n    titulo:`))).toEqual([]);
    const cel = ids(cards);
    expect(pc.map((i) => MESMO[i] ?? i).filter((i) => !cel.includes(i) && !SO_NO_PC.includes(i))).toEqual([]);
    expect(cel.filter((i) => !pc.some((p) => (MESMO[p] ?? p) === i) && !SO_NO_CELULAR.includes(i))).toEqual([]);
  });
});
