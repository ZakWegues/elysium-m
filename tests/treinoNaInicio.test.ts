import { describe, expect, it } from "vitest";
import { ajustarSerie, marcarNaInicio, painelDoTreino, type SerieAtiva, type TreinoAtivo } from "../src/lib/treinoAtivo";
import { ARTES_DO_TEMPO, corDaMateria, fundoDoTempo, tempoDaInicio } from "../src/lib/palcoArte";
import { layoutV3 } from "../src/lib/layoutInicio";

const s = (tipo: SerieAtiva["tipo"] = "normal", kg: number | null = null, reps: number | null = null, feita = false): SerieAtiva => ({ tipo, kg, reps, feita });
const treino = (): TreinoAtivo => ({
  id: "t", nome: "Treino A", inicio: 0, ultimaSerieEm: null, descansoAte: null, descansoTotal: 0,
  exercicios: [{ nome: "Supino", descansoS: 120, series: [s("aquecimento"), s(), s()] }, { nome: "Remada", descansoS: 90, series: [s()] }],
});
const copia = { exercicios: { Supino: { anterior: [{ tipo: "aquecimento", kg: 20, reps: 12 }, { tipo: "normal", kg: 40, reps: 10 }] } }, historico: [], treinos: [] } as never;

describe("o treino inteiro na Início", () => {
  it("abre no exercício da vez e sugere o da última vez", () => {
    const p = painelDoTreino(treino(), copia)!;
    expect([p.exercicio, p.i, p.kg, p.reps, p.feitas, p.total, p.proximo]).toEqual(["Supino", 0, 20, 10, 0, 4, "Remada"]);
  });
  it("marca com o que está na tela, liga o descanso e segue", () => {
    const a = marcarNaInicio(treino(), copia, 0, 0, 1000)!;
    expect(a.exercicios[0]!.series[0]).toMatchObject({ kg: 20, reps: 10, feita: true });
    expect(a.descansoAte).toBe(61_000);
    expect(painelDoTreino(a, copia)!.i).toBe(1);
  });
  it("sem última vez, a próxima série repete a que ele acabou de fazer; o aquecimento não conta", () => {
    let a = treino();
    a.exercicios[0]!.series[0] = s("aquecimento", 10, 15, true);
    expect(painelDoTreino(a, null)!.reps).toBeNull();
    expect(marcarNaInicio(a, null, 0, 1, 0)).toBeNull();
    a = ajustarSerie(ajustarSerie(a, null, 0, "kg", 1), null, 0, "reps", 1);
    a = marcarNaInicio(a, null, 0, 1, 0)!;
    expect(painelDoTreino(a, null)).toMatchObject({ i: 2, kg: 2.5, reps: 10 });
    expect(marcarNaInicio(a, null, 0, 2, 0)!.exercicios[0]!.series[2]).toMatchObject({ kg: 2.5, reps: 10, feita: true });
  });
  it("− e + partem do que está valendo e não passam do limite", () => {
    const a = ajustarSerie(treino(), copia, 0, "kg", -1);
    expect(a.exercicios[0]!.series[0]!.kg).toBe(17.5);
    let b = treino();
    for (let i = 0; i < 20; i++) b = ajustarSerie(b, copia, 0, "reps", -1);
    expect(b.exercicios[0]!.series[0]!.reps).toBe(1);
  });
  it("exercício acabado não tem série da vez; pedir um fora da lista não quebra", () => {
    const a = treino();
    a.exercicios[1]!.series = [s("normal", 30, 8, true)];
    expect(painelDoTreino(a, null, 1)!.i).toBeNull();
    expect(painelDoTreino(a, null, 99)!.exercicio).toBe("Remada");
  });
});

describe("clima e matéria", () => {
  it("sol de dia, lua à noite, chuva quando chove, com cor e céu próprios", () => {
    const de = (icone: string, d: string, h: number) => tempoDaInicio(icone, d, h * 60, "06:00", "18:00").arte;
    expect([de("sun", "céu limpo", 12), de("sun", "céu limpo", 22), de("cloud-rain", "chuva fraca", 12), de("cloud-rain", "chuva fraca", 22), de("cloud", "parcialmente nublado", 12)])
      .toEqual(["sol", "lua", "chuva", "chuvaNoite", "solNuvem"]);
    for (const k of Object.keys(ARTES_DO_TEMPO)) expect(fundoDoTempo(k as keyof typeof ARTES_DO_TEMPO)).toMatch(/^<svg .*<\/svg>$/s);
  });
  it("matéria desconhecida tem cor", () => {
    expect(corDaMateria(undefined).claro).toMatch(/^#/);
    expect(corDaMateria("mat")).not.toEqual(corDaMateria("bio"));
  });
});

it("o arranjo do PC passa com os cards dele", () => {
  const v = layoutV3({ ordem: ["agenda", "musica", "atalhos"], ocultos: ["musica"], tamanhos: {} }, ["dia", "clima", "musica"], ["agenda"]);
  expect(v).toMatchObject({ ordem: ["dia", "clima", "musica", "agenda", "atalhos"], ocultos: ["agenda"], versao: 3 });
});
