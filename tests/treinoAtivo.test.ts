import { describe, expect, it } from 'vitest';
import {
  adicionarExercicio, adicionarSerie, ajustarDescanso, alternarFeita, anteriorDe, ativoDoHistorico, copiaComTreino, copiarAnterior, editarSerie,
  esquecido, fichaComMudancas, marcarTodas, montarAtivo, moverExercicio, mudouAFicha, naoMarcadas, paraEnviar, proximoTipo, relogio, removerSerie,
  resumoLocal, totais, trocarExercicio, trocarTipo,
} from '../src/lib/treinoAtivo';
import type { CopiaAcademia, Treino } from '../src/lib/rpc';

const T0 = Date.UTC(2026, 11, 21, 18);
const ficha: Treino[] = [{ id: 'a', nome: 'Treino A', ordem: 0, exercicios: [
  { nome: 'Supino', tipo: 'composto', aquecimento: 1, series: 3, reps: '8–10' },
  { nome: 'Rosca', tipo: 'isolador', aquecimento: 0, series: 2, reps: '10–12', descanso: 60 },
] }];
const copia: CopiaAcademia = {
  treinos: ficha, vez: 'a', treinosNoMes: 2, temFichaAnterior: false, em: T0,
  exercicios: {
    Supino: { anterior: [{ tipo: 'aquecimento', kg: 20, reps: 12 }, { tipo: 'normal', kg: 40, reps: 10 }, { tipo: 'normal', kg: 40, reps: 9 }], recorde: 40, sugestao: null, descansoS: 120, guia: null },
    Rosca: { anterior: [], recorde: null, sugestao: null, descansoS: 60, guia: null },
  },
  historico: [{ id: 'h1', nome: 'Treino A', inicio: T0 - 86400_000 * 3, fim: T0 - 86400_000 * 3 + 3600_000, series: 2, volume: 300, exercicios: [{ nome: 'Rosca', series: [{ kg: 12, reps: 12 }, { kg: 12, reps: 10 }] }] }],
};

