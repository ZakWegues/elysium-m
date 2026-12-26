import { describe, expect, it } from 'vitest';
import { COPIA_VAZIA, corrigir, temaDe } from '../src/lib/estudoSessao';
import {
  andando, blocoAtual, blocoNovo, comecarSimulado, duracao, fecharBloco, minutosDo, MODELOS, modelosDe, montarSimulado, ondeParou, parado, pausar, questoesDo, relogio, restaMs, retomar, usadoMs, venceuEm, type SessaoAtiva,
} from '../src/lib/simulado';

// 26/12: o simulado por prova, em blocos. O relógio é uma hora marcada, então o app fechado não o para.
const T0 = new Date(2026, 11, 26, 14).getTime();
const MIN = 60_000;
const modelo = (prova: 'fuvest' | 'enem' | 'provao', id: string) => modelosDe(prova).find((m) => m.id === id)!;
const novo = (prova: 'fuvest' | 'enem' | 'provao' = 'enem', id = 'dia1') => comecarSimulado(modelo(prova, id), 'c-1', 'Simulado', COPIA_VAZIA, [], T0);
/** Fechar o app é guardar em JSON e ler de novo. */
const reabrir = (s: SessaoAtiva): SessaoAtiva => JSON.parse(JSON.stringify(s)) as SessaoAtiva;

describe('modelos', () => {
  it('têm o tamanho e o tempo da prova, cabem num envio ao PC e não repetem questão', () => {
    expect([questoesDo(modelo('fuvest', 'completo')), minutosDo(modelo('fuvest', 'completo'))]).toEqual([80, 300]);
    expect([questoesDo(modelo('enem', 'dia1')), questoesDo(modelo('enem', 'dia2')), minutosDo(modelo('enem', 'dia2'))]).toEqual([90, 90, 300]);
    expect([questoesDo(modelo('provao', 'dia1')), questoesDo(modelo('provao', 'dia2'))]).toEqual([48, 42]);
    for (const m of MODELOS) {
      const nome = `${m.prova} ${m.id}`, { questoes, blocos } = montarSimulado(m, COPIA_VAZIA);
      expect(questoes, nome).toHaveLength(questoesDo(m));
      expect(questoes.length, nome).toBeLessThanOrEqual(120);
      expect(new Set(questoes.map((q) => q.id)).size, nome).toBe(questoes.length);
      m.partes.forEach((p, i) => { const b = blocos[i]!; expect(questoes.slice(b.de, b.de + b.n).every((q) => temaDe(q.tema)!.materia in p.qs), `${nome} ${p.nome}`).toBe(true); });
    }
  });
});

describe('relógio', () => {
  it('com o app fechado ou o aparelho dormindo, o tempo anda igual', () => {
    const s = reabrir(novo());
    expect(restaMs(s, T0 + 50 * MIN)).toBe(85 * MIN);
    expect(venceuEm(s, T0 + 134 * MIN)).toBeNull();
    expect(venceuEm(s, T0 + 9 * 60 * MIN)).toBe(T0 + 135 * MIN);
  });

  it('pausado não anda, nem dias depois, e volta de onde parou', () => {
    let s: SessaoAtiva = { ...novo(), i: 12 };
    s = reabrir(pausar(s, T0 + 30 * MIN));
    expect([parado(s), andando(s), restaMs(s, T0 + 5 * 1440 * MIN), venceuEm(s, T0 + 5 * 1440 * MIN)]).toEqual([true, false, 105 * MIN, null]);
    const volta = T0 + 5 * 1440 * MIN;
    s = retomar(s, volta);
    expect([s.i, restaMs(s, volta + 5 * MIN), usadoMs(s, volta + 5 * MIN)]).toEqual([12, 100 * MIN, 35 * MIN]);
    expect(pausar(pausar(s, volta), volta + MIN)).toEqual(pausar(s, volta));
    expect(retomar(s, volta + MIN)).toBe(s);
  });

  it('entrega o bloco: em branco vira erro, a sobra passa adiante e o próximo espera parado', () => {
    const s = novo(), q = s.questoes[0]!;
    const { sessao, acabou } = fecharBloco({ ...s, resp: { [q.id]: q.c } }, T0 + 100 * MIN);
    expect(acabou).toBe(false);
    expect(blocoAtual(sessao)).toMatchObject({ nome: 'Humanas', de: 45, n: 45 });
    expect([sessao.i, Object.keys(sessao.resp).length, sessao.resp[q.id], restaMs(sessao, T0 + 999 * MIN), blocoNovo(sessao)]).toEqual([45, 45, q.c, (135 + 35) * MIN, true]);
    const fim = fecharBloco(retomar(sessao, T0 + 200 * MIN), T0 + 260 * MIN);
    expect([fim.acabou, usadoMs(fim.sessao), Object.keys(fim.sessao.resp).length]).toEqual([true, 160 * MIN, 90]);
  });

  it('o tempo que acaba com o app fechado fecha só aquele bloco, na hora em que acabou', () => {
    const s = reabrir(novo()), em = venceuEm(s, T0 + 1440 * MIN)!;
    const { sessao, acabou } = fecharBloco(s, em);
    expect([acabou, restaMs(sessao, T0 + 1440 * MIN), usadoMs(sessao)]).toEqual([false, 135 * MIN, 135 * MIN]);
  });

  it('encerrar no intervalo conta só o que já foi feito', () => {
    const { sessao } = fecharBloco(novo(), T0 + MIN);
    expect(corrigir(sessao, sessao.resp, T0 + 2 * MIN).respostas).toHaveLength(45);
  });

  it('simulado começado na versão de antes, sem blocos, ainda abre e fecha', () => {
    const { blocos: _b, bloco: _c, pausa: _p, desde: _d, usado: _u, ...velho } = novo('fuvest', 'curto');
    expect(blocoAtual(velho).n).toBe(15);
    expect(usadoMs(velho, T0 + 10 * MIN)).toBe(10 * MIN);
    expect(fecharBloco(velho, T0 + 10 * MIN).acabou).toBe(true);
    expect(restaMs(pausar(velho, T0 + 10 * MIN))).toBe(35 * MIN);
  });

  it('os textos', () => {
    expect([relogio(65_000), relogio(3_909_000), relogio(0)]).toEqual(['01:05', '1:05:09', '00:00']);
    expect([duracao(45), duracao(300), duracao(135)]).toEqual(['45 min', '5h', '2h15']);
    const s = novo();
    expect(ondeParou(s, T0 + 100 * MIN)).toBe('0 de 90 respondidas · faltam 35 min');
    expect(ondeParou(pausar(s, T0), T0)).toContain('relógio parado');
    expect(ondeParou(s, T0 + 1440 * MIN)).toContain('o tempo acabou');
  });
});
