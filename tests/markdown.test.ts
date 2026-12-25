import { describe, expect, it } from 'vitest';
import { celulas, ehSeparadorDeTabela, paraFala, parseInline, parseMarkdown, textoPuro } from '../src/lib/markdown';

describe('markdown das bolhas (bloco 130)', () => {
  it('trechos dentro da linha: negrito, código, link, itálico', () => {
    expect(parseInline('um **SSD** usa `NAND` e [isto](https://x.com/a) é *rápido*.')).toEqual([
      { tipo: 'texto', texto: 'um ' },
      { tipo: 'negrito', texto: 'SSD' },
      { tipo: 'texto', texto: ' usa ' },
      { tipo: 'codigo', texto: 'NAND' },
      { tipo: 'texto', texto: ' e ' },
      { tipo: 'link', texto: 'isto', url: 'https://x.com/a' },
      { tipo: 'texto', texto: ' é ' },
      { tipo: 'italico', texto: 'rápido' },
      { tipo: 'texto', texto: '.' },
    ]);
  });

  it('não confunde asterisco de conta com itálico', () => {
    expect(parseInline('2*3*4 = 24').every(t => t.tipo === 'texto')).toBe(true);
  });

  it('blocos: título, listas, parágrafos e código', () => {
    const b = parseMarkdown('## Como funciona\nUm SSD\nnão gira.\n\n1. **Memória**: flash\n2) Controlador\n- item\n```js\nconst x = 1;\n```');
    expect(b.map(x => x.tipo)).toEqual(['titulo', 'paragrafo', 'item', 'item', 'item', 'codigo']);
    expect(b[1]).toEqual({ tipo: 'paragrafo', trechos: [{ tipo: 'texto', texto: 'Um SSD não gira.' }] });
    expect(b[3]).toMatchObject({ marcador: '2.' });
    expect(b[4]).toMatchObject({ marcador: '•' });
    expect(b[5]).toEqual({ tipo: 'codigo', linguagem: 'js', texto: 'const x = 1;' });
  });

  it('texto puro tira a marcação', () => {
    expect(textoPuro('**Oi**, veja `x`\n- um')).toBe('Oi, veja x\n• um');
  });
});

describe('paraFala no celular (bloco 130)', () => {
  it('curto inteiro, longo só o começo, sem código e sem marcação', () => {
    expect(paraFala('**Pronto.**')).toBe('Pronto.');
    const f = paraFala('Primeira frase. Segunda frase.\n\n' + '- item longo demais aqui\n'.repeat(40), 60);
    expect(f.startsWith('Primeira frase. Segunda frase.')).toBe(true);
    expect(f.endsWith('O resto está na tela.')).toBe(true);
    expect(paraFala('Veja:\n```\nconst x = 1;\n```')).not.toMatch(/const/);
  });
});

describe('tabela (02/10)', () => {
  const md = 'Comparando:\n\n| Plano | Preço |\n|---|:---:|\n| **Pro** | 20 |\n| Max | 100 |\n\nFim.';
  it('vira bloco de tabela com cabeçalho e linhas; o resto continua', () => {
    const b = parseMarkdown(md);
    expect(b.map(x => x.tipo)).toEqual(['paragrafo', 'tabela', 'paragrafo']);
    const t = b[1] as Extract<typeof b[number], { tipo: 'tabela' }>;
    expect(t.cabecalho.length).toBe(2);
    expect(t.linhas.length).toBe(2);
    expect(t.linhas[0][0][0]).toEqual({ tipo: 'negrito', texto: 'Pro' });
  });
  it('texto puro em linhas com barra; a voz pula a tabela', () => {
    expect(textoPuro(md)).toContain('Pro | 20');
    expect(paraFala(md)).toBe('Comparando: Fim. O resto está na tela.');
  });
  it('barra solta sem a linha de traços não vira tabela', () => {
    expect(parseMarkdown('a | b')[0].tipo).toBe('paragrafo');
  });
});

describe('células e separador (07/10)', () => {
  it('barra escapada e barra dentro de código não dividem a célula', () => {
    expect(celulas('| a \\| b | `x|y` | c |')).toEqual(['a | b', '`x|y`', 'c']);
    expect(celulas('a | b')).toEqual(['a', 'b']);
  });
  it('separador exige barra; "---" sozinho é régua', () => {
    expect(ehSeparadorDeTabela('|---|:---:|')).toBe(true);
    expect(ehSeparadorDeTabela('|-|-|')).toBe(true);
    expect(ehSeparadorDeTabela('---')).toBe(false);
    expect(parseMarkdown('a | b\n---\ntexto').some(b => b.tipo === 'tabela')).toBe(false);
  });
  it('paraFala avisa da tela quando pulou código, mesmo curto', () => {
    expect(paraFala('Veja:\n```\nx\n```')).toBe('Veja. O resto está na tela.');
    expect(paraFala('Tudo certo.')).toBe('Tudo certo.');
  });
});

describe('lista no balão (08/12)', () => {
  it('o texto do item encolhe, não estica: com `flex: 1` a lista saía uma letra por linha', async () => {
    const fs = await import('node:fs');
    const fonte = fs.readFileSync('src/components/Markdown.tsx', 'utf8');
    expect(fonte).toMatch(/textoDoItem: \{ flexShrink: 1 \}/);
    expect(fonte).not.toMatch(/style=\{\{ flex: 1 \}\}>\{trechos/);
  });
});

describe('itálico encostado em parêntese e aspas', () => {
  it('não mostra o asterisco', () => {
    expect(textoPuro('um clássico (*Dom Casmurro*) e "*Quincas Borba*".')).toBe('um clássico (Dom Casmurro) e "Quincas Borba".');
    expect(textoPuro('a conta é 2*3*4 e nome_do_arquivo')).toBe('a conta é 2*3*4 e nome_do_arquivo');
  });
});
