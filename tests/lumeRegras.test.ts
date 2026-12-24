import { describe, expect, it } from 'vitest';
import { alvoDoLume, ehMarcaNoPc, ehNoCelular, lerAjusteDoLume, limparResposta, linhaDoLume, nomeDaVelocidade, paraFalar, peleDoLume } from '../src/lib/lumeRegras';
import type { EstadoDoLume } from '../src/lib/rpc';

const W = 390;
const estado = (e: Partial<EstadoDoLume>): EstadoDoLume => ({ trabalhando: true, pedido: 'x', agora: '', passos: [], pergunta: null, confirma: null, fim: null, ...e } as EstadoDoLume);
const tema = { claro: false, surface: '#1a1a1a', surfaceRaised: '#262626', text: '#ffffff', textMuted: '#aaaaaa', border: '#333333', primary: '#d9a441', onPrimary: '#111111' };

describe('Lume no celular (24/12)', () => {
  it('onde fazer: a frase manda, depois a chave; sem permissão, sempre o PC', () => {
    expect(ehNoCelular('abre o zap', true, true)).toBe(true);
    expect(ehNoCelular('abre o zap', false, true)).toBe(false);
    expect(ehNoCelular('abre o zap no celular', false, true)).toBe(true);
    expect(ehNoCelular('Abre o Chrome no computador', true, true)).toBe(false);
    expect(ehNoCelular('abre o zap no celular', true, false)).toBe(false);
  });
  it('marcar na tela do PC só com PC/computador no pedido', () => {
    expect(ehMarcaNoPc('circula o YouTube no PC')).toBe(true);
    expect(ehMarcaNoPc('onde está o Gmail no computador?')).toBe(true);
    expect(ehMarcaNoPc('circula o YouTube')).toBe(false);
    expect(ehMarcaNoPc('abre o spotify no pc')).toBe(false);
  });
  it('a resposta sai sem Markdown cru', () => {
    expect(limparResposta('## Oi\n**tudo** bem\n```js\nx\n```')).toBe('Oi\ntudo bem\n\nx');
  });
  it('o ajuste guardado é conferido', () => {
    expect(lerAjusteDoLume(null)).toEqual({ ligado: true });
    expect(lerAjusteDoLume('lixo')).toEqual({ ligado: true });
    // O lugar guardado do botão flutuante de antes não vale mais.
    expect(lerAjusteDoLume('{"ligado":false,"pos":{"x":10,"y":2}}')).toEqual({ ligado: false });
  });
  it('a abertura pousa no botão do topo; desligado, em lugar nenhum', () => {
    expect(alvoDoLume({ ligado: true }, W, 30)).toEqual({ x: 306, y: 58, tam: 40 });
    expect(alvoDoLume({ ligado: false }, W, 30)).toBeNull();
  });
  it('fala só a explicação nova, e nada depois que acaba', () => {
    const passos = [{ texto: 'a', em: 1, voz: true as const }, { texto: 'b', em: 2, voz: true as const }, { texto: 'c', em: 3 }];
    expect(paraFalar(estado({ passos }), 0)?.texto).toBe('b');
    expect(paraFalar(estado({ passos }), 2)).toBeNull();
    expect(paraFalar(estado({ passos, trabalhando: false }), 0)).toBeNull();
  });
  it('a linha mostra primeiro o que espera de você', () => {
    expect(linhaDoLume(null)).toBe('');
    expect(linhaDoLume(estado({ trabalhando: false, agora: 'Clicando' }))).toBe('');
    expect(linhaDoLume(estado({ agora: 'Clicando em Salvar' }))).toBe('Clicando em Salvar');
    expect(linhaDoLume(estado({ agora: 'x', confirma: 'enviar o e-mail' }))).toBe('Posso? enviar o e-mail');
    expect(linhaDoLume(estado({ agora: 'x', pergunta: 'Qual deles?' }))).toBe('Qual deles?');
  });
  it('velocidade com nome, e cada design com a sua pele', () => {
    expect([0, 30, 50, 70, 100].map(nomeDaVelocidade)).toEqual(['Bem devagar', 'Calmo', 'Normal', 'Rápido', 'Muito rápido']);
    expect(peleDoLume('basico', tema).ceu[0]).toBe(tema.surface);
    expect(peleDoLume('galatico', tema).ceu).not.toEqual(peleDoLume('galatico', { ...tema, claro: true }).ceu);
    expect(peleDoLume('colorido', tema).estrelas).toBe('');
  });
});