describe('21/12: treino em andamento no celular', () => {
  it('monta pela ficha: aquecimento + séries, descanso da cópia', () => {
    const a = montarAtivo(ficha[0], copia, T0, 't-teste1');
    expect(a.exercicios[0].series.map((s) => s.tipo)).toEqual(['aquecimento', 'normal', 'normal', 'normal']);
    expect(a.exercicios[0].descansoS).toBe(120);
    expect(a.exercicios[1].series).toHaveLength(2);
    expect(naoMarcadas(a)).toBe(6);
  });
  it('ANTERIOR: da cópia; sem ela, do histórico', () => {
    expect(anteriorDe(copia, 'Supino', 1)).toEqual({ tipo: 'normal', kg: 40, reps: 10 });
    expect(anteriorDe(copia, 'Rosca', 1)).toEqual({ kg: 12, reps: 10 });
    expect(anteriorDe(copia, 'Nada', 0)).toBeNull();
  });
  it('✓ usa o digitado e completa com o anterior; liga o descanso; drop não descansa', () => {
    let a = montarAtivo(ficha[0], copia, T0, 't-teste1');
    a = editarSerie(a, 0, 1, 'kg', 42.5);
    const m = alternarFeita(a, 0, 1, anteriorDe(copia, 'Supino', 1), T0 + 60_000)!;
    expect(m.exercicios[0].series[1]).toEqual({ tipo: 'normal', kg: 42.5, reps: 10, feita: true });
    expect(m.descansoAte).toBe(T0 + 60_000 + 120_000);
    expect(m.ultimaSerieEm).toBe(T0 + 60_000);
    // Aquecimento descansa no máximo 60 s.
    expect(alternarFeita(m, 0, 0, anteriorDe(copia, 'Supino', 0), T0 + 70_000)!.descansoAte).toBe(T0 + 130_000);
    // Sem reps em lugar nenhum: a tela pede.
    expect(alternarFeita(m, 1, 0, null, T0)).toBeNull();
    const d = trocarTipo(trocarTipo(trocarTipo(editarSerie(m, 1, 0, 'reps', 8), 1, 0), 1, 0), 1, 0);
    expect(d.exercicios[1].series[0].tipo).toBe('drop');
    expect(alternarFeita(d, 1, 0, null, T0 + 200_000)!.descansoAte).toBe(m.descansoAte);
    // Desmarcar.
    expect(alternarFeita(m, 0, 1, null, T0)!.exercicios[0].series[1].feita).toBe(false);
  });
  it('tipos em ciclo, copiar anterior, + série, remover', () => {
    expect([proximoTipo('normal'), proximoTipo('aquecimento'), proximoTipo('falha'), proximoTipo('drop')]).toEqual(['aquecimento', 'falha', 'drop', 'normal']);
    let a = montarAtivo(ficha[0], copia, T0, 't-teste1');
    a = copiarAnterior(a, 0, 2, anteriorDe(copia, 'Supino', 2));
    expect(a.exercicios[0].series[2]).toMatchObject({ kg: 40, reps: 9, feita: false });
    a = adicionarSerie(a, 0);
    expect(a.exercicios[0].series).toHaveLength(5);
    expect(a.exercicios[0].series[4]).toMatchObject({ tipo: 'normal', feita: false });
    expect(removerSerie(a, 0, 4).exercicios[0].series).toHaveLength(4);
  });
  it('mexer nos exercícios e a ficha nova', () => {
    let a = montarAtivo(ficha[0], copia, T0, 't-teste1');
    expect(mudouAFicha(a, ficha[0])).toBe(false);
    a = adicionarExercicio(a, 'Tríceps corda', copia);
    a = moverExercicio(a, 2, -1);
    expect(a.exercicios.map((e) => e.nome)).toEqual(['Supino', 'Tríceps corda', 'Rosca']);
    a = trocarExercicio(a, 0, 'Supino inclinado', copia);
    expect(a.exercicios[0].nome).toBe('Supino inclinado');
    expect(mudouAFicha(a, ficha[0])).toBe(true);
    const nova = fichaComMudancas(ficha, a)[0];
    expect(nova.exercicios.map((e) => e.nome)).toEqual(['Supino inclinado', 'Tríceps corda', 'Rosca']);
    expect(nova.exercicios[2]).toMatchObject({ reps: '10–12', series: 2 });
  });
  it('descanso −15/+15/pular', () => {
    const a = { ...montarAtivo(ficha[0], copia, T0, 't-teste1'), descansoAte: T0 + 60_000, descansoTotal: 90 };
    expect(ajustarDescanso(a, 15, T0).descansoAte).toBe(T0 + 75_000);
    expect(ajustarDescanso(a, -15, T0).descansoAte).toBe(T0 + 45_000);
    expect(ajustarDescanso(a, -90, T0).descansoAte).toBeNull();
    expect(ajustarDescanso(a, 'pular', T0).descansoAte).toBeNull();
  });
  it('totais, marcar todas, o que vai para o PC, resumo e recorde', () => {
    let a = montarAtivo(ficha[0], copia, T0, 't-teste1');
    a = alternarFeita(a, 0, 0, anteriorDe(copia, 'Supino', 0), T0)!;
    a = alternarFeita(editarSerie(a, 0, 1, 'kg', 45), 0, 1, anteriorDe(copia, 'Supino', 1), T0)!;
    expect(totais(a)).toEqual({ series: 1, volume: 450 });
    const todas = marcarTodas(a, copia);
    // A 4ª série do supino não tem anterior nem valor: fica de fora.
    expect(naoMarcadas(todas)).toBe(1);
    const enviado = paraEnviar(a, T0, T0 + 3600_000);
    expect(enviado.exercicios).toHaveLength(1);
    expect(enviado.exercicios[0].series).toEqual([{ tipo: 'aquecimento', kg: 20, reps: 12 }, { tipo: 'normal', kg: 45, reps: 10 }]);
    expect(resumoLocal(a, copia).recordes).toEqual([{ exercicio: 'Supino', kg: 45 }]);
  });
  it('treino esquecido: 3 h sem série nova', () => {
    const a = montarAtivo(ficha[0], copia, T0, 't-teste1');
    expect(esquecido(a, T0 + 3600_000)).toBeUndefined();
    expect(esquecido(a, T0 + 4 * 3600_000)).toEqual({ fim: null });
    expect(esquecido({ ...a, ultimaSerieEm: T0 + 3600_000 }, T0 + 5 * 3600_000)).toEqual({ fim: T0 + 3600_000 });
  });
  it('a cópia muda sem o PC: histórico, ANTERIOR, recorde; editar e apagar', () => {
    let a = montarAtivo(ficha[0], copia, T0, 't-teste1');
    a = alternarFeita(editarSerie(editarSerie(a, 0, 1, 'kg', 50), 0, 1, 'reps', 6), 0, 1, null, T0)!;
    const c = copiaComTreino(copia, paraEnviar(a, T0, T0 + 3600_000));
    expect(c.historico[0]).toMatchObject({ id: 't-teste1', series: 1, volume: 300 });
    expect(c.exercicios.Supino.anterior).toEqual([{ tipo: 'normal', kg: 50, reps: 6 }]);
    expect(c.exercicios.Supino.recorde).toBe(50);
    const ed = ativoDoHistorico(c.historico[0], c);
    expect(ed.exercicios[0].series[0]).toMatchObject({ kg: 50, reps: 6, feita: true });
    expect(copiaComTreino(c, { apagar: 't-teste1' }).historico.map((h) => h.id)).toEqual(['h1']);
  });
  it('relógio', () => {
    expect(relogio(65_000)).toBe('1:05');
    expect(relogio(3_725_000)).toBe('1:02:05');
  });
});
