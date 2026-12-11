import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));
vi.mock('../src/lib/rpc', () => ({ callRpc: vi.fn() }));

import { montarSistema, ordemDosProvedores, pedeLembrar, pedeOPc, pedePesquisa, proximoModo, respondeSozinha } from '../src/lib/elySozinha';

describe('Ely do celular sem o PC (10/12)', () => {
  it('modo: Automático só assume com o PC fora; Só celular sempre; Só PC nunca; sem chaves, nunca', () => {
    expect(respondeSozinha('auto', true, true)).toBe(false);
    expect(respondeSozinha('auto', null, true)).toBe(false);
    expect(respondeSozinha('auto', false, true)).toBe(true);
    expect(respondeSozinha('celular', true, true)).toBe(true);
    expect(respondeSozinha('pc', false, true)).toBe(false);
    expect(respondeSozinha('celular', false, false)).toBe(false);
  });

  it('a pílula gira pelos três modos', () => {
    expect(proximoModo('auto')).toBe('celular');
    expect(proximoModo('celular')).toBe('pc');
    expect(proximoModo('pc')).toBe('auto');
  });

  it('pesquisa vai ao Gemini primeiro; conversa, à Groq; só quem tem chave entra', () => {
    expect(ordemDosProvedores({ groq: 'a', gemini: 'b', openrouter: 'c' }, true)).toEqual(['gemini', 'groq', 'openrouter']);
    expect(ordemDosProvedores({ groq: 'a', gemini: 'b' }, false)).toEqual(['groq', 'gemini']);
    expect(ordemDosProvedores({ openrouter: 'c' }, false)).toEqual(['openrouter']);
  });

  it('reconhece pesquisa, ação no PC e "lembra que"', () => {
    expect(pedePesquisa('qual o resultado do jogo de ontem?')).toBe(true);
    expect(pedePesquisa('resume isso https://exemplo.com/a')).toBe(true);
    expect(pedePesquisa('me conta uma piada')).toBe(false);
    expect(pedeOPc('abre o chrome')).toBe(true);
    expect(pedeOPc('toca uma música no pc')).toBe(true);
    expect(pedeOPc('abre uma exceção pra mim nessa regra')).toBe(false);
    expect(pedeLembrar('lembra que a prova é sexta')).toBe('a prova é sexta');
    expect(pedeLembrar('você lembra de mim?')).toBeNull();
  });

  it('o sistema leva as lembranças (no máximo 20)', () => {
    const s = montarSistema(Array.from({ length: 25 }, (_, i) => `fato ${i}`));
    expect(s).toContain('fato 24');
    expect(s).not.toContain('fato 4\n');
  });
});

describe('modelo do Gemini Live (10/12)', () => {
  it('só os que falam bidiGenerateContent; o mais novo, de preferência o de áudio nativo', async () => {
    const { escolherModeloLive } = await import('../src/lib/liveGemini');
    const ms = [
      { name: 'models/gemini-3.5-flash', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-2.5-flash-live', supportedGenerationMethods: ['bidiGenerateContent'] },
      { name: 'models/gemini-3.1-flash-live', supportedGenerationMethods: ['bidiGenerateContent'] },
      { name: 'models/gemini-3.1-flash-native-audio-preview', supportedGenerationMethods: ['bidiGenerateContent'] },
    ];
    expect(escolherModeloLive(ms)).toBe('gemini-3.1-flash-native-audio-preview');
    expect(escolherModeloLive(ms.slice(0, 1))).toBeNull();
  });
});
