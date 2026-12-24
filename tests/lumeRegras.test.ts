import { describe, expect, it } from 'vitest';
import { alvoDoLume, ehMarcaNoPc, ehNoCelular, lerAjusteDoLume, limparResposta, linhaDoLume, lugarPadrao, naBorda, nomeDaVelocidade, peleDoLume, TAM } from '../src/lib/lumeRegras';
import type { EstadoDoLume } from '../src/lib/rpc';

const W = 390, H = 844;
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
    expect(lerAjusteDoLume(null)).toEqual({ ligado: true, pos: null });
    expect(lerAjusteDoLume('lixo')).toEqual({ ligado: true, pos: null });
    expect(lerAjusteDoLume('{"ligado":false,"pos":{"x":"a","y":2}}')).toEqual({ ligado: false, pos: null });
    expect(lerAjusteDoLume('{"pos":{"x":10,"y":200}}')).toEqual({ ligado: true, pos: { x: 10, y: 200 } });
  });
  it('solto em qualquer lugar, encosta na borda e nunca sai da tela', () => {
    for (const [w, h] of [[390, 844], [844, 390], [320, 480]]) for (const x of [-500, 0, 150, 200, 9999]) for (const y of [-500, 100, 9999]) {
      const p = naBorda({ x, y }, w, h);
      expect(p.x).toBeGreaterThanOrEqual(10); expect(p.x + TAM).toBeLessThanOrEqual(w);
      expect(p.y).toBeGreaterThanOrEqual(64); expect(p.y + TAM).toBeLessThanOrEqual(h);
    }
    expect(naBorda({ x: 120, y: 300 }, W, H).x).toBe(10);
    expect(naBorda({ x: 240, y: 300 }, W, H).x).toBe(W - TAM - 10);
  });
  it('a abertura pousa onde o Lume está; desligado, em lugar nenhum', () => {
    const p = lugarPadrao(W, H);
    expect(alvoDoLume({ ligado: true, pos: null }, W, H)).toEqual({ x: p.x + TAM / 2, y: p.y + TAM / 2, tam: TAM });
    expect(alvoDoLume({ ligado: false, pos: null }, W, H)).toBeNull();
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
