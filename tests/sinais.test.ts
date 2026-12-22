import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));

import { readFileSync } from 'node:fs';
import { bateuRecorde, dadosDoDescanso, limparSinais, PADRAO, RITMOS, SONS } from '../src/lib/sinais';
import { diasTreinados } from '../src/lib/semanaDeTreino';

const KT = readFileSync('modules/notificacoes/android/src/main/java/expo/modules/notificacoes/Sinal.kt', 'utf8');

describe('som e vibração do treino (22/12)', () => {
  it('escolha guardada estranha volta ao padrão, sem perder as boas', () => {
    expect(limparSinais(null)).toEqual(PADRAO);
    expect(limparSinais({ som: 'gongo', ritmo: 'sumiu', volume: 9, forca: 'fraca', contagem: false })).toEqual({ ...PADRAO, som: 'gongo', forca: 'fraca', contagem: false });
  });
  it('todo som e todo ritmo da tela existem no nativo', () => {
    for (const s of SONS) if (s.id !== 'nenhum') expect(KT).toContain(`"${s.id}" to R.raw.elysium_${s.id}`);
    for (const r of RITMOS) if (r.id !== 'simples') expect(KT).toContain(`"${r.id}" -> longArrayOf(`);
  });
  it('"Sem som" cala também a contagem; sem vibração vai força zero', () => {
    const d = dadosDoDescanso({ ...PADRAO, som: 'nenhum', forca: 'sem' }, 5, 'x');
    expect(d).toMatchObject({ quando: 5, volume: 0, forca: 0 });
  });
  it('recorde só na série que passou a melhor marca, uma vez', () => {
    const copia = { exercicios: { Supino: { recorde: 60 } } } as never;
    const a = (...kgs: (number | null)[]) => ({ exercicios: [{ nome: 'Supino', series: kgs.map((kg) => ({ tipo: 'normal', kg, reps: 8, feita: kg !== null })) }] }) as never;
    expect(bateuRecorde(a(62.5), 0, 0, copia)).toBe(true);
    expect(bateuRecorde(a(60), 0, 0, copia)).toBe(false);
    expect(bateuRecorde(a(62.5, 62.5), 0, 1, copia)).toBe(false);
    expect(bateuRecorde(a(62.5, 65), 0, 1, copia)).toBe(true);
    expect(bateuRecorde(a(100), 0, 0, null)).toBe(false);
  });
  it('dias treinados: de segunda a domingo, com hoje marcado', () => {
    const terca = new Date(2026, 11, 22, 10).getTime();
    const d = diasTreinados([{ inicio: new Date(2026, 11, 21, 18).getTime() }, { inicio: new Date(2026, 11, 20, 18).getTime() }], terca);
    expect(d.map((x) => x.treinou)).toEqual([true, false, false, false, false, false, false]);
    expect(d.findIndex((x) => x.hoje)).toBe(1);
  });
});
