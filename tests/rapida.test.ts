import { describe, expect, it } from 'vitest';
import { COPIA_VAZIA, copiaComSessao, corrigir, feitoHoje, perguntaRapida } from '../src/lib/estudoSessao';
import { andamentoDoPalco, proximaSerie, type TreinoAtivo } from '../src/lib/treinoAtivo';

describe('Uma rápida', () => {
  it('três opções, com a certa no meio delas, e curta o bastante para a Início', () => {
    for (let n = 0; n < 90; n++) {
      const q = perguntaRapida(COPIA_VAZIA, n)!;
      expect(q.opcoes).toHaveLength(3);
      expect(new Set(q.opcoes).size).toBe(3);
      expect(q.opcoes).toContain(q.c);
      expect(q.e.length).toBeLessThanOrEqual(150);
    }
    // A certa não cai sempre no mesmo lugar.
    expect(new Set(Array.from({ length: 30 }, (_, n) => { const q = perguntaRapida(COPIA_VAZIA, n)!; return q.opcoes.indexOf(q.c); })).size).toBe(3);
  });
  it('respondida, sai da frente e conta no desempenho sem marcar o resto do dia', () => {
    const q = perguntaRapida(COPIA_VAZIA)!, agora = Date.now();
    const c = copiaComSessao(COPIA_VAZIA, corrigir({ id: 'r-1', tipo: 'rapida', prova: 'fuvest', questoes: [q] }, { [q.id]: q.c }, agora));
    expect(perguntaRapida(c)!.id).not.toBe(q.id);
    expect(c.temas[q.tema]).toMatchObject({ ok: 1, n: 1 });
    expect(feitoHoje(c, 'materia', agora)).toBe(false);
  });
});

describe('o treino em andamento no palco', () => {
  const s = (feita: boolean) => ({ tipo: 'normal' as const, kg: null, reps: null, feita });
  const a = { id: 't', treinoId: 'x', nome: 'Peito', inicio: 0, descansoAte: 99, exercicios: [{ nome: 'Supino', descansoS: 90, series: [s(true), s(true)] }, { nome: 'Crucifixo', descansoS: 60, series: [s(true), s(false), s(false)] }] } as unknown as TreinoAtivo;
  it('acha a próxima série e a carga da última vez', () => {
    expect(proximaSerie(a)).toEqual({ ex: 1, i: 1 });
    const copia = { treinos: [], historico: [], exercicios: { Crucifixo: { anterior: [{ kg: 12, reps: 12 }, { kg: 12.5, reps: 10 }] } } } as never;
    expect(andamentoDoPalco(a, copia)).toEqual({ nome: 'Peito', exercicio: 'Crucifixo', serie: 2, series: 3, descansoAte: 99, anterior: '12,5 kg × 10' });
  });
  it('tudo marcado: não há o que mostrar', () => {
    expect(andamentoDoPalco({ ...a, exercicios: a.exercicios.slice(0, 1) }, null)).toBeNull();
  });
});
