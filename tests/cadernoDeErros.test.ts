import { describe, expect, it } from 'vitest';
import { errosDeHoje, noCaderno, situacao, somarResposta, type RespostaNoCaderno } from '../src/lib/cadernoDeErros';
import { COPIA_VAZIA, copiaComSessao, fezOsDezMinutos, mapaDoEstudo, montar, segundosDa, temaDe } from '../src/lib/estudoSessao';
import type { CopiaEstudo } from '../src/lib/rpc';

const DIA = 86_400_000;
const T0 = new Date(2026, 11, 21, 15).getTime();
const respostas = (...l: [number, boolean][]) => l.reduce<RespostaNoCaderno[]>((r, [em, ok]) => somarResposta(r, em, ok), []);
const questao = (id: string): CopiaEstudo['erros'][number] => ({ id, tema: 'hist-idade-media', e: 'Pergunta', a: ['a', 'b', 'c', 'd', 'e'], c: 2, x: 'Porque sim' });

describe('caderno de erros (26/12)', () => {
  it('só sai com acerto em dois dias diferentes', () => {
    expect(situacao(respostas([T0, false]), T0)).toEqual({ acertos: 0, saiu: false, hoje: true });
    // Dois acertos no mesmo dia valem um, e ela espera o dia seguinte.
    const umDia = respostas([T0, false], [T0 + 1000, true], [T0 + 2000, true]);
    expect(situacao(umDia, T0 + 3000)).toEqual({ acertos: 1, saiu: false, hoje: false });
    expect(situacao(umDia, T0 + DIA)).toMatchObject({ saiu: false, hoje: true });
    expect(situacao(somarResposta(umDia, T0 + DIA, true), T0 + DIA)).toMatchObject({ acertos: 2, saiu: true });
  });

  it('errar de novo zera a conta', () => {
    const r = respostas([T0, false], [T0 + DIA, true], [T0 + 2 * DIA, false], [T0 + 3 * DIA, true]);
    expect(situacao(r, T0 + 3 * DIA)).toMatchObject({ acertos: 1, saiu: false });
  });

  it('a ordem de chegada não muda nada e a mesma resposta não conta duas vezes', () => {
    const l: [number, boolean][] = [[T0, false], [T0 + DIA, true], [T0 + 2 * DIA, true]];
    expect(respostas(l[2]!, l[0]!, l[1]!, l[1]!, l[0]!)).toEqual(respostas(...l));
  });

  it('questão guardada na versão de antes, sem respostas, está para hoje', () => {
    expect(errosDeHoje([questao('q')], T0)).toHaveLength(1);
    expect(noCaderno([questao('q')])).toHaveLength(1);
  });

  it('na cópia: erra, acerta hoje (fica), acerta amanhã (sai); a sessão de refazer respeita o dia', () => {
    const s = (id: string, em: number, acertou: boolean) => ({ id, tipo: 'erros' as const, prova: 'fuvest' as const, em, respostas: [{ id: 'q', tema: 'hist-idade-media', acertou, ...(acertou ? {} : { questao: questao('q') }) }] });
    let c = copiaComSessao(COPIA_VAZIA, s('1', T0, false));
    c = copiaComSessao(c, s('2', T0 + 1000, true));
    expect(c.erros).toHaveLength(1);
    expect(montar({ tipo: 'erros' }, c, [], Math.random, T0 + 2000)).toEqual([]);
    expect(montar({ tipo: 'erros' }, c, [], Math.random, T0 + DIA)).toEqual([questao('q')]);
    expect(copiaComSessao(c, s('3', T0 + DIA, true)).erros).toEqual([]);
  });
});

describe('sessão de 10 minutos', () => {
  const soma = (qs: { e: string; a: string[]; x: string }[]) => qs.reduce((n, q) => n + segundosDa(q as Parameters<typeof segundosDa>[0]), 0);
  it('cabe em 10 minutos, sem repetir, e os erros vêm primeiro', () => {
    for (let i = 0; i < 30; i++) {
      const c: CopiaEstudo = { ...COPIA_VAZIA, erros: ['a', 'b'].map(questao) };
      const qs = montar({ tipo: 'rapida' }, c);
      expect(qs.length).toBeGreaterThanOrEqual(5);
      expect(soma(qs)).toBeLessThanOrEqual(600);
      expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
      expect(qs.slice(0, 2).map((q) => q.id).sort()).toEqual(['a', 'b']);
    }
  });
  it('"Uma rápida" da Início não marca como feita', () => {
    const h = (n: number) => ({ ...COPIA_VAZIA, historico: [{ tipo: 'rapida' as const, prova: 'fuvest' as const, ok: 1, n, em: T0 }] });
    expect([fezOsDezMinutos(h(1), T0), fezOsDezMinutos(h(7), T0), fezOsDezMinutos(h(7), T0 + DIA)]).toEqual([false, true, false]);
  });
});

describe('mapa do que falta', () => {
  const de = (temas: CopiaEstudo['temas']) => mapaDoEstudo({ ...COPIA_VAZIA, temas }).find((m) => m.id === 'bio')!;
  const bio = de({}).temas.novo.map((t) => t.id);
  it('sem nada feito, falta tudo e o passo é começar o primeiro', () => {
    expect(de({})).toMatchObject({ firmes: 0, faltam: bio.length, passo: { situacao: 'novo', tema: { id: bio[0] } } });
  });
  it('o pior tema começado vem antes de um novo; o firme sai da conta', () => {
    const m = de({ [bio[0]!]: { ok: 5, n: 5, em: 1 }, [bio[1]!]: { ok: 3, n: 4, em: 1 }, [bio[2]!]: { ok: 1, n: 6, em: 1 } });
    expect(m).toMatchObject({ firmes: 1, faltam: bio.length - 1, passo: { situacao: 'firmar', tema: { id: bio[2] }, porque: 'Você acerta 17% aqui.' } });
    expect(m.temas.firmar.map((t) => t.id)).toEqual([bio[2], bio[1]]);
  });
  it('com tudo firme, manda rever o mais antigo', () => {
    const m = de(Object.fromEntries(bio.map((id, i) => [id, { ok: 5, n: 5, em: 100 - i }])));
    expect(m).toMatchObject({ faltam: 0, passo: { situacao: 'firme', tema: { id: bio[bio.length - 1] } } });
  });
  it('toda matéria tem um próximo passo dela mesma', () => {
    for (const m of mapaDoEstudo(COPIA_VAZIA)) expect(temaDe(m.passo.tema.id)!.materia).toBe(m.id);
  });
});
