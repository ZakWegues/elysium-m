import { describe, expect, it } from 'vitest';
import {
  acharNaBiblioteca, alvoPadrao, apagarDaFicha, duplicarTreino, fraseDoQueFalta, inicioDaSemana, limparPreferencias, montarAnilhas,
  moverNaFicha, mudarNaFicha, musculosDaBiblioteca, opcoesDeExercicio, PREFERENCIAS_PADRAO, porNaFicha, problemaDaFicha, renomearTreino, resumoDoExercicio, seriesDaFicha, seriesDaSemana, tirarDaFicha, treinoNovo, trocarNaFicha, barraDe, usaAnilhas,
  type ExercicioDaBiblioteca,
} from '../src/lib/academiaExtras';
import type { CopiaAcademia, Exercicio, Treino } from '../src/lib/rpc';

const ex = (nome: string, m: Partial<Exercicio> = {}): Exercicio => ({ nome, tipo: 'isolador', aquecimento: 0, series: 3, reps: '10–12', descanso: 90, ...m });
const A: Treino = { id: 'aaaaaa', nome: 'Treino A', ordem: 0, exercicios: [ex('Supino Reto', { tipo: 'composto', aquecimento: 2, carga: '40' }), ex('Crucifixo'), ex('Tríceps Corda')] };
const B: Treino = { id: 'bbbbbb', nome: 'Treino B', ordem: 1, exercicios: [ex('Puxada Alta')] };
const nomes = (ts: Treino[], id = 'aaaaaa') => ts.find((t) => t.id === id)!.exercicios.map((e) => e.nome);
const lib = (id: string, nome: string, apelidos: string[], primarios: string[], secundarios: string[] = []): ExercicioDaBiblioteca => ({ id, nome, apelidos, primarios, secundarios, passos: ['1'], mapa: '<svg/>' });
const biblioteca = [
  lib('supino', 'Supino reto', ['supino', 'supino reto'], ['peito'], ['tríceps', 'ombros']),
  lib('crucifixo', 'Crucifixo', ['crucifixo'], ['peito']),
  lib('corda', 'Tríceps na corda', ['triceps corda'], ['tríceps']),
  lib('puxada', 'Puxada alta', ['puxada'], ['costas (dorsais)'], ['bíceps']),
];
const copia = (m: Partial<CopiaAcademia> = {}): CopiaAcademia => ({ treinos: [A, B], vez: null, treinosNoMes: 0, temFichaAnterior: false, exercicios: {}, historico: [], em: 0, biblioteca, ...m });

