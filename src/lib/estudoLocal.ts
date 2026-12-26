import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Pairing } from './pairing';
import { guardarJson, lerJson } from './guardar';
import { chavePorPc } from './pcAtivo';
import { callRpc, RpcHttpError, type CopiaEstudo, type CorrecaoRedacao, type ProvaEstudo } from './rpc';
import type { QuestaoPronta } from './geradorMatematica';
import { COPIA_VAZIA, copiaComCartao, copiaComSessao, diaDe, type SessaoFeita } from './estudoSessao';
import type { Nota } from './fsrs';
import { correcaoValida, jsonDaResposta, pedidoDeCorrecao, type ProvaDeRedacao, type RedacaoCorrigida } from './redacaoNota';
import type { SessaoAtiva } from './simulado';

/**
 * 21/12 (Etapa 4) — o Estudo do celular funciona sem o PC, no mesmo desenho da Academia:
 *
 * - o conteúdo (resumos, questões, obras) vai dentro do app (`conteudoEstudo.json`);
 * - a **cópia** (por PC) guarda o desempenho, o caderno de erros e os cartões da semana;
 * - a **sessão em andamento** é gravada a cada resposta: fechar o app no meio do simulado não perde nada;
 * - a **fila** leva sessões, cartões e leituras quando o PC estiver ao alcance. O id da sessão evita
 *   somar duas vezes.
 */

export type { SessaoAtiva } from './simulado';
type MetodoEstudo = 'estudo.registrar' | 'estudo.marcarLeitura' | 'cartoes.responder' | 'estudo.redacao';
export type OpEstudo = { id: string; metodo: MetodoEstudo; params: Record<string, unknown>; em: number };

let copia: CopiaEstudo = COPIA_VAZIA;
let sessao: SessaoAtiva | null = null;
let extras: QuestaoPronta[] = [];
let rascunhos: Record<string, string> = {};
let prova: ProvaEstudo = 'fuvest';
let fila: OpEstudo[] = [];
let semPc = false;
let chaveCarregada = '';
type Vista = { copia: CopiaEstudo; sessao: SessaoAtiva | null; extras: QuestaoPronta[]; rascunhos: Record<string, string>; prova: ProvaEstudo; fila: number; semPc: boolean; pronto: boolean };
let vista: Vista = { copia, sessao, extras, rascunhos, prova, fila: 0, semPc, pronto: false };
const ouvintes = new Set<() => void>();
const avisar = () => { vista = { copia, sessao, extras, rascunhos, prova, fila: fila.length, semPc, pronto: !!chaveCarregada }; ouvintes.forEach((f) => f()); };

const k = (n: string) => chavePorPc(`estudo-${n}`);
const gravar = (n: string, v: unknown) => { void guardarJson(k(n), v); };
const ler = <T,>(n: string, padrao: T): Promise<T> => lerJson(k(n), padrao);

export async function carregarEstudo(): Promise<void> {
  const chave = k('copia');
  if (chave === chaveCarregada) return;
  const [c, s, e, r, p, f] = await Promise.all([ler('copia', COPIA_VAZIA), ler<SessaoAtiva | null>('sessao', null), ler<QuestaoPronta[]>('extras', []), ler<Record<string, string>>('rascunhos', {}), ler<ProvaEstudo>('prova', 'fuvest'), ler<OpEstudo[]>('fila', [])]);
  if (k('copia') !== chave) return; // trocou de PC no meio
  chaveCarregada = chave;
  // O app fechou entre guardar o resultado e apagar a sessão: ela já foi, não corrige de novo.
  copia = { ...COPIA_VAZIA, ...c }; sessao = s && f.some((o) => o.metodo === 'estudo.registrar' && o.params.id === s.id) ? null : s; extras = e; rascunhos = r; prova = p; fila = f;
  avisar();
}

export function useEstudo(): Vista {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => vista);
}
export const estudoAgora = (): Vista => vista;

export function definirSessao(s: SessaoAtiva | null): void {
  sessao = s;
  if (s) gravar('sessao', s); else AsyncStorage.removeItem(k('sessao')).catch(() => {});
  avisar();
}
export function escolherProva(p: ProvaEstudo): void { prova = p; gravar('prova', p); avisar(); }
export function guardarRascunho(id: string, texto: string): void {
  rascunhos = { ...rascunhos, [id]: texto };
  if (!texto) delete rascunhos[id];
  gravar('rascunhos', rascunhos); avisar();
}
/** Questões que a IA fez porque ele pediu mais: ficam no aparelho (as 200 mais novas). */
export function guardarExtras(qs: QuestaoPronta[]): void { extras = [...extras, ...qs].slice(-200); gravar('extras', extras); avisar(); }
export function guardarOutraExplicacao(tema: string, texto: string): void { copia = { ...copia, outras: { ...copia.outras, [tema]: texto } }; gravar('copia', copia); avisar(); }

/** Sai da fila só o que o PC recusou por ser inválido (400) ou o cartão que já foi apagado lá (404). */
const recusado = (e: unknown, m: MetodoEstudo) => e instanceof RpcHttpError && (e.status === 400 || (e.status === 404 && m === 'cartoes.responder'));
let rodando: Promise<boolean> | null = null;

