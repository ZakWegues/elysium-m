import { describe, expect, it, vi } from 'vitest';
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));
vi.mock('../src/theme/ThemeContext', () => ({ useTheme: () => ({}) }));
vi.mock('../src/lib/rpc', () => ({ callRpc: async () => ({}) }));
import { lerTemaDoPc, quemGanha } from '../src/lib/temaJunto';
import { escolherDesign, trocarDesigns, designsAtuais } from '../src/lib/designs';
import { ouvirVisual, semMarcar } from '../src/lib/visualMudou';

const pc = { junto: true, em: 50, familia: 'glass', cor: 'mare', modo: 'claro', designs: { inicio: 'colorido', mesa: 'galatico', lume: 'galatico' } };
describe('mesmo visual nos dois', () => {
  it('lê o que o PC manda e larga o que não existe aqui', () => {
    expect(lerTemaDoPc(pc)).toEqual({ ...pc, designs: { inicio: 'colorido', lume: 'galatico' } });
    for (const ruim of [null, {}, { ...pc, cor: 'roxo' }, { ...pc, junto: 1 }, { ...pc, em: 'x' }]) expect(lerTemaDoPc(ruim)).toBeNull();
  });
  it('a troca mais nova ganha; empate ou chave desligada não mexe em nada', () => {
    const t = lerTemaDoPc(pc)!;
    expect(quemGanha(0, t)).toBe('adotar'); expect(quemGanha(90, t)).toBe('mandar'); expect(quemGanha(50, t)).toBe('nada');
    expect(quemGanha(0, { ...t, em: 0 })).toBe('nada'); expect(quemGanha(90, { ...t, junto: false })).toBe('nada');
  });
  it('troca feita aqui avisa; a que veio do PC não volta para ele', () => {
    let n = 0; const parar = ouvirVisual(() => { n++; });
    escolherDesign('inicio', 'colorido'); expect(n).toBe(1);
    semMarcar(() => trocarDesigns({ icones: 'colorido' })); expect(n).toBe(1); expect(designsAtuais().icones).toBe('colorido');
    parar();
  });
});
