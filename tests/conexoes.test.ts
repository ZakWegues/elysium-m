import { describe, expect, it } from 'vitest';
import { destinoDaConexao, ordenarConexoes, textoDoEstado } from '../src/lib/conexoes';

describe('conexões', () => {
  it('o que parou vem primeiro e o desligado por último', () => {
    const c = (id: string, estado: 'ok' | 'parado' | 'desligado') => ({ id, titulo: id, estado, detalhe: '' });
    expect(ordenarConexoes([c('a', 'desligado'), c('b', 'ok'), c('c', 'parado')]).map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });
  it('23/12: cada linha leva para o que ela fala', () => {
    const ajuste = (rotulo: string) => ({ rotulo, tipo: 'ajuste' as const, valor: 'escola' });
    expect(destinoDaConexao({ id: 'clima', estado: 'desligado', resolver: ajuste('Escolher') })).toEqual({ tipo: 'tela', tela: 'clima' });
    expect(destinoDaConexao({ id: 'spotify', estado: 'ok' })).toEqual({ tipo: 'tela', tela: 'musica' });
    expect(destinoDaConexao({ id: 'spotify', estado: 'desligado', resolver: { rotulo: 'Entrar', tipo: 'rpc', valor: 'spotify.login' } }).tipo).toBe('resolver');
    expect(destinoDaConexao({ id: 'ponte', estado: 'parado', resolver: { rotulo: 'Reconectar', tipo: 'consertar', valor: 'ponte' } }).tipo).toBe('resolver');
    expect(destinoDaConexao({ id: 'classroom', estado: 'ok' })).toEqual({ tipo: 'tela', tela: 'hoje' });
    expect(destinoDaConexao({ id: 'classroom', estado: 'desligado', resolver: ajuste('Entrar') })).toMatchObject({ botao: 'Entrar pelo PC' });
    expect(destinoDaConexao({ id: 'classroom', estado: 'desligado', resolver: ajuste('Configurar') })).toMatchObject({ botao: 'Abrir o passo a passo no PC' });
    for (const id of ['groq', 'gemini', 'openrouter']) expect(destinoDaConexao({ id, estado: 'ok' })).toMatchObject({ tipo: 'folha', site: { url: expect.stringMatching(/^https:/) } });
    for (const id of ['celular', 'ponte']) expect(destinoDaConexao({ id, estado: 'ok' }).tipo).toBe('folha');
  });
  it('diz a hora de hoje ou o dia', () => {
    const agora = new Date(2026, 11, 23, 15).getTime();
    expect(textoDoEstado({ estado: 'parado', desde: new Date(2026, 11, 23, 9, 5).getTime() }, agora)).toBe('Parado desde 09:05');
    expect(textoDoEstado({ estado: 'parado', desde: new Date(2026, 11, 22, 9, 5).getTime() }, agora)).toBe('Parado desde 22/12');
    expect(textoDoEstado({ estado: 'parado' }, agora)).toBe('Parado');
    expect(textoDoEstado({ estado: 'ok', desde: 1 }, agora)).toBe('Funcionando');
  });
});
