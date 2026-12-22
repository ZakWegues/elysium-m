/**
 * A pesquisa do celular sem o PC (21/12). A busca do Google pelo Gemini saiu do plano grátis, e a
 * pergunta de hoje acabava respondida de memória. Aqui o celular acha as páginas (Firecrawl; se
 * demorar ou recusar, Exa também — os dois aceitam uso sem chave — e o Bing Notícias), abre as
 * melhores e o modelo só escreve com o que foi lido. Versão curta do `elysium/src/services/pesquisa.ts`.
 * Para fora vai só a pergunta.
 */

export type Achado = { titulo: string; url: string; trecho: string; data?: string };

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const limpar = (t: string) => t
  .replace(/<!\[CDATA\[|\]\]>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m)
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const semAcento = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const site = (url: string) => /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(url)?.[1] ?? '';

/** Sem o "Ely, pesquisa pra mim". Pura. */
export function consultaDeBusca(pergunta: string): string {
  const complemento = /\(Complemento: ([^)]+)\)/.exec(pergunta)?.[1];
  const linha = pergunta.split('\n')[0];
  const base = linha
    .replace(/^\s*(oi|ei|e a[ií])?[,\s]*(ely|eli)[,:!\s]+/i, '')
    .replace(/^\s*(por favor,?\s*)?(voc[eê]\s+)?(pode|consegue)?\s*(pesquis\w*|procur\w*|busc\w*|v[eê]|olha)\s+(a[ií]\s+)?((pra|para)\s+mim\s+)?((na|no)\s+(internet|web|google)\s+)?(sobre\s+|se\s+)?/i, '')
    .trim();
  return `${base || linha}${complemento ? ` ${complemento}` : ''}`.replace(/\s+/g, ' ').slice(0, 220);
}

