import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Pairing } from './pairing';
import { callRpc, type ItemPlano, type ModeloPlano, type Plano } from './rpc';
import { linhaDoTotal, MODELOS, pistaDeSecao, precoDe, ROTULO_MODELO, secoesDoPlano, secoesSugeridas, tirarPreco } from './planos';

/**
 * 14/12 — o plano feito sem o PC. "Bota no Hoje: Xbox, com baixar, comprar e fazer" com o PC
 * desligado: a Ely do celular monta o plano (mesmo formato do `criar_plano` do PC), ele aparece no
 * Hoje com o selo "sobe quando o PC voltar" e, quando o PC volta, sobe por `planos.criar`.
 */

const CHAVE = 'planos-locais';
type Guardado = Plano & { pedido: string };

let lista: Guardado[] = [];
let carregou = false;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
void AsyncStorage.getItem(CHAVE).then((t) => { try { lista = JSON.parse(t ?? '[]') as Guardado[]; } catch { lista = []; } carregou = true; avisar(); }).catch(() => {});

function gravar(nova: Guardado[]): void {
  lista = nova;
  avisar();
  AsyncStorage.setItem(CHAVE, JSON.stringify(nova)).catch(() => {});
}

export function planosLocais(): Plano[] { return lista; }
export function usePlanosLocais(): Plano[] {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => lista);
}

/** "Bota no Hoje", "como meta", "lista de tarefas com…", "cria um plano". Pura. */
export function pedePlano(texto: string): boolean {
  const t = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return /\b(aba hoje|no hoje|na hoje|nos? (meus )?planos?|como (uma )?meta|lista de (tarefas|coisas|compras)|checklist|cria(r)? (um )?plano|faz(er)? (um )?plano|planeja)\b/.test(t)
    && !/\b(o que|quais|mostra|ver|como esta)\b.{0,20}\bplanos?\b/.test(t);
}

/** O prompt do JSON (o mesmo desenho do PC). Pura. */
export function promptDoPlanoLocal(texto: string, antes: string[]): string {
  return `Monte um plano pessoal em português do Brasil para um app de lista com caixas de marcar.
${antes.length ? `Falas anteriores dele (use os itens daqui se o pedido for uma correção, como "coloca isso no Hoje"):\n${antes.map((a) => `- ${a}`).join('\n')}\n` : ''}Pedido dele: "${texto}"
Responda SÓ com JSON, sem markdown: {"titulo": "curto", "modelo": "secoes|checklist|etapas|fichas", "itens": [{"titulo": "...", "secao": "Baixar|Comprar|Fazer|…", "preco": 30}]}
- modelo: secoes quando há coisas de naturezas diferentes (baixar, comprar, fazer) num card só; etapas quando tem datas; fichas para filmes/séries/livros; senão checklist.
- Use os itens que ele disse, com as palavras dele. "secao" só no modelo secoes. "preco" (número em reais) só se ele disse.`;
}

/** Lê o JSON do modelo. Pura. */
export function lerPlanoLocal(texto: string): { titulo: string; modelo: ModeloPlano; itens: Omit<ItemPlano, 'id' | 'feito'>[] } | null {
  const ini = texto.indexOf('{'), fim = texto.lastIndexOf('}');
  if (ini < 0 || fim <= ini) return null;
  try {
    const j = JSON.parse(texto.slice(ini, fim + 1)) as { titulo?: unknown; modelo?: unknown; itens?: unknown };
    const itens = (Array.isArray(j.itens) ? j.itens : []).map((x) => {
      const o = (typeof x === 'string' ? { titulo: x } : x) as Record<string, unknown>;
      const titulo = String(o?.titulo ?? '').trim().slice(0, 120);
      const preco = precoDe(o?.preco ?? null);
      const secao = typeof o?.secao === 'string' && o.secao.trim() ? o.secao.trim().slice(0, 30) : undefined;
      return titulo ? { titulo, ...(secao ? { secao } : {}), ...(preco !== null ? { preco } : {}) } : null;
    }).filter((i): i is NonNullable<typeof i> => !!i).slice(0, 60);
    if (!itens.length) return null;
    const modelo = MODELOS.includes(j.modelo as ModeloPlano) ? (j.modelo as ModeloPlano) : itens.some((i) => i.secao) ? 'secoes' : 'checklist';
    return { titulo: String(j.titulo ?? '').trim().slice(0, 60) || 'Plano', modelo, itens };
  } catch { return null; }
}

/** A frase do que ficou guardado. Pura. */
export function fraseDoPlanoLocal(p: Plano): string {
  const secs = secoesDoPlano(p);
  const corpo = p.modelo === 'secoes' ? `com ${secs.map((s) => `${s.nome} (${s.itens.length})`).join(', ')}` : `como ${ROTULO_MODELO[p.modelo ?? 'checklist'].toLowerCase()}, ${p.itens.length} itens`;
  const total = linhaDoTotal(p);
  return `Pus "${p.titulo}" no Hoje ${corpo}${total ? ` — ${total}` : ''}. O PC está fora agora: guardei aqui e passo para ele quando voltar.`;
}

