import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));
vi.mock('../src/lib/rpc', () => ({ callRpc: vi.fn() }));

import { linhaDeHoje, montarSistema, ordemDosProvedores, pedeLembrar, pedeOPc, pedePesquisa, proximoModo, respondeSozinha } from '../src/lib/elySozinha';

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
    expect(escolherModeloLive([...ms, { name: 'models/gemini-live-1', supportedGenerationMethods: ['bidiGenerateContent'] }])).toBe('gemini-live-1');
  });
});

describe('corrida e resposta aos poucos (13/12)', () => {
  it('lerSSE devolve os data: completos e guarda o pedaço aberto', async () => {
    const { lerSSE } = await import('../src/lib/elySozinha');
    expect(lerSSE('data: {"a":1}\n\ndata: {"b"')).toEqual({ dados: ['{"a":1}'], resto: 'data: {"b"' });
    expect(lerSSE('data: [DONE]\n').dados).toEqual(['[DONE]']);
  });

  it('juntarFalas junta lados repetidos e começa por ele', async () => {
    const { juntarFalas } = await import('../src/lib/elySozinha');
    expect(juntarFalas([{ de: 'ely', texto: 'oi' }, { de: 'me', texto: 'a' }, { de: 'me', texto: 'b' }, { de: 'ely', texto: ' ' }]))
      .toEqual([{ de: 'me', texto: 'a\nb' }]);
  });

  const espera = (ms: number, sinal: AbortSignal) => new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    sinal.addEventListener('abort', () => { clearTimeout(t); rej(new Error('abortado')); });
  });

  it('o 1º que escreve ganha; o lento larga atrasado e é cancelado', async () => {
    const { correr } = await import('../src/lib/elySozinha');
    let cancelouLento = false;
    const visto: string[] = [];
    const r = await correr([
      { nome: 'lento', rodar: async (s) => { s.addEventListener('abort', () => { cancelouLento = true; }); await espera(500, s); return { texto: 'lento' }; } },
      { nome: 'rapido', rodar: async (s, aoTexto) => { await espera(5, s); aoTexto('Oi'); aoTexto('Oi, Zak'); return { texto: 'Oi, Zak' }; } },
    ], (t) => visto.push(t), { atraso: 20, prazo: 1000 });
    expect(r).toMatchObject({ nome: 'rapido', texto: 'Oi, Zak' });
    expect(visto).toEqual(['Oi', 'Oi, Zak']);
    expect(cancelouLento).toBe(true);
  });

  it('falhou ou veio vazio: o próximo sai na hora; todos falharam: lança', async () => {
    const { correr } = await import('../src/lib/elySozinha');
    const r = await correr([
      { nome: 'a', rodar: async () => { throw new Error('HTTP 429'); } },
      { nome: 'b', rodar: async () => ({ texto: '' }) },
      { nome: 'c', rodar: async (_s, t) => { t('ok'); return { texto: 'ok' }; } },
    ], () => {}, { atraso: 10_000, prazo: 1000 });
    expect(r.nome).toBe('c');
    await expect(correr([{ nome: 'a', rodar: async () => { throw new Error('HTTP 429'); } }], () => {}, { atraso: 10, prazo: 500 })).rejects.toThrow('HTTP 429');
  });

  it('o vencedor caiu no meio: vale o que ele já escreveu', async () => {
    const { correr } = await import('../src/lib/elySozinha');
    const r = await correr([{ nome: 'a', rodar: async (_s, t) => { t('metade da'); throw new Error('rede'); } }], () => {}, { prazo: 500 });
    expect(r.texto).toBe('metade da …');
  });

  it('ninguém escreveu até o prazo: lança em vez de ficar pendurado', async () => {
    const { correr } = await import('../src/lib/elySozinha');
    await expect(correr([{ nome: 'a', rodar: (s) => espera(5000, s).then(() => ({ texto: 'x' })) }], () => {}, { atraso: 10, prazo: 50 }))
      .rejects.toThrow('a tempo');
  });

  it('Groq em fluxo: o texto cresce pelos deltas', async () => {
    const { responderSozinha, _usarFetch } = await import('../src/lib/elySozinha');
    const SecureStore = await import('expo-secure-store');
    vi.spyOn(SecureStore, 'getItemAsync').mockResolvedValue(JSON.stringify({ groq: 'x' }));
    const corpo = ['data: {"choices":[{"delta":{"content":"Bom "}}]}\n\n', 'data: {"choices":[{"delta":{"content":"dia!"}}]}\n\ndata: [DONE]\n\n'];
    let pedido: any;
    _usarFetch((async (_url: string, init: any) => {
      pedido = JSON.parse(init.body);
      return new Response(new ReadableStream({ start(c) { corpo.forEach((p) => c.enqueue(new TextEncoder().encode(p))); c.close(); } }), { status: 200 });
    }) as never);
    const visto: string[] = [];
    const r = await responderSozinha('me conta algo', [], (t) => visto.push(t));
    expect(r).toMatchObject({ texto: 'Bom dia!', provedor: 'groq' });
    expect(visto).toEqual(['Bom ', 'Bom dia!']);
    expect(pedido).toMatchObject({ stream: true, reasoning_effort: 'low' });
    _usarFetch(null);
  });
});