describe('editar a ficha', () => {
  it('ordem, tirar e trocar mexem só no treino certo', () => {
    expect(nomes(moverNaFicha([A, B], 'aaaaaa', 0, 2))).toEqual(['Crucifixo', 'Tríceps Corda', 'Supino Reto']);
    expect(nomes(tirarDaFicha([A, B], 'aaaaaa', 1))).toEqual(['Supino Reto', 'Tríceps Corda']);
    const t = trocarNaFicha([A, B], 'aaaaaa', 0, 'Supino Inclinado');
    expect(t[0]!.exercicios[0]).toMatchObject({ nome: 'Supino Inclinado', series: 3, aquecimento: 2, tipo: 'composto' });
    expect(t[0]!.exercicios[0]!.carga).toBeUndefined();
    expect(t[1]).toBe(B);
    expect(A.exercicios).toHaveLength(3);
  });
  it('séries, repetições e descanso ficam no que o PC aceita', () => {
    const r = mudarNaFicha([A], 'aaaaaa', 1, { series: 99, reps: '8-10', descanso: 5 })[0]!.exercicios[1]!;
    expect(r).toMatchObject({ series: 10, reps: '8–10', descanso: 15 });
    expect(resumoDoExercicio(A.exercicios[0]!)).toBe('2 aquec. + 3 × 10–12 · 1:30');
  });
  it('adicionar usa as séries que ele já tem em outro treino, ou o padrão', () => {
    expect(porNaFicha([A, B], 'bbbbbb', 'crucifixo')[1]!.exercicios.at(-1)).toMatchObject({ nome: 'Crucifixo', series: 3 });
    expect(porNaFicha([A, B], 'bbbbbb', 'Leg Press')[1]!.exercicios.at(-1)).toMatchObject({ tipo: 'composto', aquecimento: 2, descanso: 120 });
  });
  it('novo, duplicado e renomeado têm id próprio e nome sem repetir', () => {
    const n = treinoNovo([A, B]);
    expect(n.treinos.at(-1)).toMatchObject({ id: n.id, nome: 'Treino C', exercicios: [] });
    expect(n.id).toMatch(/^[a-f0-9]{10}$/);
    const d = duplicarTreino([A, B], 'aaaaaa');
    expect(d.treinos.map((t) => t.nome)).toEqual(['Treino A', 'Treino A cópia', 'Treino B']);
    expect(d.treinos.map((t) => t.ordem)).toEqual([0, 1, 2]);
    expect(duplicarTreino(d.treinos, 'aaaaaa').treinos[1]!.nome).toBe('Treino A cópia 2');
    expect(renomearTreino([A], 'aaaaaa', '  Peito ')[0]).toMatchObject({ id: 'aaaaaa', nome: 'Peito' });
    expect(renomearTreino([A], 'aaaaaa', ' ')[0]!.nome).toBe('Treino A');
  });
  it('diz por que não dá para salvar', () => {
    expect(problemaDaFicha([A, B])).toBeNull();
    expect(problemaDaFicha(treinoNovo([A]).treinos)).toMatch(/sem exercícios/);
    expect(problemaDaFicha([A, { ...B, nome: 'treino a' }])).toMatch(/mesmo|dois treinos/);
    expect(problemaDaFicha(apagarDaFicha([A], 'aaaaaa'))).toMatch(/pelo menos um/);
  });
  it('biblioteca: acha pelo nome da ficha e busca por nome ou músculo', () => {
    expect(acharNaBiblioteca(biblioteca, 'Supino Reto (Barra)')?.id).toBe('supino');
    expect(acharNaBiblioteca(biblioteca, 'Agachamento')).toBeNull();
    expect(opcoesDeExercicio(copia(), 'costas').map((o) => o.nome)).toEqual(['Puxada Alta']);
    // Vem com o nome da ficha dele (o anterior continua) e sem repetir o do catálogo.
    expect(opcoesDeExercicio(copia({ treinos: [B] })).map((o) => [o.nome, o.meu])).toEqual([['Puxada Alta', true], ['Crucifixo', false], ['Supino reto', false], ['Tríceps na corda', false]]);
    expect(opcoesDeExercicio(copia(), '', 'peito', ['Crucifixo']).map((o) => o.nome)).toEqual(['Supino Reto']);
    expect(musculosDaBiblioteca(copia())).toEqual(['peito', 'costas', 'tríceps']);
  });
});

