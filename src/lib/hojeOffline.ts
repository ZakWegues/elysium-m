import { useSyncExternalStore } from 'react';
import type { Pairing } from './pairing';
import { guardarJson, lerJson } from './guardar';
import { chavePorPc } from './pcAtivo';
import { callRpc, RpcHttpError, type ItemPlano, type Lista, type PainelHoje, type Plano, type RpcMethod, type Tarefa } from './rpc';
import { comModelo, precoDe } from './planos';
import { norm } from './treinoAtivo';
import type { BlocoDoDia } from './meuDia';

/**
 * 16/12 — o Hoje sem internet (o dono: "às vezes eu tô na rua, sem internet, preciso ver o que
 * tem ali, adicionar ou retirar alguma coisa; quando eu tiver internet, sincroniza com o PC").
 *
 * - A **cópia**: o último painel, planos, tarefas e listas que vieram do PC ficam no aparelho (por PC)
 *   e aparecem na hora, com ou sem conexão.
 * - A **fila**: toda mudança (marcar, tirar, pôr, editar, concluir…) entra numa fila com a hora em que
 *   foi feita (`em`) e já muda o que a tela mostra. Com o PC ao alcance ela sobe na hora; sem, fica
 *   guardada e sobe quando ele voltar. O PC compara o `em`: se a mesma coisa mudou lá depois, vale a
 *   mais recente (`maisRecente.ts` no PC).
 * - O que foi criado sem o PC (item, tarefa, item de lista) nasce com um id provisório (`tmp-…`); a
 *   resposta do PC dá o id de verdade e as mudanças seguintes da fila passam a usá-lo.
 */

export type MetodoFila =
  | 'planos.marcar' | 'planos.removerItem' | 'planos.editarItem' | 'planos.editar' | 'planos.apagar' | 'planos.adicionarItem'
  | 'tarefas.concluir' | 'tarefas.reabrir' | 'tarefas.adiar' | 'tarefas.criar' | 'tarefas.editar' | 'tarefas.delete'
  | 'habitos.marcar' | 'estudo.marcar' | 'treinos.marcar' | 'hoje.guardarDia'
  | 'listas.add' | 'listas.toggle' | 'listas.remove';
export type Operacao = { id: string; metodo: MetodoFila; params: Record<string, unknown>; em: number; /** quantas vezes o PC falhou nela */ erros?: number };
export type CopiaHoje = { painel: PainelHoje | null; planos: Plano[] | null; tarefas: Tarefa[] | null; listas: Lista[] | null; em: number };
export type EstadoHoje = 'pronto' | 'sem-conexao' | 'sincronizando' | 'sincronizado';

