import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));

import { iconeDoItem, lerNotas, pcAtualizou, semMarcacao } from '../src/lib/novidades';

const NOTAS = `## Novidades
- Ely sem o PC: com o PC desligado, a Ely do celular responde daqui.
- **Voz ao vivo** com o Gemini Live: responde na hora.
  - dá para falar por cima
- As chaves vêm do PC uma vez só.

## Mudanças
- Tema \`Básico\`: claro e escuro.

## Para testar
- No PC: Ajustes → Gemini.

versionCode 51
`;

describe('notas da versão em tópicos (13/12)', () => {
  it('seções sem "##", sem "Para testar" e sem versionCode', () => {
    const s = lerNotas(NOTAS);
    expect(s.map((x) => x.titulo)).toEqual(['O que chegou', 'O que mudou']);
    expect(s[0].itens).toHaveLength(3);
    expect(s[0].itens[0]).toMatchObject({ titulo: 'Ely sem o PC', texto: 'com o PC desligado, a Ely do celular responde daqui.' });
    expect(s[0].itens[1]).toMatchObject({ titulo: 'Voz ao vivo com o Gemini Live', icone: 'mic' });
    expect(s[0].itens[1].texto).toContain('dá para falar por cima');
    expect(s[0].itens[2].titulo).toBeNull();
    expect(s[1].itens[0]).toMatchObject({ titulo: 'Tema Básico', icone: 'droplet' });
    expect(JSON.stringify(s)).not.toMatch(/#|\*\*|`|versionCode|Ajustes → Gemini/);
  });
  it('notas sem seção viram "O que chegou"', () => {
    expect(lerNotas('Consertei o alarme.\nE a ilha.')[0]).toMatchObject({ titulo: 'O que chegou', itens: [{ texto: 'Consertei o alarme. E a ilha.' }] });
    expect(lerNotas('')).toEqual([]);
  });
  it('marcação e ícones', () => {
    expect(semMarcacao('## **Oi** [link](http://x) `a`')).toBe('Oi link a');
    expect(iconeDoItem('lembrete sem o PC')).toBe('clock');
    expect(iconeDoItem('qualquer coisa')).toBe('star');
  });
  it('a novidade do PC só aparece quando ele está naquela versão e uma vez', () => {
    expect(pcAtualizou({ versao: '2.77.0', notas: 'x' }, '2.77.0')).toBe(true);
    expect(pcAtualizou({ versao: '2.77.0', notas: 'x' }, '2.76.1')).toBe(false);
    expect(pcAtualizou({ versao: '2.77.0', notas: 'x', vista: true }, '2.77.0')).toBe(false);
    expect(pcAtualizou(null, '2.77.0')).toBe(false);
  });
});
