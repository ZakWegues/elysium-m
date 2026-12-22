import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/rpc', () => ({ callRpc: vi.fn() }));
const { lerTrabalhos } = await import('../src/lib/trabalhosPc');

const t = (o: object) => ({ id: 'a', tipo: 'hermes', pedido: 'cria uma planilha', estado: 'fazendo', etapa: 'Escrevendo', pergunta: '', resultado: '', arquivos: [], fimEm: 0, ...o });

describe('trabalhos do PC no chat', () => {
  it('só os do Hermes, válidos, do mais antigo ao mais novo', () => {
    const l = lerTrabalhos([t({ id: 'novo' }), t({ id: 'ely', tipo: 'ely' }), t({ id: 'x', estado: '?' }), null, t({ id: 'velho' })]);
    expect(l.map((x) => x.id)).toEqual(['velho', 'novo']);
    expect(lerTrabalhos({})).toEqual([]);
  });
  it('terminado some depois de meia hora ou quando fechado', () => {
    const agora = 10_000_000;
    const lista = [t({ id: 'recente', estado: 'pronta', fimEm: agora - 60_000 }), t({ id: 'antigo', estado: 'pronta', fimEm: agora - 31 * 60_000 })];
    expect(lerTrabalhos(lista, new Set(), agora).map((x) => x.id)).toEqual(['recente']);
    expect(lerTrabalhos(lista, new Set(['recente']), agora)).toEqual([]);
  });
});
