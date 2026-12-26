import { describe, expect, it } from 'vitest';
import { botaoDoDia, montarDia, noDia, semanaDe, sobrouHoje, type ParaMontar } from '../src/lib/meuDia';
import type { Tarefa } from '../src/lib/rpc';

const em = (dia: number, h = 0, m = 0) => new Date(2026, 11, dia, h, m).getTime(); // 28 = segunda
const tarefa = (id: string, prazo?: number, mais: Partial<Tarefa> = {}): Tarefa => ({ id, texto: id, feita: false, criadaEm: 0, origem: 'manual', ...(prazo ? { prazo } : {}), ...mais });
const nada: ParaMontar = { tarefas: [], escola: [], estudo: [], treino: null, jogo: null };

describe('26/12: a semana', () => {
  it('sete dias a partir de hoje, o atrasado em hoje', () => {
    const s = semanaDe([tarefa('velha', em(25, 9)), tarefa('b', em(30, 10)), tarefa('a', em(30, 8)), tarefa('sem'), tarefa('longe', em(28, 9) + 9 * 86_400_000), tarefa('feita', em(28, 9), { feita: true })], em(28, 12));
    expect(s.map((d) => d.nome)).toEqual(['hoje', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']);
    expect(s.map((d) => d.tarefas.map((t) => t.id))).toEqual([['velha'], [], ['a', 'b'], [], [], [], []]);
    expect(s[4]).toMatchObject({ dia: '2027-01-01', numero: 1 });
  });
  it('mudar de dia guarda a hora; hoje com a hora passada vira daqui a uma hora', () => {
    expect(noDia(tarefa('x', em(28, 14, 30)), '2026-12-31', em(28, 10))).toEqual({ quando: '2026-12-31T14:30', semHora: false });
    expect(noDia(tarefa('x', em(28, 8), { semHora: true }), '2026-12-31', em(28, 10))).toEqual({ quando: '2026-12-31', semHora: true });
    expect(noDia(tarefa('x'), '2026-12-28', em(28, 10))).toEqual({ quando: '2026-12-28', semHora: true });
    expect(noDia(tarefa('x', em(29, 9)), '2026-12-28', em(28, 17, 5))).toEqual({ quando: '2026-12-28T18:15', semHora: false });
    expect(noDia(tarefa('x'), '2026-12-28', em(28, 23, 50)).quando).toBe('2026-12-28T23:45');
  });
});

describe('26/12: montar e fechar o dia', () => {
  const cheio: ParaMontar = {
    tarefas: [tarefa('dentista', em(28, 15)), tarefa('velha', em(26, 9)), tarefa('amanha', em(29, 9))],
    escola: [{ item: 'e1', titulo: 'Redação', prazo: em(28, 23), feito: false }, { item: 'e2', titulo: 'Depois', prazo: em(29, 23), feito: false }],
    estudo: [{ id: 'b1', titulo: 'Funções', feito: false }, { id: 'b2', titulo: 'Já fiz', feito: true }],
    treino: { id: 't', nome: 'Treino A', feito: false }, jogo: 'Hades',
  };
  it('escola, estudo, treino, tarefa e jogo, em volta do que tem hora', () => {
    expect(montarDia(cheio, em(28, 13, 5)).map((b) => [b.hora, b.titulo])).toEqual([
      ['13:15', 'Redação'], ['14:15', 'Funções'], ['15:00', 'dentista'], ['15:30', 'Treino A'], ['16:45', 'velha'], ['17:30', 'Hades'],
    ]);
  });
  it('não passa das 22h30 nem sobrepõe', () => {
    const b = montarDia(cheio, em(28, 20, 50));
    expect(b.map((x) => [x.hora, x.titulo])).toEqual([['21:00', 'Redação'], ['22:00', 'Funções']]);
    expect(montarDia(cheio, em(28, 23))).toEqual([]);
  });
  it('de noite, com algo aberto, o botão fecha o dia; o de amanhã não conta', () => {
    expect(sobrouHoje(cheio.tarefas, em(28, 20)).map((t) => t.id)).toEqual(['dentista', 'velha']);
    expect(botaoDoDia(cheio, false, em(28, 13))).toBe('montar');
    expect(botaoDoDia(cheio, true, em(28, 13))).toBeNull();
    expect(botaoDoDia(cheio, true, em(28, 20))).toBe('fechar');
    expect(botaoDoDia(nada, false, em(28, 20))).toBeNull();
    expect(botaoDoDia({ ...nada, jogo: 'Hades' }, false, em(28, 13))).toBeNull();
  });
});