describe('20/12: o recente pesquisa, com acento e na continuação', () => {
  it('"última", "amanhã" e modelos de IA pesquisam; piada não', () => {
    expect(pedePesquisa('qual foi a última coisa lançada no espaço?')).toBe(true);
    expect(pedePesquisa('vai chover amanhã?')).toBe(true);
    expect(pedePesquisa('compara o opus e o gpt mais novos')).toBe(true);
    expect(pedePesquisa('me conta uma piada')).toBe(false);
    expect(pedePesquisa('não, tô falando do Astra 6.3', 'qual o modelo mais recente da openai?')).toBe(true);
  });
  it('o sistema diz a data de hoje e que a memória é velha', () => {
    const l = linhaDeHoje(new Date(2026, 11, 20, 15));
    expect(l).toContain('20 de dezembro de 2026');
    expect(l).toContain('Nunca diga que algo não existe');
    expect(montarSistema([])).toContain('Hoje é');
  });
});

describe('21/12: o Gemini mais novo', () => {
  it('nome sem número passa à frente, o Lite primeiro; áudio e imagem não entram', async () => {
    const { melhorGemini } = await import('../src/lib/elySozinha');
    expect(melhorGemini(['gemini-3.6-flash', 'gemini-helium', 'gemini-helium-lite', 'gemini-transcribe', 'gemini-pro'])).toBe('gemini-helium-lite');
    expect(melhorGemini(['gemini-3.1-flash', 'gemini-3.6-flash', 'gemini-3.6-flash-lite', 'gemini-3.6-flash-image'])).toBe('gemini-3.6-flash-lite');
    expect(melhorGemini(['gemma-4'])).toBeUndefined();
  });
});

describe('ao vivo mexendo no PC (22/12)', async () => {
  const { criarFerramentasDoAoVivo } = await import('../src/lib/liveGemini');
  const montar = (r: { resultado: string; pergunta?: boolean; abrir?: unknown }, sim: string | null = 'Feito.') => {
    const mandadas: any[] = [], pedidos: any[] = [], respostas: string[] = [], abertos: unknown[] = [];
    const f = criarFerramentasDoAoVivo({
      ferramenta: async (nome, args, ouvido) => { pedidos.push({ nome, args, ouvido }); return r; },
      resposta: async (o) => { respostas.push(o); return sim; },
      mandar: (j) => mandadas.push(JSON.parse(j)), abrir: (a) => abertos.push(a), fazendo: () => {},
    });
    return { f, mandadas, pedidos, respostas, abertos };
  };
  it('roda no PC com o que ele falou e devolve o resultado', async () => {
    const t = montar({ resultado: 'Pronto.', abrir: { rotulo: 'x' } });
    await t.f.falou('digita bom dia');
    await t.f.pediu([{ id: '1', name: 'digitar_no_pc', args: { texto: 'bom dia' } }]);
    expect(t.pedidos).toEqual([{ nome: 'digitar_no_pc', args: { texto: 'bom dia' }, ouvido: 'digita bom dia' }]);
    expect(t.mandadas[0].toolResponse.functionResponses).toEqual([{ id: '1', name: 'digitar_no_pc', response: { result: 'Pronto.' } }]);
    expect(t.abertos).toHaveLength(1);
    expect(t.respostas).toEqual([]);
  });
  it('com o Lume, toda fala dele vai ao PC: a licença não vem de uma pergunta da ferramenta', async () => {
    const respostas: string[] = [], mandadas: string[] = [];
    const f = criarFerramentasDoAoVivo({ ferramenta: async () => ({ resultado: 'Comecei.' }), resposta: async (o) => { respostas.push(o); return o === 'sim' ? 'Ele deixou.' : null; }, mandar: (j) => mandadas.push(j), abrir: () => {}, fazendo: () => {}, sempre: true });
    await f.falou('que horas são'); expect(mandadas).toEqual([]);
    await f.falou('sim'); expect(respostas).toEqual(['que horas são', 'sim']); expect(mandadas[0]).toContain('Ele deixou');
  });
  it('pergunta: quem confirma é a fala dele, e só uma vez', async () => {
    const t = montar({ resultado: 'Confirma?', pergunta: true });
    await t.f.pediu([{ name: 'fechar_programa' }]);
    await t.f.falou('sim');
    expect(t.respostas).toEqual(['sim']);
    expect(t.mandadas[1].clientContent.turns[0].parts[0].text).toContain('Feito.');
    await t.f.falou('sim');
    expect(t.respostas).toHaveLength(1);
  });
  it('o modelo repetiu o pedido junto com o "sim": leva o resultado, sem rodar de novo', async () => {
    const t = montar({ resultado: 'Confirma?', pergunta: true });
    await t.f.pediu([{ name: 'fechar_programa' }]);
    const fala = t.f.falou('sim');
    await t.f.pediu([{ id: '2', name: 'fechar_programa' }]);
    await fala;
    expect(t.pedidos).toHaveLength(1);
    expect(t.mandadas).toHaveLength(2);
    expect(t.mandadas[1].toolResponse.functionResponses[0].response.result).toBe('Feito.');
  });
  it('o PC caiu no meio: diz que não conseguiu', async () => {
    const mandadas: any[] = [];
    const f = criarFerramentasDoAoVivo({ ferramenta: async () => { throw new Error('sem conexão'); }, resposta: async () => null, mandar: (j) => mandadas.push(JSON.parse(j)), abrir: () => {}, fazendo: () => {} });
    await f.pediu([{ name: 'volume' }]);
    expect(mandadas[0].toolResponse.functionResponses[0].response.result).toContain('Não consegui');
  });
});
