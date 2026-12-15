import type { ItemPlano, ModeloPlano, Plano } from './rpc';

/**
 * 14/12 — os modelos de plano no celular (o mesmo de `elysium/src/services/planos.ts`): fichas
 * (filmes do Tim Burton), seções (Xbox: Baixar / Comprar / Fazer, com preço e total), checklist e
 * etapas (com data). Tudo puro, para a tela e para o plano feito sem o PC.
 */

export const MODELOS: ModeloPlano[] = ['fichas', 'secoes', 'checklist', 'etapas'];
export const ROTULO_MODELO: Record<ModeloPlano, string> = { fichas: 'Fichas', secoes: 'Seções', checklist: 'Checklist', etapas: 'Etapas' };
export const ICONE_MODELO: Record<ModeloPlano, string> = { fichas: 'film', secoes: 'layers', checklist: 'check-square', etapas: 'trending-up' };

export function modeloDe(p: Pick<Plano, 'modelo'>): ModeloPlano { return p.modelo ?? 'fichas'; }

/** Total, o que falta e quantos itens de comprar estão sem preço. */
export function totalDoPlano(p: Pick<Plano, 'itens' | 'tipo'>): { total: number; falta: number; semPreco: number; comPreco: number } {
  let total = 0, falta = 0, semPreco = 0, comPreco = 0;
  for (const i of p.itens) {
    if (typeof i.preco === 'number') { total += i.preco; comPreco++; if (!i.feito) falta += i.preco; }
    else if (/compr/i.test(i.secao ?? '') || (p.tipo === 'compras' && !i.secao && (pistaDeSecao(i) ?? 'Comprar') === 'Comprar')) semPreco++;
  }
  return { total: Math.round(total * 100) / 100, falta: Math.round(falta * 100) / 100, semPreco, comPreco };
}

/** As seções na ordem em que aparecem; sem seção vai para "Outros", no fim. */
export function secoesDoPlano(p: Pick<Plano, 'itens'>): { nome: string; itens: ItemPlano[] }[] {
  const mapa = new Map<string, ItemPlano[]>();
  for (const i of p.itens) {
    const nome = i.secao?.trim() || 'Outros';
    if (!mapa.has(nome)) mapa.set(nome, []);
    mapa.get(nome)!.push(i);
  }
  const lista = [...mapa.entries()].map(([nome, itens]) => ({ nome, itens }));
  return [...lista.filter((s) => s.nome !== 'Outros'), ...lista.filter((s) => s.nome === 'Outros')];
}

export function reais(n: number): string {
  return `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** "R$ 130 · falta R$ 100 · 1 sem preço" — a linha do total (vazia se não tem preço nenhum). */
export function linhaDoTotal(p: Pick<Plano, 'itens' | 'tipo'>): string {
  const t = totalDoPlano(p);
  if (!t.comPreco && !t.semPreco) return '';
  return [
    t.comPreco ? reais(t.total) : '',
    t.comPreco && t.falta !== t.total ? (t.falta ? `falta ${reais(t.falta)}` : 'tudo comprado') : '',
    t.semPreco ? `${t.semPreco} sem preço` : '',
  ].filter(Boolean).join(' · ');
}

/** "R$ 30" ou "~R$ 32 (R$ 25–40)" quando veio da pesquisa. */
export function precoDoItem(i: ItemPlano): string {
  if (typeof i.preco !== 'number') return i.precoEstimado ?? '';
  return i.precoEstimado && !i.precoEstimado.startsWith('~') ? `~${reais(i.preco)}` : reais(i.preco);
}

/** Data curta da etapa e se está atrasada. */
export function dataDaEtapa(i: ItemPlano, agora = Date.now()): { texto: string; atrasada: boolean } | null {
  if (!i.prazo) return null;
  const d = new Date(i.prazo);
  const hoje = new Date(agora); hoje.setHours(0, 0, 0, 0);
  const dias = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - hoje.getTime()) / 86_400_000);
  const texto = dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : dias === -1 ? 'ontem' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  return { texto, atrasada: dias < 0 && !i.feito };
}

/** "R$ 30", "30 reais", "uns 150" → número (o do R$ ganha do "64 GB"). */
export function precoDe(t: unknown): number | null {
  if (typeof t === 'number') return Number.isFinite(t) && t >= 0 && t < 1e7 ? Math.round(t * 100) / 100 : null;
  const s = String(t ?? '').replace(/\s+/g, ' ').trim();
  const NUM = '(\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:,(\\d{1,2}))?';
  const m = new RegExp(`r\\$\\s*${NUM}`, 'i').exec(s)
    ?? new RegExp(`${NUM}\\s*(?:reais|real|conto|pila)`, 'i').exec(s)
    ?? new RegExp(`^(?:uns |umas |por |tipo |~)?${NUM}$`, 'i').exec(s);
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, '')) + (m[2] ? Number(m[2].padEnd(2, '0')) / 100 : 0);
  return Number.isFinite(n) && n < 1e7 ? n : null;
}

/**
 * 15/12: a seção que o nome indica (igual ao PC, `planos.ts`), ou null se não diz nada ("Series 360").
 * Serviço com preço (a limpeza de R$100) é de fazer, não de comprar.
 */
/** 16/12: o nome sem o preço dito ("pendrive R$ 30" → "pendrive"). Pura. */
export function tirarPreco(t: string): string {
  const n = t.replace(/[\s,–—-]*(por |uns |umas |de )?R\$\s*\d+(?:[.,]\d{1,2})?(\s*reais)?/i, '').replace(/\s+(por |uns |umas )?\d+(?:[.,]\d{1,2})?\s*reais\b/i, '').trim();
  return n || t.trim();
}

export function pistaDeSecao(i: Pick<ItemPlano, 'titulo' | 'preco'>): string | null {
  const t = i.titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/\b(baix\w*|download|instal\w*|tema|app|aplicativo|jogo|rom|iso|god'?s?|loja|emulador|mod|patch|atualiza\w*|orbita|xcloud)\b/.test(t)) return 'Baixar';
  if (/\b(limp\w*|consert\w*|arrum\w*|lav\w*|levar|marcar|agend\w*|ligar|organiz\w*|servico|manutencao|formatar|trocar a|pagar)\b/.test(t)) return 'Fazer';
  if (typeof i.preco === 'number' || /\b(compr\w*|pendrive|cabo|hdmi|controle|fone|carregador|cartao|ssd|hd|memoria|mouse|teclado|monitor|r\$|preco)\b/.test(t)) return 'Comprar';
  return null;
}

/** Seções para quem não tem: pela pista do nome; sem pista, a do item de cima (ele fala em blocos). */
export function secoesSugeridas(itens: Pick<ItemPlano, 'titulo' | 'preco' | 'secao'>[], tipo?: string): string[] {
  const pistas = itens.map((i) => i.secao ?? pistaDeSecao(i));
  return pistas.map((s, k) => s ?? pistas.slice(0, k).reverse().find(Boolean) ?? pistas.slice(k + 1).find(Boolean) ?? (tipo === 'compras' ? 'Comprar' : 'Fazer'));
}

/** O plano no modelo novo; virando seções, cada item sem seção ganha a sua. */
export function comModelo(p: Plano, m: ModeloPlano): Plano {
  if (m !== 'secoes') return { ...p, modelo: m };
  const sug = secoesSugeridas(p.itens, p.tipo);
  return { ...p, modelo: m, itens: p.itens.map((i, k) => ({ ...i, secao: i.secao ?? sug[k] })) };
}