/** Itens do RSS do Bing Notícias, com o endereço do jornal. Pura. */
export function noticiasDoRss(xml: string, maximo = 4): Achado[] {
  const itens: Achado[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const campo = (n: string) => limpar(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`).exec(m[1])?.[1] ?? '');
    const link = campo('link'), alvo = /[?&]url=([^&]+)/.exec(link)?.[1];
    let url = link;
    try { if (alvo) url = decodeURIComponent(alvo); } catch { continue; }
    if (!/^https?:/.test(url) || !campo('title')) continue;
    const quando = new Date(campo('pubDate'));
    itens.push({ titulo: campo('title'), url, trecho: campo('description'), ...(Number.isNaN(quando.getTime()) ? {} : { data: quando.toLocaleDateString('pt-BR') }) });
    if (itens.length >= maximo) break;
  }
  return itens;
}

/** O texto da busca da Exa ("Title: … URL: … Highlights: …"). Pura. */
export function achadosDaExa(texto: string): Achado[] {
  return texto.split(/(?=^Title: )/m).flatMap((b) => {
    const titulo = /^Title: (.+)$/m.exec(b)?.[1]?.trim(), url = /^URL: (\S+)$/m.exec(b)?.[1];
    return titulo && url ? [{ titulo, url, trecho: (b.split(/^(?:Highlights|Text):\s*$/m)[1] ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200) }] : [];
  });
}

const termosDe = (p: string) => [...new Set(semAcento(p).split(/[^a-z0-9]+/).filter((t) => t.length > 2 && !/^(que|qual|quais|quem|como|onde|quando|para|pra|com|dos|das|uma|foi|sao|esta|isso|mais|sobre)$/.test(t)))];

/** O que a página diz sobre a pergunta; "" quando ela não fala do assunto (login, cookies). Pura. */
export function textoDaPagina(html: string, pergunta: string, maximo = 2200): string {
  const pars = html.replace(/<(script|style|noscript|svg|nav|footer|header|form)\b[\s\S]*?<\/\1>/gi, ' ')
    .split(/<\/(?:p|h[1-6]|li|tr|div|section)>|<br\s*\/?>/i).map(limpar).filter((t) => t.length > 40);
  const termos = termosDe(pergunta);
  const nota = (t: string) => { const s = semAcento(t); return termos.filter((x) => s.includes(x)).length; };
  const tudo = semAcento(pars.join(' '));
  if (!pars.length || termos.filter((t) => tudo.includes(t)).length < Math.max(1, Math.ceil(termos.length / 3))) return '';
  let total = 0;
  const ficam = new Set<number>();
  pars.map((t, i) => ({ t, i, n: nota(t) + (/\d/.test(t) ? 0.3 : 0) })).filter((p) => p.n >= 1).sort((a, b) => b.n - a.n || a.i - b.i)
    .forEach((p) => { if (total + p.t.length <= maximo) { ficam.add(p.i); total += p.t.length; } });
  return pars.filter((_, i) => ficam.has(i)).join('\n');
}

/** Um site por vez, alternando as listas. Pura. */
export function intercalar(listas: Achado[][], maximo = 6): Achado[] {
  const saida: Achado[] = [], vistos = new Set<string>();
  for (let i = 0; saida.length < maximo && listas.some((l) => i < l.length); i++) {
    for (const l of listas) {
      const s = l[i] ? site(l[i].url) : '';
      if (!s || vistos.has(s) || saida.length >= maximo) continue;
      vistos.add(s);
      saida.push(l[i]);
    }
  }
  return saida;
}

/** Texto de um endereço, com prazo; falhou ou demorou, "". */
async function baixar(url: string, prazoMs: number, corpo?: unknown): Promise<string> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), prazoMs);
  try {
    const r = await fetch(url, corpo
      ? { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify(corpo), signal: ctl.signal }
      : { signal: ctl.signal });
    return r.ok ? await r.text() : '';
  } catch { return ''; } finally { clearTimeout(t); }
}

async function firecrawl(query: string): Promise<Achado[]> {
  const t = await baixar('https://api.firecrawl.dev/v2/search', 7000, { query, limit: 5, location: 'Brazil' });
  try { return ((JSON.parse(t)?.data?.web ?? []) as { url?: string; title?: string; description?: string }[]).filter((x) => x.url).map((x) => ({ titulo: x.title ?? '', url: x.url!, trecho: x.description ?? '' })); } catch { return []; }
}
async function exa(query: string): Promise<Achado[]> {
  const t = await baixar('https://mcp.exa.ai/mcp', 7000, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'web_search_exa', arguments: { query, numResults: 5 } } });
  try {
    const j = JSON.parse(t.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('') || t);
    return j.result?.isError ? [] : achadosDaExa((j.result?.content ?? []).map((c: { text?: string }) => c.text ?? '').join('\n'));
  } catch { return []; }
}

/** O 1º buscador sai já; o 2º, em 1,5 s ou quando o 1º voltar vazio. Vale quem trouxer algo primeiro. */
async function acharNaWeb(q: string): Promise<Achado[]> {
  const um = firecrawl(q);
  const cedo = await Promise.race([um, new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
  if (cedo?.length) return cedo;
  const dois = exa(q);
  return new Promise((ok) => {
    let faltam = 2;
    for (const p of [um, dois]) void p.then((r) => { if (r.length) ok(r); else if (--faltam === 0) ok([]); });
  });
}

/**
 * O material para o modelo escrever a resposta, com as fontes. `null` = nada encontrado. Um link no
 * pedido é aberto direto.
 */
export async function pesquisarNoCelular(pergunta: string): Promise<{ texto: string; fontes: { titulo: string; url: string }[] } | null> {
  const link = /https?:\/\/[^\s<>"')]+/.exec(pergunta)?.[0];
  const q = consultaDeBusca(link ? pergunta.replace(link, ' ').trim() || link : pergunta);
  if (link) {
    const html = await baixar(link, 8000);
    const texto = limpar(html.replace(/<(script|style|noscript|svg|nav|footer)\b[\s\S]*?<\/\1>/gi, ' ')).slice(0, 7000);
    return texto.length > 80 ? { texto: `[1] ${site(link)}\n${texto}`, fontes: [{ titulo: site(link), url: link }] } : null;
  }
  const [web, rss] = await Promise.all([acharNaWeb(q), baixar(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setlang=pt-br&cc=br&mkt=pt-BR`, 4000)]);
  const achados = intercalar([web, noticiasDoRss(rss)]);
  if (!achados.length) return null;
  const paginas = await Promise.all(achados.map((a, i) => (i < 3 ? baixar(a.url, 3500) : '')));
  const blocos = achados.map((a, i) => `[${i + 1}] ${a.titulo} (${site(a.url)}${a.data ? `, ${a.data}` : ''})\n${a.trecho.slice(0, 700)}\n${textoDaPagina(paginas[i].slice(0, 600_000), q)}`.trim());
  return { texto: blocos.join('\n\n').slice(0, 9000), fontes: achados.slice(0, 4).map((a) => ({ titulo: a.titulo || site(a.url), url: a.url })) };
}
