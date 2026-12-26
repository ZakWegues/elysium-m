import { describe, expect, it } from 'vitest';
import type { CopiaAcademia, SerieFeita, TreinoDoHistorico } from '../src/lib/rpc';
import { alternarFeita, antesNoHistorico, compararComAntes, copiaComTreino, editarSerie, fichaComMudancas, marcarTodas, montarAtivo, moverExercicio, mudarDupla, mudouAFicha, naSemanaLeve, parDe, proximaSerie, removerExercicio, valorDaVez } from '../src/lib/treinoAtivo';
import { comecarSemanaLeve, exerciciosParados, fraseDaSemanaLeve, fraseDoMes, limparPreferencias, PREFERENCIAS_PADRAO, resumoDoMes, sugerirSemanaLeve } from '../src/lib/academiaExtras';

const DIA = 86400_000, AGORA = new Date(2026, 11, 20, 18).getTime();
const s = (kg: number, reps: number, tipo: SerieFeita['tipo'] = 'normal'): SerieFeita => ({ tipo, kg, reps });
const ficha = [{ id: 'a', nome: 'Treino A', ordem: 0, exercicios: [
  { nome: 'Supino reto', tipo: 'composto' as const, aquecimento: 2, series: 3, reps: '8–10' },
  { nome: 'Remada curvada', tipo: 'composto' as const, aquecimento: 0, series: 3, reps: '8–10' },
  { nome: 'Rosca direta', tipo: 'isolador' as const, aquecimento: 0, series: 2, reps: '10–12' },
] }];
const treino = (dias: number, kg: number, reps = 8): TreinoDoHistorico => ({ id: `h${dias}`, treinoId: 'a', nome: 'Treino A', inicio: AGORA - dias * DIA, fim: AGORA - dias * DIA + 3600_000, series: 6, volume: 6 * kg * reps,
  exercicios: [{ nome: 'Supino reto', series: [s(20, 10, 'aquecimento'), s(kg, reps), s(kg, reps), s(kg, reps)] }, { nome: 'Remada curvada', series: [s(kg, reps), s(kg, reps), s(kg, reps)] }] });
const copia = (historico: TreinoDoHistorico[], extra: Partial<CopiaAcademia> = {}): CopiaAcademia => ({ treinos: ficha, vez: 'a', treinosNoMes: 0, temFichaAnterior: false, historico, em: 0, preferencias: PREFERENCIAS_PADRAO,
  exercicios: Object.fromEntries(ficha[0]!.exercicios.map((e) => [e.nome, { anterior: historico[0]?.exercicios.find((x) => x.nome === e.nome)?.series ?? [], recorde: null, sugestao: null, descansoS: 90, guia: null }])), ...extra });

describe('aquecimento pela carga do dia', () => {
  it('sai da maior carga da última vez e muda com o que ele digita', () => {
    const c = copia([treino(3, 60)]), a = montarAtivo(ficha[0]!, c, AGORA);
    expect([valorDaVez(a, c, 0, 0), valorDaVez(a, c, 0, 1)]).toEqual([s(30, 10, 'aquecimento'), s(42.5, 6, 'aquecimento')]);
    const mais = editarSerie(a, 0, 2, 'kg', 80);
    expect(valorDaVez(mais, c, 0, 0)?.kg).toBe(40);
    const feito = alternarFeita(mais, 0, 0, valorDaVez(mais, c, 0, 0), AGORA)!;
    expect(feito.exercicios[0]!.series[0]).toMatchObject({ kg: 40, reps: 10, feita: true });
  });
  it('nunca pede menos que a barra dele, e sem carga nenhuma vale o anterior', () => {
    const c = copia([treino(3, 30)], { preferencias: { ...PREFERENCIAS_PADRAO, barras: { 'Supino reto': 20 } } }), a = montarAtivo(ficha[0]!, c, AGORA);
    expect(valorDaVez(a, c, 0, 0)?.kg).toBe(20);
    expect(valorDaVez(montarAtivo(ficha[0]!, null, AGORA), null, 0, 0)).toBeNull();
  });
});

