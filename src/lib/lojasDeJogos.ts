import { fetchWithTimeout } from './http';
import type { JogoAchado, JogoDaLoja, JogoGratis } from './rpc';

/**
 * 25/12 — os grátis da Epic e os preços da Steam lidos direto do celular, de endereço público, sem
 * conta: é o que faz as ofertas funcionarem com o PC desligado. As contas são as mesmas do PC
 * (`biblioteca/ofertas.ts` e `jogos.ts`).
 */
const URL_GRATIS = 'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=pt-BR&country=BR&allowCountries=BR';
const LOJA_EPIC = 'https://store.epicgames.com/pt-BR/';
const STEAM = 'https://store.steampowered.com/api/';
type Cru = Record<string, unknown>;
const lista = (v: unknown): Cru[] => (Array.isArray(v) ? (v as Cru[]) : []);
const objeto = (v: unknown): Cru => (v && typeof v === 'object' ? (v as Cru) : {});
/** Só imagem dos endereços das próprias lojas. */
const foto = (v: unknown): string | null => (/^https:\/\/([\w-]+\.)*(steamstatic|steampowered|epicgames|unrealengine)\.com\//.test(String(v)) ? String(v) : null);
export const semAcento = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const daEpic = (j: unknown) => objeto(objeto(objeto(objeto(j).data).Catalog).searchStore).elements;
/** A resposta da Epic → os de graça agora e os que já têm data, por ordem de começo. Pura. */
export function lerGratis(j: unknown): JogoGratis[] {
  const achados: JogoGratis[] = [];
  for (const e of lista(daEpic(j))) {
    const promo = objeto(e.promotions), nome = String(e.title ?? '').trim().slice(0, 100);
    const ofertas = [...lista(promo.promotionalOffers), ...lista(promo.upcomingPromotionalOffers)].flatMap((p) => lista(p.promotionalOffers));
    // `discountPercentage` é quanto se paga: 0 é de graça; 50 é só metade do preço.
    const o = ofertas.map((x) => ({ inicio: Date.parse(String(x.startDate)), fim: Date.parse(String(x.endDate)), paga: objeto(x.discountSetting).discountPercentage }))
      .filter((x) => x.paga === 0 && x.fim > x.inicio).sort((a, b) => a.inicio - b.inicio)[0];
    if (!nome || !o) continue;
    const preco = objeto(objeto(e.price).totalPrice), casas = Number(objeto(preco.currencyInfo).decimals ?? 2), de = preco.currencyCode === 'BRL' ? Number(preco.originalPrice) / 10 ** casas : 0;
    const imagens = lista(e.keyImages), imagem = ['OfferImageTall', 'OfferImageWide', 'DieselStoreFrontWide', 'Thumbnail'].map((t) => foto(imagens.find((k) => k.type === t)?.url)).find(Boolean);
    const pagina = [...lista(objeto(e.catalogNs).mappings), ...lista(e.offerMappings)].map((m) => String(m.pageSlug ?? ''));
    const slug = [...pagina, String(e.productSlug ?? '').replace(/\/home$/, '')].find((s) => /^[\w-]+$/.test(s)), pacote = lista(e.categories).some((c) => c.path === 'bundles');
    achados.push({ nome, de: de > 0 ? de : null, inicio: o.inicio, fim: o.fim, imagem: imagem ?? null, url: LOJA_EPIC + (slug ? `${pacote ? 'bundles' : 'p'}/${slug}` : 'free-games'), surpresa: /^mystery game/i.test(nome) });
  }
  return achados.sort((a, b) => a.inicio - b.inicio);
}

/** A vitrine da Steam → as promoções, da maior para a menor, com os mais vendidos em desconto junto. Pura. */
export function lerPromocoes(j: unknown): JogoDaLoja[] {
  // Preço em outra moeda viraria "R$" errado na tela.
  const ler = (k: string): JogoDaLoja[] => lista(objeto(objeto(j)[k]).items).filter((i) => !i.currency || i.currency === 'BRL').map((i) => ({
    nome: String(i.name ?? '').trim().slice(0, 80), desconto: Number(i.discount_percent) || 0, preco: (Number(i.final_price) || 0) / 100,
    // `type` 0 é jogo; pacote tem outro endereço na loja e fica sem número.
    ...(i.type === 0 && Number(i.id) > 0 ? { appid: Number(i.id) } : {}), ...(Number(i.original_price) > 0 ? { de: Number(i.original_price) / 100 } : {}),
    ...(Number(i.discount_expiration) > 0 ? { ate: Number(i.discount_expiration) * 1000 } : {}), ...(foto(i.header_image) ? { imagem: String(i.header_image) } : {}),
  }));
  const vistos = new Set<string>();
  return [...ler('specials'), ...ler('top_sellers')].filter((x) => x.nome && x.desconto >= 30)
    .filter((x) => { const k = semAcento(x.nome); return !vistos.has(k) && !!vistos.add(k); }).sort((a, b) => b.desconto - a.desconto);
}

export type Preco = { preco: number; de: number; desconto: number };
/** Uma resposta do `appdetails` para um jogo: o preço, ou null (de graça, fora de venda, ainda não saiu). Pura. */
export function lerPreco(j: unknown, appid: number): Preco | null {
  const p = objeto(objeto(objeto(objeto(j)[String(appid)]).data).price_overview);
  return typeof p.final === 'number' && p.currency === 'BRL' ? { preco: p.final / 100, de: (Number(p.initial) || p.final) / 100, desconto: Number(p.discount_percent) || 0 } : null;
}

/** A busca pública da loja da Steam. Pura. */
export function lerBusca(j: unknown): JogoAchado[] {
  return lista(objeto(j).items).filter((i) => i.type === 'app' && Number(i.id) > 0 && i.name).map((i) => {
    const p = objeto(i.price), real = p.currency === 'BRL' && typeof p.final === 'number';
    return { appid: Number(i.id), nome: String(i.name).slice(0, 100), imagem: foto(i.tiny_image), preco: real ? Number(p.final) / 100 : null, de: real ? Number(p.initial) / 100 : null };
  }).slice(0, 12);
}

async function pegar(url: string): Promise<unknown> {
  const r = await fetchWithTimeout(url, {}, 10_000);
  if (!r.ok) throw new Error(`loja respondeu ${r.status}`);
  return r.json();
}
/** null = a Epic não respondeu direito: a lista de antes fica. */
export const buscarGratis = () => pegar(URL_GRATIS).then((j) => (Array.isArray(daEpic(j)) ? lerGratis(j) : null)).catch(() => null);
/** Vitrine sem jogo nenhum é resposta ruim, não o fim das promoções. */
export const buscarPromocoes = () => pegar(`${STEAM}featuredcategories?cc=br&l=brazilian`).then((j) => { const l = lerPromocoes(j); return l.length ? l : null; }).catch(() => null);
export const buscarNaSteam = async (termo: string): Promise<JogoAchado[]> => lerBusca(await pegar(`${STEAM}storesearch/?term=${encodeURIComponent(termo.trim().slice(0, 80))}&cc=br&l=brazilian`));
/** Os preços de agora destes jogos. Quem a loja não respondeu fica de fora do mapa. */
export async function buscarPrecos(ids: number[]): Promise<Map<number, Preco | null>> {
  const precos = new Map<number, Preco | null>();
  if (!ids.length) return precos;
  const j = await pegar(`${STEAM}appdetails?appids=${ids.join(',')}&cc=br&l=brazilian&filters=price_overview`).catch(() => null);
  for (const id of ids) if (objeto(objeto(j)[String(id)]).success === true) precos.set(id, lerPreco(j, id));
  return precos;
}