/** Monta o plano com a Ely do celular e guarda. null = não deu (sem chaves, sem resposta). */
export async function criarPlanoLocal(texto: string, antes: string[] = []): Promise<string | null> {
  const { gerarSozinha } = await import('./elySozinha');
  const lido = lerPlanoLocal(await gerarSozinha(promptDoPlanoLocal(texto, antes)));
  if (!lido) return null;
  const agora = Date.now();
  const p: Guardado = {
    id: `local-${agora.toString(36)}`, titulo: lido.titulo, tipo: 'geral', emoji: lido.modelo === 'secoes' ? '🗂️' : lido.modelo === 'etapas' ? '🪜' : '✅',
    modelo: lido.modelo, itens: lido.itens.map((i, n) => ({ ...i, id: `l${n}`, feito: false })), criadoEm: agora, atualizadoEm: agora, local: true, pedido: texto,
  };
  gravar([...lista, p]);
  return fraseDoPlanoLocal(p);
}

/**
 * 16/12 — plano escrito à mão (sem internet a Ely não monta): um item por linha (ou vírgula), preço
 * dito vira preço, e sem modelo escolhido vira Seções quando os itens são de naturezas diferentes. Pura.
 */
export function montarPlanoAMao(titulo: string, texto: string, modelo?: ModeloPlano | ''): { titulo: string; modelo: ModeloPlano; itens: Omit<ItemPlano, 'id' | 'feito'>[] } | null {
  const linhas = texto.split(/\n|,(?!\d)|;/).map((l) => l.replace(/^\s*[-•*\d.)]+\s*/, '').trim()).filter(Boolean).slice(0, 60);
  if (!linhas.length) return null;
  const crus = linhas.map((l) => {
    const preco = precoDe(l);
    const nome = tirarPreco(l).slice(0, 120);
    return { titulo: nome, ...(preco !== null ? { preco } : {}) };
  });
  const naturezas = new Set(crus.map((i) => pistaDeSecao(i)).filter(Boolean));
  const m: ModeloPlano = modelo || (naturezas.size >= 2 ? 'secoes' : 'checklist');
  const secoes = m === 'secoes' ? secoesSugeridas(crus) : [];
  const itens = crus.map((i, k) => (m === 'secoes' ? { ...i, secao: secoes[k] } : i));
  return { titulo: titulo.trim().slice(0, 60) || linhas[0].slice(0, 60), modelo: m, itens };
}

/** Guarda o plano escrito à mão (sobe para o PC quando ele voltar, como o da Ely do celular). */
export function criarPlanoAMao(titulo: string, texto: string, modelo?: ModeloPlano | ''): Plano | null {
  const lido = montarPlanoAMao(titulo, texto, modelo);
  if (!lido) return null;
  const agora = Date.now();
  const p: Guardado = {
    id: `local-${agora.toString(36)}`, titulo: lido.titulo, tipo: 'geral', emoji: lido.modelo === 'secoes' ? '🗂️' : lido.modelo === 'etapas' ? '🪜' : lido.modelo === 'fichas' ? '🎬' : '✅',
    modelo: lido.modelo, itens: lido.itens.map((i, n) => ({ ...i, id: `l${n}`, feito: false })), criadoEm: agora, atualizadoEm: agora, local: true,
    pedido: `${lido.titulo}: ${lido.itens.map((i) => i.titulo).join(', ')}`,
  };
  gravar([...lista, p]);
  return p;
}

/** Marcar, trocar o modelo ou tirar item de um plano local (o PlanoScreen chama no lugar do RPC). */
export function mudarPlanoLocal(id: string, f: (p: Plano) => Plano | null): Plano | null {
  const atual = lista.find((p) => p.id === id);
  if (!atual) return null;
  const novo = f(atual);
  gravar(novo ? lista.map((p) => (p.id === id ? { ...atual, ...novo, atualizadoEm: Date.now() } : p)) : lista.filter((p) => p.id !== id));
  return novo;
}

/** O PC voltou: cada plano local sobe (itens, seções e o que já foi marcado) e sai da fila. */
export async function subirPlanosLocais(pairing: Pairing): Promise<number> {
  if (!carregou || !lista.length) return 0;
  let subiu = 0;
  const sobra: Guardado[] = [];
  for (const p of lista) {
    try {
      await callRpc(pairing, 'planos.criar', {
        pedido: p.pedido, titulo: p.titulo, modelo: p.modelo ?? 'checklist',
        itens: p.itens.map(({ titulo, secao, preco }) => ({ titulo, ...(secao ? { secao } : {}), ...(typeof preco === 'number' ? { preco } : {}) })),
        ja_fez: p.itens.filter((i) => i.feito).map((i) => i.titulo),
      });
      subiu++;
    } catch { sobra.push(p); }
  }
  gravar(sobra);
  return subiu;
}

/** Só para testes. */
export function _zerarPlanosLocais(): void { lista = []; carregou = true; }