describe('séries em dupla', () => {
  const c = copia([treino(3, 60)]), a = mudarDupla(montarAtivo({ ...ficha[0]!, exercicios: ficha[0]!.exercicios.slice(1) }, c, AGORA), 0, true);
  const marca = (x: typeof a, ex: number, i: number) => alternarFeita(x, ex, i, s(40, 10), AGORA)!;
  it('uma série de cada, e o descanso só depois do segundo', () => {
    let x = marca(a, 0, 0);
    expect(x.descansoAte).toBeNull();
    expect(proximaSerie(x)).toEqual({ ex: 1, i: 0 });
    x = marca(x, 1, 0);
    expect(x.descansoAte).toBe(AGORA + 90_000);
    expect(proximaSerie(x, 1)).toEqual({ ex: 0, i: 1 });
    x = marca(marca(x, 0, 1), 1, 1);
    expect(proximaSerie(x)).toEqual({ ex: 0, i: 2 }); // a rosca só tem 2: sobra a remada
    expect(marca({ ...x, descansoAte: null }, 0, 2).descansoAte).toBe(AGORA + 90_000);
    expect(proximaSerie(marca(x, 0, 2))).toBeNull();
  });
  it('cada exercício fica em uma dupla só; mover ou tirar desfaz', () => {
    const tres = mudarDupla(mudarDupla(montarAtivo(ficha[0]!, c, AGORA), 0, true), 1, true);
    expect([parDe(tres, 0), parDe(tres, 1), parDe(tres, 2)]).toEqual([-1, 2, 1]);
    expect(moverExercicio(tres, 1, -1).exercicios.some((e) => e.dupla)).toBe(false);
    expect(removerExercicio(tres, 2).exercicios.some((e) => e.dupla)).toBe(false);
    expect(parDe(mudarDupla(tres, 1, false), 1)).toBe(-1);
  });
  it('vai e volta da ficha', () => {
    const t = ficha[0]!, x = mudarDupla(montarAtivo(t, c, AGORA), 1, true);
    expect(mudouAFicha(x, t)).toBe(true);
    const nova = fichaComMudancas(ficha, x);
    expect(nova[0]!.exercicios.map((e) => !!e.dupla)).toEqual([false, true, false]);
    expect(mudouAFicha(montarAtivo(nova[0]!, c, AGORA), nova[0]!)).toBe(false);
    expect(fichaComMudancas(nova, mudarDupla(montarAtivo(nova[0]!, c, AGORA), 1, false))[0]!.exercicios[1]!.dupla).toBeUndefined();
  });
});

describe('comparar com o treino anterior', () => {
  it('pelo peso; com o mesmo peso, pelas repetições das mesmas séries', () => {
    expect(compararComAntes([s(62.5, 8)], [s(60, 8), s(60, 8)])).toEqual({ texto: '2,5 kg a mais que da última vez', sinal: 1 });
    expect(compararComAntes([s(60, 9), s(60, 8)], [s(60, 8), s(60, 8), s(60, 8)])?.texto).toBe('1 repetição a mais que da última vez');
    expect(compararComAntes([s(60, 6)], [s(60, 8)])).toEqual({ texto: '2 repetições a menos que da última vez', sinal: -1 });
    expect(compararComAntes([s(60, 8)], [s(60, 8)])?.sinal).toBe(0);
    expect(compararComAntes([s(20, 10, 'aquecimento')], [s(60, 8)])).toBeNull();
  });
  it('no histórico, contra o de antes dele', () => {
    const c = copia([treino(2, 65), treino(5, 60), treino(9, 50)]);
    expect(antesNoHistorico(c, c.historico[0]!.inicio, 'Supino reto')[1]!.kg).toBe(60);
    expect(antesNoHistorico(c, c.historico[2]!.inicio, 'Supino reto')).toEqual([]);
  });
});

