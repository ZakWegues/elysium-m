import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PARTES, parteDoExercicio, parteDoTexto, parteDoTreino } from '../src/lib/partesDoCorpo';

const treino = (nome: string, ...ex: [string, number][]) => ({ nome, exercicios: ex.map(([n, series]) => ({ nome: n, series })) });

describe('22/12: o ícone do corpo', () => {
  it('cada parte tem a sua imagem', () => {
    for (const p of PARTES) expect(existsSync(resolve(__dirname, '..', 'assets', 'corpo', `${p}.webp`)), p).toBe(true);
  });

  it('o treino usa o primeiro músculo do nome', () => {
    expect(parteDoTreino(treino('Treino A: peito e bíceps'), null)).toBe('peito');
    expect(parteDoTreino(treino('Costas e tríceps'), null)).toBe('costas');
    expect(parteDoTreino(treino('Treino C - PERNAS'), null)).toBe('quadriceps');
    expect(parteDoTreino(treino('Braço'), null)).toBe('biceps');
    expect(parteDoTreino(treino('Ombros + trapézio'), null)).toBe('ombros');
  });

  it('sem músculo no nome, vale o que tem mais séries', () => {
    expect(parteDoTreino(treino('Treino B', ['Rosca direta', 3], ['Puxada alta', 4], ['Remada baixa', 4]), null)).toBe('costas');
    expect(parteDoTreino({ nome: 'Treino livre', exercicios: [{ nome: 'Leg press', series: [1, 2, 3] }, { nome: 'Supino', series: [1] }] }, null)).toBe('quadriceps');
    expect(parteDoTreino(treino('Treino X', ['Coisa inventada', 3]), null)).toBeNull();
  });

  it.each([
    ['Supino reto com barra', 'peito'], ['Crucifixo inverso', 'ombros'], ['Elevação lateral', 'ombros'], ['Encolhimento', 'trapezio'],
    ['Tríceps corda', 'triceps'], ['Supino fechado', 'triceps'], ['Rosca martelo', 'biceps'], ['Mesa flexora', 'posteriores'], ['Stiff', 'posteriores'],
    ['Cadeira extensora', 'quadriceps'], ['Cadeira adutora', 'adutores'], ['Cadeira abdutora', 'gluteos'], ['Elevação pélvica', 'gluteos'], ['Glúteo coice no cabo', 'gluteos'],
    ['Panturrilha em pé', 'panturrilhas'], ['Prancha', 'abdomen'], ['Esteira', 'cardio'], ['Remada unilateral (serrote)', 'costas'],
  ])('%s → %s', (nome, parte) => { expect(parteDoExercicio(nome)).toBe(parte); });

  it('o catálogo manda no exercício; cardio continua cardio', () => {
    expect(parteDoExercicio('Máquina nova', 'costas (dorsais)')).toBe('costas');
    expect(parteDoExercicio('Esteira', 'quadríceps')).toBe('cardio');
    expect(parteDoTexto('posteriores da coxa')).toBe('posteriores');
    expect(parteDoTexto('posterior de ombro')).toBe('ombros');
  });
});
