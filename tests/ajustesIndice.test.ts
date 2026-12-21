import { describe, expect, it } from 'vitest';
import { buscarAjustes, ITENS, secaoDe, SECOES } from '../src/lib/ajustesIndice';

describe('20/12: Ajustes em grupos com busca', () => {
  it('acha pelo nome e por sinônimo, sem acento', () => {
    expect(buscarAjustes('barulho')[0]).toEqual({ secao: 'avisos', nome: 'Avisar neste celular' });
    expect(buscarAjustes('tema').map((r) => r.secao)).toContain('aparencia');
    expect(buscarAjustes('memória')[0].nome).toBe('O que a Ely sabe');
    expect(buscarAjustes('desparear')[0].secao).toBe('perigo');
    expect(buscarAjustes('x')).toEqual([]);
  });
  it('os ids antigos caem no grupo novo', () => {
    expect(secaoDe('modos')).toBe('ely');
    expect(secaoDe('memoria')).toBe('voce');
    expect(secaoDe('pareamento')).toBe('conexao');
    expect(secaoDe('aparencia')).toBe('aparencia');
    expect(secaoDe('lixo')).toBeNull();
  });
  it('todo item mora num grupo que existe', () => {
    const ids = new Set(SECOES.map((s) => s.id));
    expect(ITENS.every((i) => ids.has(i.secao))).toBe(true);
  });
});