describe('semana leve', () => {
  const parado = copia([treino(2, 60), treino(5, 60), treino(9, 60), treino(12, 60), treino(16, 55)]);
  it('sugere só com dois ou mais parados há três treinos', () => {
    expect(exerciciosParados(parado, AGORA)).toEqual(['Supino reto', 'Remada curvada']);
    expect(sugerirSemanaLeve(parado, AGORA)).toBe('Supino reto e Remada curvada não sobem há 3 treinos: uma semana com 60% do peso ajuda a voltar a subir.');
    expect(sugerirSemanaLeve(copia([treino(2, 62.5), treino(5, 60), treino(9, 60), treino(12, 60)]), AGORA)).toBeNull();
    expect(sugerirSemanaLeve(copia([treino(2, 60), treino(5, 60), treino(9, 60)]), AGORA)).toBeNull();
    expect(sugerirSemanaLeve({ ...parado, preferencias: { ...PREFERENCIAS_PADRAO, leveNao: AGORA - DIA } }, AGORA)).toBeNull();
  });
  it('os pesos vêm com 60%, ela não vira "a última vez" e depois tudo volta', () => {
    const inicio = comecarSemanaLeve(parado, AGORA), c = { ...parado, preferencias: { ...PREFERENCIAS_PADRAO, leve: inicio } };
    expect(naSemanaLeve(c.preferencias, AGORA)).toBe(true);
    expect(fraseDaSemanaLeve(c.preferencias, AGORA)).toBe('Semana leve até sábado. Os pesos já vêm com 60%.');
    expect(sugerirSemanaLeve(c, AGORA)).toBeNull();
    const a = marcarTodas(montarAtivo(ficha[0]!, c, AGORA), c);
    expect(a.exercicios[0]!.series.slice(0, 4).map((x) => x.kg)).toEqual([17.5, 25, 35, 35]);
    const depois = copiaComTreino(c, { id: 'novo', nome: 'Treino A', inicio: AGORA, fim: AGORA + 1, exercicios: [{ nome: 'Supino reto', series: [s(35, 8)] }] });
    expect(depois.exercicios['Supino reto']!.anterior[1]!.kg).toBe(60);
    const semanaQueVem = AGORA + 8 * DIA;
    expect(valorDaVez(montarAtivo(ficha[0]!, depois, semanaQueVem), depois, 1, 0)?.kg).toBe(60);
    expect(fraseDaSemanaLeve(c.preferencias, semanaQueVem)).toBeNull();
  });
  it('já treinou hoje: começa amanhã', () => {
    const c = copia([treino(0, 60)]), leve = comecarSemanaLeve(c, AGORA);
    expect(new Date(leve).getDate()).toBe(21);
    expect(fraseDaSemanaLeve({ ...PREFERENCIAS_PADRAO, leve }, AGORA)).toBe('A semana leve começa amanhã, com 60% do peso.');
    expect(limparPreferencias({ leve, leveNao: 'x' })).toEqual({ ...PREFERENCIAS_PADRAO, leve });
  });
});

describe('o mês', () => {
  it('volume, comparação até o mesmo dia e recordes de verdade', () => {
    const c = copia([treino(1, 70), treino(5, 65), treino(33, 60), treino(48, 60)]), r = resumoDoMes(c, AGORA)!;
    expect(r).toMatchObject({ mes: 'Dezembro', treinos: 2, volume: 6 * 8 * 135, antes: 6 * 8 * 120 });
    expect(r.recordes).toEqual([{ exercicio: 'Supino reto', kg: 70, antes: 60 }, { exercicio: 'Remada curvada', kg: 70, antes: 60 }]);
    expect(fraseDoMes(r)).toBe('13% a mais que no mês passado até aqui');
    // O recorde de verdade é maior que o do histórico guardado.
    c.exercicios['Supino reto']!.recorde = 90;
    expect(resumoDoMes(c, AGORA)!.recordes.map((x) => x.exercicio)).toEqual(['Remada curvada']);
    expect(resumoDoMes(copia([treino(1, 70), treino(25, 60)]), AGORA)!.antes).toBeNull();
    expect(resumoDoMes(copia([treino(40, 70)]), AGORA)).toBeNull();
  });
});