const VAZIA: CopiaHoje = { painel: null, planos: null, tarefas: null, listas: null, em: 0 };
const novoTmp = () => `tmp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** "2026-12-16" no fuso do aparelho. Pura. */
export function diaDe(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** O prazo depois de "adiar" (o mesmo jeito do PC, aproximado — o PC acerta na sincronia). Pura. */
export function adiarPara(prazo: number | undefined, para: string, agora: number): number {
  const d = new Date(agora);
  if (para === '1h') return agora + 3600_000;
  if (para === 'hoje16') { d.setHours(16, 0, 0, 0); return d.getTime(); }
  const base = new Date(prazo ?? agora);
  base.setDate(base.getDate() + (para === 'semana' ? 7 : 1));
  if (!prazo) base.setHours(9, 0, 0, 0);
  return base.getTime();
}

/** "2026-12-16T14:30" ou só o dia → ms; texto que não é data fica para o PC entender. Pura. */
function prazoDe(quando: unknown): number | undefined {
  if (typeof quando !== 'string') return undefined;
  const ms = new Date(quando.length === 10 ? `${quando}T08:00` : quando).getTime();
  return Number.isNaN(ms) ? undefined : ms;
}

/** "o leite, pão; café" → ["leite", "pão", "café"] (o mesmo corte do PC, para os ids baterem). Pura. */
const itensDoTexto = (texto: string): string[] => texto.split(/\s*(?:,|;|\n|\s+e\s+|\s+mais\s+)\s*/i)
  .map((s) => s.trim().replace(/^(um|uma|uns|umas|o|a|os|as)\s+/i, '').replace(/[.!?]+$/, '').trim()).filter((s) => s.length > 0 && s.length <= 80);

const naLista = <T extends { id: string }>(xs: T[] | null, id: unknown, f: (x: T) => T | null): T[] | null =>
  xs && xs.flatMap((x) => (x.id === id ? (f(x) ? [f(x)!] : []) : [x]));

function mudarTarefa(c: CopiaHoje, id: unknown, f: (t: Tarefa) => Tarefa): CopiaHoje {
  const m = (ts: Tarefa[] | null | undefined) => ts?.map((t) => (t.id === id ? f(t) : t));
  return { ...c, tarefas: m(c.tarefas) ?? null, painel: c.painel && { ...c.painel, tarefas: m(c.painel.tarefas) } };
}

/** O que a operação faz na cópia (o mesmo otimista de antes, agora num lugar só). Pura. */
export function aplicar(c: CopiaHoje, op: Operacao): CopiaHoje {
  const a = op.params;
  const noItem = (f: (i: ItemPlano) => ItemPlano | null) =>
    ({ ...c, planos: naLista(c.planos, a.plano, (p) => ({ ...p, itens: p.itens.flatMap((i) => (i.id === a.item ? (f(i) ? [f(i)!] : []) : [i])) })) });
  switch (op.metodo) {
    case 'planos.marcar': return noItem((i) => { const n: ItemPlano = { ...i, feito: a.feito !== false }; if (n.feito) n.feitoEm = op.em; else delete n.feitoEm; return n; });
    case 'planos.removerItem': return noItem(() => null);
    case 'planos.editarItem': return noItem((i) => {
      const n: ItemPlano = { ...i };
      if (typeof a.titulo === 'string' && a.titulo.trim()) n.titulo = a.titulo.trim();
      if (typeof a.secao === 'string' && a.secao.trim()) n.secao = a.secao.trim();
      if (a.preco === null) { delete n.preco; delete n.precoEstimado; } else if (typeof a.preco === 'number') { n.preco = a.preco; delete n.precoEstimado; }
      return n;
    });
    case 'planos.editar': return { ...c, planos: naLista(c.planos, a.id, (p) => {
      const n = typeof a.modelo === 'string' ? comModelo(p, a.modelo as Plano['modelo'] & string) : { ...p };
      if (a.lembrete === null) delete n.lembrete; else if (a.lembrete && typeof a.lembrete === 'object') n.lembrete = a.lembrete as Plano['lembrete'];
      return n;
    }) };
    case 'planos.apagar': return { ...c, planos: naLista(c.planos, a.id, () => null) };
    case 'planos.adicionarItem': return {
      ...c, planos: naLista(c.planos, a.plano, (p) => ({ ...p, itens: [...p.itens, {
        id: String(a.tempId), titulo: String(a.titulo), feito: false,
        ...(typeof a.secao === 'string' ? { secao: a.secao } : {}), ...(typeof a.preco === 'number' ? { preco: a.preco } : {}),
      }] })),
    };
    case 'tarefas.concluir': return mudarTarefa(c, a.id, (t) => ({ ...t, feita: true, feitaEm: op.em }));
    case 'tarefas.reabrir': return mudarTarefa(c, a.id, (t) => ({ ...t, feita: false, feitaEm: undefined }));
    case 'tarefas.adiar': return mudarTarefa(c, a.id, (t) => ({ ...t, prazo: adiarPara(t.prazo, String(a.para), op.em) }));
    case 'tarefas.criar': {
      // Com dia/hora escolhidos no editor ("2026-12-16T14:30" ou "2026-12-16"), já aparece no dia certo.
      const prazo = prazoDe(a.quando);
      const t: Tarefa = { id: String(a.tempId), texto: String(a.texto), feita: false, criadaEm: op.em, origem: 'manual', ...(prazo ? { prazo, ...(a.semHora ? { semHora: true } : {}) } : {}) };
      return { ...c, tarefas: c.tarefas ? [...c.tarefas, t] : c.tarefas, painel: c.painel && { ...c.painel, tarefas: [...(c.painel.tarefas ?? []), t] } };
    }
    case 'tarefas.editar': return mudarTarefa(c, a.id, (t) => {
      const n: Tarefa = { ...t };
      if (typeof a.texto === 'string' && a.texto.trim()) n.texto = a.texto.trim();
      if (a.quando === null) { delete n.prazo; delete n.semHora; }
      const prazo = prazoDe(a.quando);
      if (prazo) { n.prazo = prazo; if (a.semHora) n.semHora = true; else delete n.semHora; }
      if (a.prioridade !== undefined) n.prioridade = (a.prioridade ?? undefined) as Tarefa['prioridade'];
      if (a.repete !== undefined) n.repete = (a.repete ?? undefined) as Tarefa['repete'];
      return n;
    });
    case 'tarefas.delete': {
      const sem = (ts: Tarefa[] | null | undefined) => ts?.filter((t) => t.id !== a.id);
      return { ...c, tarefas: sem(c.tarefas) ?? null, painel: c.painel && { ...c.painel, tarefas: sem(c.painel.tarefas) } };
    }
    case 'habitos.marcar': return {
      ...c, painel: c.painel && { ...c.painel, habitos: c.painel.habitos.map((h) => (h.id === a.id && a.dia === diaDe(Date.now()) ? { ...h, feitoHoje: a.feito !== false } : h)) },
    };
    case 'estudo.marcar': {
      const ph = c.painel?.paraHoje;
      if (!ph || a.dia !== diaDe(Date.now())) return c;
      return { ...c, painel: { ...c.painel!, paraHoje: { ...ph, estudo: ph.estudo.map((b) => (b.id === a.bloco ? { ...b, feito: a.feito !== false } : b)) } } };
    }
    case 'treinos.marcar': {
      const t = c.painel?.paraHoje?.treino;
      if (!t || t.id !== a.id || a.dia !== diaDe(Date.now())) return c;
      return { ...c, painel: { ...c.painel!, paraHoje: { ...c.painel!.paraHoje!, treino: { ...t, feito: a.feito !== false } } } };
    }
    case 'hoje.guardarDia': {
      const blocos = a.blocos as BlocoDoDia[];
      return { ...c, painel: c.painel && { ...c.painel, meuDia: blocos.length ? { dia: String(a.dia), blocos } : null } };
    }
    case 'listas.add': {
      const alvo = String(a.lista ?? 'compras').toLowerCase();
      const itens = itensDoTexto(String(a.texto)).map((texto, k) => ({ id: `${a.tempId}-${k}`, texto, feito: false, em: op.em }));
      if (!c.listas) return c;
      const tem = c.listas.some((l) => l.nome.toLowerCase() === alvo);
      // O que já está na lista volta a faltar, sem repetir (como no PC).
      const juntar = (l: Lista): Lista => {
        const pedido = new Set(itens.map((i) => norm(i.texto))), ja = new Set(l.itens.map((i) => norm(i.texto)));
        return { ...l, itens: [...l.itens.map((i) => (pedido.has(norm(i.texto)) ? { ...i, feito: false } : i)), ...itens.filter((i) => !ja.has(norm(i.texto)))] };
      };
      return { ...c, listas: tem ? c.listas.map((l) => (l.nome.toLowerCase() === alvo ? juntar(l) : l))
        : [...c.listas, { id: `${a.tempId}-lista`, nome: String(a.lista ?? 'Compras'), atualizadaEm: op.em, itens }] };
    }
    case 'listas.toggle': return { ...c, listas: naLista(c.listas, a.listaId, (l) => ({ ...l, itens: l.itens.map((i) => (i.id === a.itemId ? { ...i, feito: a.feito === true } : i)) })) };
    case 'listas.remove': return { ...c, listas: naLista(c.listas, a.listaId, (l) => ({ ...l, itens: l.itens.filter((i) => i.id !== a.itemId) })) };
  }
}

/** O bloco do dia aponta para a tarefa pelo id dela. */
const trocarNosBlocos = (blocos: BlocoDoDia[], mapa: Record<string, string>): BlocoDoDia[] => blocos.map((b) => {
  const [tipo, id] = [b.ref.split(':')[0], b.ref.slice(b.ref.indexOf(':') + 1)];
  return mapa[id] ? { ...b, ref: `${tipo}:${mapa[id]}` } : b;
});

/** Os ids provisórios da cópia viram os de verdade. Pura. */
function trocarNaCopia(c: CopiaHoje, mapa: Record<string, string>): CopiaHoje {
  const t = <T extends { id: string }>(x: T): T => (mapa[x.id] ? { ...x, id: mapa[x.id] } : x);
  return {
    ...c, painel: c.painel && { ...c.painel, tarefas: c.painel.tarefas?.map(t), ...(c.painel.meuDia ? { meuDia: { ...c.painel.meuDia, blocos: trocarNosBlocos(c.painel.meuDia.blocos, mapa) } } : {}) }, tarefas: c.tarefas?.map(t) ?? null,
    planos: c.planos?.map((p) => ({ ...p, itens: p.itens.map(t) })) ?? null, listas: c.listas?.map((l) => ({ ...t(l), itens: l.itens.map(t) })) ?? null,
  };
}

export const aplicarFila = (c: CopiaHoje, fila: Operacao[]): CopiaHoje => fila.reduce(aplicar, c);

/** As mudanças seguintes passam a usar o id de verdade no lugar do provisório. Pura. */
export function trocarIds(fila: Operacao[], mapa: Record<string, string>): Operacao[] {
  if (!Object.keys(mapa).length) return fila;
  return fila.map((op) => ({ ...op, params: Object.fromEntries(Object.entries(op.params).map(([k, v]) => [k, typeof v === 'string' && mapa[v] ? mapa[v] : k === 'blocos' ? trocarNosBlocos(v as BlocoDoDia[], mapa) : v])) }));
}

/** Os ids de verdade que a resposta do PC deu ao que nasceu provisório. Pura. */
export function idsDaResposta(op: Operacao, r: Record<string, unknown>): Record<string, string> {
  const a = op.params;
  if (op.metodo === 'planos.adicionarItem') {
    if (typeof r.item === 'string') return { [String(a.tempId)]: r.item };
    const it = [...((r.plano as Plano | undefined)?.itens ?? [])].reverse().find((i) => i.titulo.toLowerCase() === String(a.titulo).trim().toLowerCase());
    return it ? { [String(a.tempId)]: it.id } : {};
  }
  if (op.metodo === 'tarefas.criar') { const t = r.tarefa as Tarefa | undefined; return t ? { [String(a.tempId)]: t.id } : {}; }
  if (op.metodo === 'listas.add') {
    const l = r.lista as Lista | undefined;
    if (!l) return {};
    const mapa: Record<string, string> = { [`${a.tempId}-lista`]: l.id };
    itensDoTexto(String(a.texto)).forEach((t, k) => { const it = l.itens.find((i) => norm(i.texto) === norm(t)); if (it) mapa[`${a.tempId}-${k}`] = it.id; });
    return mapa;
  }
  return {};
}

/** O texto da pílula do topo do Hoje. Pura. */
export function textoDaPilula(estado: EstadoHoje, fila: number, copiaEm: number, agora = Date.now()): string | null {
  if (estado === 'sincronizando') return 'Sincronizando…';
  if (estado === 'sincronizado') return 'Sincronizado';
  if (estado !== 'sem-conexao') return null;
  const quando = !copiaEm ? '' : ((m) => (m < 1 ? ' · atualizado agora' : m < 60 ? ` · atualizado há ${m} min` : m < 1440 ? ` · atualizado há ${Math.floor(m / 60)} h` : ` · atualizado há ${Math.floor(m / 1440)} d`))(Math.floor((agora - copiaEm) / 60_000));
  return fila ? `Sem conexão · ${fila} ${fila === 1 ? 'mudança esperando' : 'mudanças esperando'}` : `Sem conexão${quando}`;
}

// ── estado do aparelho ────────────────────────────────────────────────────────────────

let base: CopiaHoje = VAZIA;
let fila: Operacao[] = [];
/** Já foram ao PC, mas a cópia ainda não foi relida: continuam valendo na tela até reler. */
let enviadas: Operacao[] = [];
/** O id de verdade de cada provisório que já subiu: a tela pode ainda estar com o provisório na mão. */
let reais: Record<string, string> = {};
let estado: EstadoHoje = 'pronto';
let chaveCarregada = '';
let vista: { copia: CopiaHoje; fila: number; estado: EstadoHoje; em: number } = { copia: VAZIA, fila: 0, estado, em: 0 };
const ouvintes = new Set<() => void>();
let agendarDepois: ReturnType<typeof setTimeout> | undefined;
function avisar(): void {
  vista = { copia: aplicarFila(base, [...enviadas, ...fila]), fila: fila.length, estado, em: base.em };
  ouvintes.forEach((f) => f());
  // Os lembretes dos planos tocam no celular (sem internet também): refaz quando a cópia muda.
  clearTimeout(agendarDepois);
  const planos = vista.copia.planos;
  if (planos) agendarDepois = setTimeout(() => { void import('./lembretePlano').then((m) => m.agendarLembretesDosPlanos(planos)).catch(() => {}); }, 1500);
}
const kCopia = () => chavePorPc('hoje-copia');
const kFila = () => chavePorPc('hoje-fila');
const guardar = () => {
  void guardarJson(kCopia(), base);
  void guardarJson(kFila(), fila);
};

/** Lê do aparelho a cópia e a fila do PC ativo (uma vez por PC). */
export async function carregarHojeOffline(): Promise<void> {
  const chave = kCopia();
  if (chave === chaveCarregada) return;
  chaveCarregada = chave;
  base = { ...VAZIA, ...await lerJson<Partial<CopiaHoje>>(chave, {}) };
  fila = await lerJson<Operacao[]>(kFila(), []);
  enviadas = []; reais = {};
  avisar();
}

export function useHoje(): typeof vista {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => vista);
}
export const copiaDoHoje = (): CopiaHoje => vista.copia;
export const mudancasNaFila = (): number => fila.length;

/**
 * O PC entendeu e disse não (400, 404, falta confirmar): insistir não muda nada. Sem rede, código vencido
 * ou celular pausado, a mudança espera; erro dele (5xx) também, até a quinta vez.
 */
const recusou = (e: unknown, op: Operacao) => (e instanceof RpcHttpError
  ? e.status === 400 || e.status === 404 || (e.status >= 500 && (op.erros ?? 0) >= 4)
  : e instanceof Error && /confirma/i.test(e.message));

/** Relê tudo do PC (o que vier fica; o que falhar continua da cópia). Devolve se falou com o PC. */
async function lerDoPc(pairing: Pairing): Promise<boolean> {
  const chave = kCopia();
  const [pa, pl, ta, li] = await Promise.allSettled([
    callRpc(pairing, 'hoje.painel', {}, { timeoutMs: 15000 }),
    callRpc(pairing, 'planos.listar', { lembraNoCelular: true }, { timeoutMs: 15000 }),
    callRpc(pairing, 'tarefas.list', { filtro: 'todas' }, { timeoutMs: 15000 }),
    callRpc(pairing, 'listas.list', {}, { timeoutMs: 15000 }),
  ]);
  if ((pa.status === 'rejected' && pl.status === 'rejected') || kCopia() !== chave) return false;
  // A parte que não veio guarda o que já tinha subido.
  const antes = trocarNaCopia(aplicarFila(base, enviadas), reais);
  base = {
    // PC antigo não guarda o dia montado: vale o daqui.
    painel: pa.status === 'fulfilled' ? { ...pa.value, ...(pa.value.meuDia === undefined ? { meuDia: antes.painel?.meuDia } : {}) } : antes.painel,
    planos: pl.status === 'fulfilled' ? pl.value.planos : antes.planos,
    tarefas: ta.status === 'fulfilled' ? ta.value.tarefas : antes.tarefas,
    listas: li.status === 'fulfilled' ? li.value.listas : antes.listas,
    em: Date.now(),
  };
  enviadas = [];
  guardar();
  return true;
}

let rodando: Promise<boolean> | null = null;
let apagarAviso: ReturnType<typeof setTimeout> | undefined;
/** Erros de verdade (o PC recusou) por id de operação — quem mandou mostra. */
const recusas = new Map<string, string>();

/** Sobe a fila em ordem e relê do PC. Devolve se falou com o PC. Uma de cada vez. */
export function sincronizarHoje(pairing: Pairing): Promise<boolean> {
  rodando ??= (async () => {
    await carregarHojeOffline();
    const tinha = fila.length, chave = chaveCarregada;
    if (tinha) { estado = 'sincronizando'; avisar(); }
    while (fila.length) {
      const op = fila[0];
      try {
        const r = await callRpc(pairing, op.metodo as RpcMethod, { ...op.params, em: op.em }, { timeoutMs: 12000, ...(op.metodo === 'tarefas.delete' ? { confirmed: true } : {}) }) as Record<string, unknown>;
        if (chaveCarregada !== chave) return false; // trocou de PC no meio: a fila agora é outra
        const ids = idsDaResposta(op, r);
        reais = { ...reais, ...ids };
        fila = trocarIds(fila.slice(1), ids);
        enviadas.push(op);
        // A tarefa com hora anotada sem o PC tinha um aviso local: agora o PC cuida (e o espelho agenda).
        if (op.metodo === 'tarefas.criar') void cancelarAvisoLocal(String(op.params.tempId));
      } catch (e) {
        if (chaveCarregada !== chave) return false;
        if (!recusou(e, op)) {
          if (e instanceof RpcHttpError && e.status >= 500) fila = [{ ...op, erros: (op.erros ?? 0) + 1 }, ...fila.slice(1)];
          estado = 'sem-conexao'; guardar(); avisar(); return false;
        }
        // PC antigo não aceita uma hora que já passou: a tarefa entra sem data em vez de sumir.
        if (op.metodo === 'tarefas.criar' && (prazoDe(op.params.quando) ?? Infinity) < Date.now()) {
          const { quando: _q, semHora: _s, ...params } = op.params;
          fila = [{ ...op, params }, ...fila.slice(1)];
          continue;
        }
        // O PC recusou (404: já não existe lá; 400/403): sai da fila — insistir não muda nada.
        // PC antigo não conhece o dia montado: ele vale só no celular.
        if (op.metodo === 'hoje.guardarDia') enviadas.push(op);
        if (!(e instanceof RpcHttpError && e.status === 404)) recusas.set(op.id, e instanceof Error ? e.message : String(e));
        fila = fila.slice(1);
      }
      guardar(); avisar();
    }
    const ok = await lerDoPc(pairing);
    estado = !ok ? 'sem-conexao' : tinha ? 'sincronizado' : 'pronto';
    avisar();
    if (estado === 'sincronizado') { clearTimeout(apagarAviso); apagarAviso = setTimeout(() => { if (estado === 'sincronizado') { estado = 'pronto'; avisar(); } }, 3000); }
    return ok;
  })().finally(() => { rodando = null; });
  return rodando;
}

/**
 * Uma mudança do Hoje: já aparece na tela, entra na fila e tenta subir. Sem conexão fica guardada
 * (não é erro). Só lança se o PC recusou de verdade esta mudança.
 */
export async function mudarHoje(pairing: Pairing, metodo: MetodoFila, params: Record<string, unknown>): Promise<void> {
  await carregarHojeOffline();
  const em = Date.now();
  const extra: Record<string, unknown> = {};
  if (metodo === 'planos.adicionarItem' || metodo === 'tarefas.criar' || metodo === 'listas.add') extra.tempId = novoTmp();
  if (metodo === 'habitos.marcar' || metodo === 'estudo.marcar' || metodo === 'treinos.marcar' || metodo === 'hoje.guardarDia') extra.dia = diaDe(em);
  if (metodo === 'planos.adicionarItem' && params.preco !== undefined && typeof params.preco !== 'number') { const n = precoDe(String(params.preco)); if (n !== null) extra.preco = n; }
  const [op] = trocarIds([{ id: novoTmp(), metodo, params: { ...params, ...extra }, em }], reais);
  fila = [...fila, op];
  guardar(); avisar();
  // Se uma sincronia já estava no fim (relendo do PC), esta mudança ainda não subiu: mais uma volta.
  while (fila.some((o) => o.id === op.id) && (await sincronizarHoje(pairing))) { /* sobe na próxima volta */ }
  // Ficou na fila (sem conexão) e tem hora: o aviso toca aqui mesmo até o PC assumir.
  if (metodo === 'tarefas.criar' && fila.some((o) => o.id === op.id)) {
    const t = aplicar(VAZIA_COM_TAREFAS, op).tarefas?.[0];
    if (t?.prazo && !t.semHora && t.prazo > Date.now() + 30_000) void agendarAvisoLocal(String(op.params.tempId), t.texto, t.prazo);
  }
  const recusa = recusas.get(op.id);
  if (recusa) { recusas.delete(op.id); throw new Error(recusa); }
}

const VAZIA_COM_TAREFAS: CopiaHoje = { ...VAZIA, tarefas: [] };

async function agendarAvisoLocal(id: string, texto: string, quando: number): Promise<void> {
  try {
    const N = await import('expo-notifications');
    await N.scheduleNotificationAsync({
      identifier: `lembrete-${id}`,
      content: { title: 'Lembrete', body: texto, sound: 'default', data: { tipo: 'lembrete', ref: id } },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: new Date(quando), channelId: 'elysium-entregas' } as never,
    });
  } catch { /* sem o módulo (prévia web) */ }
}
async function cancelarAvisoLocal(id: string): Promise<void> {
  try { const N = await import('expo-notifications'); await N.cancelScheduledNotificationAsync(`lembrete-${id}`); } catch { /* já foi */ }
}

/** Só para testes. */
export function _zerarHoje(): void { base = VAZIA; fila = []; enviadas = []; reais = {}; estado = 'pronto'; chaveCarregada = ''; recusas.clear(); avisar(); }
