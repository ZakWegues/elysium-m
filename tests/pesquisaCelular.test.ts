import { afterEach, describe, expect, it, vi } from 'vitest';
import { achadosDaExa, consultaDeBusca, intercalar, noticiasDoRss, pesquisarNoCelular, textoDaPagina } from '../src/lib/pesquisaCelular';

const RSS = '<rss><item><title>Preço cai &amp; surpreende</title><link>http://www.bing.com/news/apiclick.aspx?ref=x&amp;url=https%3a%2f%2fjornal.com%2fa&amp;c=1</link><description>Texto</description><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate></item></rss>';
const resposta = (corpo: string, ok = true) => ({ ok, text: async () => corpo }) as unknown as Response;
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('pesquisa do celular', () => {
  it('limpa a pergunta, lê o RSS e a Exa', () => {
    expect(consultaDeBusca('Ely, pesquisa pra mim o preço da RTX 5070')).toBe('o preço da RTX 5070');
    expect(noticiasDoRss(RSS)[0]).toMatchObject({ titulo: 'Preço cai & surpreende', url: 'https://jornal.com/a' });
    expect(achadosDaExa('Title: A\nURL: https://a.com\nHighlights:\noi  tudo')).toEqual([{ titulo: 'A', url: 'https://a.com', trecho: 'oi tudo' }]);
  });
  it('da página fica só o que fala do assunto; login não conta', () => {
    const html = '<script>x()</script><p>A placa RTX 5070 custa R$ 4.200 nas lojas brasileiras hoje.</p><p>Assine a nossa newsletter e receba novidades toda semana.</p>';
    expect(textoDaPagina(html, 'preço RTX 5070')).toBe('A placa RTX 5070 custa R$ 4.200 nas lojas brasileiras hoje.');
    expect(textoDaPagina('<p>Entre na sua conta para continuar navegando no site.</p>', 'preço RTX 5070')).toBe('');
  });
  it('um site por vez', () => {
    const a = (url: string) => ({ titulo: url, url, trecho: '' });
    expect(intercalar([[a('https://www.x.com/1'), a('https://x.com/2'), a('https://y.com')], [a('https://z.com')]]).map((x) => x.url)).toEqual(['https://www.x.com/1', 'https://z.com', 'https://y.com']);
  });
  it('Firecrawl recusou: a Exa responde; as fontes vão junto', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => u.includes('firecrawl') ? resposta('', false)
      : u.includes('exa.ai') ? resposta(`data: ${JSON.stringify({ result: { content: [{ text: 'Title: Loja\nURL: https://loja.com/p\nHighlights:\nRTX 5070 por R$ 4.200' }] } })}`)
        : u.includes('bing.com') ? resposta(RSS) : resposta('<p>A RTX 5070 está em promoção por R$ 4.200 à vista.</p>')));
    const r = await pesquisarNoCelular('preço da RTX 5070');
    expect(r?.fontes.map((f) => f.url)).toEqual(['https://loja.com/p', 'https://jornal.com/a']);
    expect(r?.texto).toContain('promoção por R$ 4.200');
  });
  it('sem internet: null, sem lançar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Network request failed'); }));
    expect(await pesquisarNoCelular('quem ganhou o jogo ontem')).toBeNull();
  });
});