describe('séries por músculo', () => {
  const seg = new Date(2026, 11, 21, 18).getTime(); // segunda
  it('a semana começa na segunda', () => {
    expect(new Date(inicioDaSemana(seg)).getDay()).toBe(1);
    expect(inicioDaSemana(new Date(2026, 11, 27, 23).getTime())).toBe(inicioDaSemana(seg));
  });
  it('principal conta 1, secundário meia, aquecimento nada; semana passada fica fora', () => {
    const feito = (inicio: number) => ({ id: 'x', nome: 'Treino A', inicio, fim: inicio + 1, volume: 0, series: 3, exercicios: [{ nome: 'Supino Reto', series: [{ tipo: 'aquecimento' as const, reps: 12 }, { reps: 8 }, { reps: 8 }, { tipo: 'falha' as const, reps: 6 }] }] });
    const r = seriesDaSemana(copia({ historico: [feito(seg - 3600_000), feito(seg - 86_400_000 * 2)] as never }), seg);
    const de = (m: string) => r.find((x) => x.musculo === m);
    expect(de('peito')).toMatchObject({ series: 3, falta: 7, estado: 'abaixo' });
    expect(de('tríceps')).toMatchObject({ series: 1.5 });
    // Músculo principal da ficha aparece mesmo zerado; secundário solto não vira linha.
    expect(de('costas')).toMatchObject({ series: 0 });
    expect(de('ombros')).toBeUndefined();
    expect(r.map((x) => x.musculo)).toEqual(['peito', 'costas', 'tríceps']);
  });
  it('a faixa dele vale no lugar da padrão', () => {
    const p = { ...PREFERENCIAS_PADRAO, alvos: { peito: [4, 6] as [number, number] } };
    expect(seriesDaFicha([A], copia({ preferencias: p })).find((x) => x.musculo === 'peito')).toMatchObject({ series: 6, estado: 'na faixa', falta: 0 });
    expect(alvoPadrao('peito')).toEqual([10, 20]);
  });
  it('a frase do que falta', () => {
    const x = (musculo: string, falta: number) => ({ musculo, falta, series: 0, alvo: [10, 20] as [number, number], estado: 'abaixo' as const });
    expect(fraseDoQueFalta([x('peito', 2.5), x('costas', 4)])).toBe('Faltam 4 de costas e 2,5 de peito');
    expect(fraseDoQueFalta([x('peito', 1)])).toBe('Falta 1 de peito');
    expect(fraseDoQueFalta([x('peito', 0)])).toBe('Todos os músculos na faixa');
  });
});

describe('anilhas', () => {
  const p = PREFERENCIAS_PADRAO.placas;
  it('peso exato, da maior para a menor', () => {
    expect(montarAnilhas(60, 20, p)).toMatchObject({ lado: [20], total: 60, exato: true });
    expect(montarAnilhas(82.5, 20, p)).toMatchObject({ lado: [20, 10, 1.25], total: 82.5, exato: true });
    expect(montarAnilhas(20, 20, p)).toMatchObject({ lado: [], total: 20, exato: true });
  });
  it('sem o peso exato, mostra o mais próximo e os vizinhos', () => {
    expect(montarAnilhas(61, 20, p)).toMatchObject({ exato: false, abaixo: 60, acima: 62.5, total: 60 });
    expect(montarAnilhas(15, 20, p)).toMatchObject({ exato: false, lado: [], total: 20, abaixo: null, acima: 20 });
    expect(montarAnilhas(50, 20, [20])).toMatchObject({ exato: false, abaixo: 20, acima: 60 });
  });
  it('não erra onde pegar sempre a maior erraria', () => { expect(montarAnilhas(32, 20, [5, 2])).toMatchObject({ lado: [2, 2, 2], exato: true }); });
  it('barra pelo tipo de exercício, e a que ele escolheu vale mais', () => {
    expect([barraDe(undefined, 'Supino Reto'), barraDe(undefined, 'Leg Press 45° (Máquina)'), barraDe({ ...PREFERENCIAS_PADRAO, barras: { 'Supino Reto': 15 } }, 'Supino Reto')]).toEqual([20, 0, 15]);
    expect(['Supino Reto', 'Rosca Direta (Halter)', 'Puxada Alta (Cabo)'].map(usaAnilhas)).toEqual([true, false, false]);
  });
  it('preferências de fora são limpas', () => {
    expect(limparPreferencias({ placas: [20, 999, 'x'], barras: { Supino: 15, Outro: -1 }, alvos: { peito: [8, 12], costas: [9, 3], x: 'y' } })).toEqual({ placas: [20], barras: { Supino: 15 }, alvos: { peito: [8, 12] } });
    expect(limparPreferencias(null)).toEqual(PREFERENCIAS_PADRAO);
  });
});
