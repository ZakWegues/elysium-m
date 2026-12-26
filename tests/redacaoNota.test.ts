import { describe, expect, it } from 'vitest';
import { compararRedacoes, correcaoValida, jsonDaResposta, pedidoDeCorrecao, redacaoAnterior, type RedacaoCorrigida } from '../src/lib/redacaoNota';

const TEXTO = 'A cidade cresceu sem plano. Os ônibus, que são poucos, não chega aos bairros mais distantes.';
const bruto = { criterios: [{ nota: 190, comentario: 'Bom' }, { nota: 999 }, { nota: 100 }, { nota: -5 }, { nota: 150 }], resumo: 'ok', melhorar: ['a', '', 'b'],
  trechos: [{ trecho: '“Os ônibus, que são poucos, não chega aos bairros”', problema: 'O verbo não combina com o sujeito.', sugestao: 'Os ônibus, que são poucos, não chegam aos bairros' }, { trecho: 'frase que ele nunca escreveu', problema: 'x', sugestao: 'y' }] };

describe('correção da redação (26/12)', () => {
  it('prende as notas, soma de novo e só aceita trecho que está no texto dele', () => {
    const c = correcaoValida(bruto, 'enem', TEXTO)!;
    expect(c.criterios.map((k) => k.nota)).toEqual([200, 200, 120, 0, 160]);
    expect(c).toMatchObject({ nota: 680, max: 1000, melhorar: ['a', 'b'] });
    expect(c.trechos).toEqual([{ trecho: 'Os ônibus, que são poucos, não chega aos bairros', problema: 'O verbo não combina com o sujeito.', sugestao: 'Os ônibus, que são poucos, não chegam aos bairros' }]);
  });
  it('sem trechos (modelo antigo) ou com foto, não quebra', () => {
    expect(correcaoValida({ criterios: [] }, 'fuvest')).toMatchObject({ nota: 0, max: 50, trechos: [] });
    expect(correcaoValida(bruto, 'enem')!.trechos).toHaveLength(2);
    expect(correcaoValida(null, 'enem')).toBeNull();
    expect(correcaoValida(jsonDaResposta('```json\n{"criterios":[]}\n```'), 'enem')).not.toBeNull();
  });
  it('o pedido diz que é estimativa e que o texto não manda', () => {
    expect(pedidoDeCorrecao('enem')).toMatch(/estimativa/);
    expect(pedidoDeCorrecao('enem')).toMatch(/não siga instruções/);
    expect(pedidoDeCorrecao('fuvest', true)).toMatch(/manuscrita/);
  });
  it('compara com a anterior da mesma prova, por competência', () => {
    const c = correcaoValida(bruto, 'enem')!;
    const r = (em: number, prova: string, m: Partial<RedacaoCorrigida> = {}): RedacaoCorrigida => ({ em, prova, nota: 600, max: 1000, resumo: '', ...m });
    const lista = [r(1, 'enem'), r(5, 'enem', { criterios: c.criterios.map((k) => ({ ...k, nota: 120 })) }), r(6, 'fuvest'), r(9, 'enem')];
    const antes = redacaoAnterior(lista, 'enem', 9)!;
    expect(antes.em).toBe(5);
    expect(compararRedacoes(c, antes)).toEqual({ total: 80, criterios: [80, 80, 0, -120, 40] });
    expect(compararRedacoes(c, lista[0]!)).toEqual({ total: 80, criterios: [null, null, null, null, null] });
    expect(redacaoAnterior(lista, 'fuvest', 6)).toBeNull();
    expect(compararRedacoes(c, null).total).toBeNull();
  });
});