/** Sobe a fila em ordem e relê a cópia. Devolve se falou com o PC. */
export function sincronizarEstudo(pairing: Pairing): Promise<boolean> {
  rodando ??= (async () => {
    await carregarEstudo();
    while (fila.length) {
      const op = fila[0]!;
      try { await callRpc(pairing, op.metodo, op.params, { timeoutMs: op.metodo === 'estudo.redacao' ? 150000 : 20000 }); } catch (e) {
        if (!recusado(e, op.metodo)) { semPc = true; avisar(); return false; }
      }
      fila = fila.filter((o) => o.id !== op.id);
      gravar('fila', fila); avisar();
    }
    try {
      const nova = await callRpc(pairing, 'estudo.copia', {}, { timeoutMs: 20000 });
      // Entrou resposta enquanto relia: fica a cópia daqui, que já a tem; a próxima volta sobe.
      if (!fila.length) { copia = { ...COPIA_VAZIA, ...nova, outras: { ...copia.outras, ...nova.outras } }; gravar('copia', copia); }
      semPc = false;
    } catch { semPc = true; }
    avisar();
    return !semPc;
  })().finally(() => { rodando = null; });
  return rodando;
}

const novoId = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
async function enfileirar(pairing: Pairing, metodo: MetodoEstudo, params: Record<string, unknown>): Promise<void> {
  const id = novoId('op');
  // O PC lembra do `op`: se a resposta dele se perdeu no caminho, mandar de novo não responde o cartão duas vezes.
  if (metodo === 'cartoes.responder') params = { ...params, op: id };
  fila = [...fila, { id, metodo, params, em: Date.now() }];
  gravar('fila', fila); gravar('copia', copia);
  avisar();
  while (fila.some((o) => o.id === id) && (await sincronizarEstudo(pairing))) { /* sobe na próxima volta */ }
}

/** Terminou: soma aqui na hora e manda para o PC. */
export async function registrarSessao(pairing: Pairing, s: SessaoFeita): Promise<void> {
  if (fila.some((o) => o.metodo === 'estudo.registrar' && o.params.id === s.id)) return;
  copia = copiaComSessao(copia, s);
  await enfileirar(pairing, 'estudo.registrar', { ...s });
}
export async function responderCartao(pairing: Pairing, id: string, nota: Nota): Promise<void> {
  const agora = Date.now();
  copia = copiaComCartao(copia, id, nota, agora);
  // `acertou` é o que o PC antigo entende; `dia` conta a resposta no dia certo quando a fila sobe depois.
  await enfileirar(pairing, 'cartoes.responder', { id, nota, acertou: nota > 1, dia: diaDe(agora) });
}
export async function marcarLeitura(pairing: Pairing, id: string, lida: boolean): Promise<void> {
  copia = { ...copia, lidas: lida ? [...copia.lidas.filter((x) => x !== id), id] : copia.lidas.filter((x) => x !== id) };
  await enfileirar(pairing, 'estudo.marcarLeitura', { id, lida });
}

/**
 * 26/12 — a nota da redação. Quem corrige é o PC; sem ele ao alcance, o celular pede direto à IA (só o
 * texto, sem foto) e a nota sobe depois. O `id` evita guardar a mesma redação duas vezes.
 */
export async function corrigirRedacao(pairing: Pairing, p: { prova: ProvaDeRedacao; texto?: string; tema?: string; imagem?: { mime: string; base64: string } }): Promise<CorrecaoRedacao> {
  const id = novoId('red');
  try {
    const c = await callRpc(pairing, 'estudo.redacao', { ...p, id }, { timeoutMs: 150000 });
    void sincronizarEstudo(pairing);
    return c;
  } catch (e) {
    // O PC respondeu que não deu: o motivo é dele. Só assume quando não houve resposta.
    if (e instanceof RpcHttpError || p.imagem || !p.texto) throw e;
    const { fraseDoErro, gerarSozinha, temChaves } = await import('./elySozinha');
    if (!(await temChaves())) throw e;
    const bruto = await gerarSozinha(`${pedidoDeCorrecao(p.prova)}\n\n${p.tema ? `Tema proposto: ${p.tema}\n\n` : ''}Redação:\n${p.texto}`, undefined, 3000).catch((x) => { throw new Error(fraseDoErro(x)); });
    const c = correcaoValida(jsonDaResposta(bruto), p.prova, p.texto);
    if (!c) throw new Error('não consegui ler a correção; tente de novo');
    const em = Date.now();
    const feita: RedacaoCorrigida = { ...c, id, em, prova: p.prova, ...(p.tema ? { tema: p.tema } : {}) };
    copia = { ...copia, redacoes: [...copia.redacoes, feita] };
    void enfileirar(pairing, 'estudo.redacao', { ...p, id, em, pronta: c });
    return { ...c, id, em };
  }
}

/** Só para testes. */
export function _zerarEstudo(): void { copia = COPIA_VAZIA; sessao = null; extras = []; rascunhos = {}; prova = 'fuvest'; fila = []; semPc = false; chaveCarregada = ''; avisar(); }
