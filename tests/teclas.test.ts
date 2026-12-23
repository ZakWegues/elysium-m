import { describe, expect, it, vi } from 'vitest';
import { DESENHOS, desenhoDaRotina } from '../src/lib/desenhos';
import { ARTES } from '../src/lib/palcoArte';
import { HALO, LUZ, MANCHAS, SOMBRA, planetaArte } from '../src/lib/planetaArte';
import { CORES_TECLA, nomeNaTecla, teclaDe } from '../src/lib/teclas';

vi.mock('expo-clipboard', () => ({}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));
vi.mock('../src/lib/rpc', () => ({ callRpc: async () => ({}) }));
vi.mock('../src/lib/telemetry', () => ({ openTelemetryStream: () => () => {} }));
const { ICONES } = await import('../src/lib/mesa');

const luminancia = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('23/12: teclas coloridas', () => {
  it('todo ícone que dá para escolher tem desenho próprio (só o raio usa o raio)', () => {
    const raio = teclaDe('zap').xml;
    for (const i of ICONES) { expect(teclaDe(i).xml, i).toContain('<svg'); if (i !== 'zap') expect(teclaDe(i).xml, i).not.toBe(raio); }
    expect(teclaDe('não existe').xml).toBe(raio);
  });
  it('o nome branco lê bem no pé de todas as cores', () => {
    for (const [nome, [, pe]] of Object.entries(CORES_TECLA)) expect(1.05 / (luminancia(pe) + 0.05), nome).toBeGreaterThanOrEqual(4.5);
  });
  it('nome de fábrica comprido encurta; o nome dele fica', () => {
    expect(nomeNaTecla('Área de trabalho')).toBe('Desktop');
    expect(nomeNaTecla('Minha planilha')).toBe('Minha planilha');
  });
});

describe('23/12: o desenho das rotinas', () => {
  const existe = (f: string) => f in DESENHOS || f in ARTES;
  it('o nome manda, o pedido completa, e a figura sempre existe', () => {
    expect(desenhoDaRotina('Hora de dormir', 'fala do tempo').figura).toBe('lua');
    expect(desenhoDaRotina('Aviso', 'lembra de beber água').figura).toBe('agua');
    expect(desenhoDaRotina('Xyz')).toEqual({ figura: 'raio', cor: 'petroleo' });
    for (const n of ['Boa noite', 'Bom dia', 'Água', 'Semana', 'Expediente', 'Lembretes', 'Clima', 'Estudar', 'Treino', 'Foco', 'Spotify', 'Volume', 'Ligar o PC', 'Xyz']) {
      const d = desenhoDaRotina(n);
      expect(existe(d.figura), n).toBe(true);
      expect(d.cor in CORES_TECLA, n).toBe(true);
    }
  });
});

describe('23/12: o planeta em camadas', () => {
  it('cada camada traz os degradês que usa, em todas as versões', () => {
    const versoes = [{}, { miudo: true }, { claro: true }, { miudo: true, claro: true }].map(planetaArte);
    for (const xml of [HALO, LUZ, MANCHAS, SOMBRA, ...versoes.flatMap((v) => [v.tras, v.corpo, v.frente, v.sombraDoAnel])])
      for (const m of xml.matchAll(/url\(#(\w+)\)/g)) expect(xml).toContain(`id="${m[1]}"`);
  });
});
