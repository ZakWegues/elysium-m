import { describe, expect, it } from 'vitest';
import { alvoDoLume, criarAvisador, ehMarcaNoPc, ehNoCelular, lerAjusteDoLume, limparResposta, linhaDoLume, nomeDaVelocidade, paraFalar, pedidoInteiro, peleDoLume } from '../src/lib/lumeRegras';
import type { EstadoDoLume } from '../src/lib/rpc';

const W = 390;
const estado = (e: Partial<EstadoDoLume>): EstadoDoLume => ({ trabalhando: true, pedido: 'x', agora: '', passos: [], pergunta: null, confirma: null, fim: null, ...e } as EstadoDoLume);
const tema = { claro: false, surface: '#1a1a1a', surfaceRaised: '#262626', text: '#ffffff', textMuted: '#aaaaaa', border: '#333333', primary: '#d9a441', onPrimary: '#111111' };

describe('conversa ao vivo com o Lume (24/12)', () => {
  it('os avisos esperam os dois calarem, e das explicações só a mais nova', () => {
    let t = 0; const ditos: string[] = [], a = criarAvisador((x) => ditos.push(x), () => t);
    t = 10_000; a.chegou('[explicação da jogada: um]'); a.chegou('[explicação da jogada: dois]'); a.chegou('[pergunta: qual conta?]');
    expect(ditos).toEqual([]);
    a.eleFala(true); a.elaFala(false); expect(ditos).toEqual([]);
    a.eleFala(false); expect(ditos).toEqual(['[explicação da jogada: dois]\n[pergunta: qual conta?]']);
  });
  it('contou um: o próximo espera ela falar; se ela não falou nada, segue depois de 6 s', () => {
    let t = 10_000; const ditos: string[] = [], a = criarAvisador((x) => ditos.push(x), () => t);
    a.elaFala(false); a.chegou('um'); a.chegou('dois'); expect(ditos).toEqual(['um']);
    a.elaFala(true); a.elaFala(false); expect(ditos).toEqual(['um', 'dois']);
    a.chegou('três'); expect(ditos).toHaveLength(2); t += 7000; a.chegou('quatro'); expect(ditos[2]).toBe('três\nquatro');
  });
  it('a restrição dele vai junto quando o modelo esquece', () => {
    expect(pedidoInteiro('escrever o e-mail', 'escreve o e-mail mas não envia')).toContain('não envia');
    expect(pedidoInteiro('escrever sem enviar', 'escreve mas não envia')).toBe('escrever sem enviar');
    expect(pedidoInteiro('abrir o sorteio', 'abre o sorteio')).toBe('abrir o sorteio');
  });
});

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
