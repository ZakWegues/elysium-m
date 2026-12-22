import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Pairing } from './pairing';
import { chavePorPc } from './pcAtivo';
import { callRpc, RpcHttpError, type CopiaEstudo, type ProvaEstudo, type TipoSessaoEstudo } from './rpc';
import type { QuestaoPronta } from './geradorMatematica';
import { COPIA_VAZIA, copiaComCartao, copiaComSessao, diaDe, type SessaoFeita } from './estudoSessao';
import type { Nota } from './fsrs';

/**
 * 21/12 (Etapa 4) — o Estudo do celular funciona sem o PC, no mesmo desenho da Academia:
 *
 * - o conteúdo (resumos, questões, obras) vai dentro do app (`conteudoEstudo.json`);
 * - a **cópia** (por PC) guarda o desempenho, o caderno de erros e os cartões da semana;
 * - a **sessão em andamento** é gravada a cada resposta: fechar o app no meio do simulado não perde nada;
 * - a **fila** leva sessões, cartões e leituras quando o PC estiver ao alcance. O id da sessão evita
 *   somar duas vezes.
 */

export interface SessaoAtiva {
  id: string; tipo: TipoSessaoEstudo; titulo: string; prova: ProvaEstudo; questoes: QuestaoPronta[];
  i: number; resp: Record<string, number | null>; inicio: number;
  /** Só no simulado: a hora em que o tempo acaba. Sem ele, corrige na hora. */
  fimEm: number | null;
}
type MetodoEstudo = 'estudo.registrar' | 'estudo.marcarLeitura' | 'cartoes.responder';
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
const gravar = (n: string, v: unknown) => { AsyncStorage.setItem(k(n), JSON.stringify(v)).catch(() => {}); };
const ler = async <T,>(n: string, padrao: T): Promise<T> => { try { return (JSON.parse((await AsyncStorage.getItem(k(n))) ?? 'null') as T) ?? padrao; } catch { return padrao; } };

export async function carregarEstudo(): Promise<void> {
  const chave = k('copia');
  if (chave === chaveCarregada) return;
  const [c, s, e, r, p, f] = await Promise.all([ler('copia', COPIA_VAZIA), ler<SessaoAtiva | null>('sessao', null), ler<QuestaoPronta[]>('extras', []), ler<Record<string, string>>('rascunhos', {}), ler<ProvaEstudo>('prova', 'fuvest'), ler<OpEstudo[]>('fila', [])]);
  if (k('copia') !== chave) return; // trocou de PC no meio
  chaveCarregada = chave;
  copia = { ...COPIA_VAZIA, ...c }; sessao = s; extras = e; rascunhos = r; prova = p; fila = f;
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
      try { await callRpc(pairing, op.metodo, op.params, { timeoutMs: 20000 }); } catch (e) {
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

async function enfileirar(pairing: Pairing, metodo: MetodoEstudo, params: Record<string, unknown>): Promise<void> {
  const id = `op-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  fila = [...fila, { id, metodo, params, em: Date.now() }];
  gravar('fila', fila); gravar('copia', copia);
  avisar();
  while (fila.some((o) => o.id === id) && (await sincronizarEstudo(pairing))) { /* sobe na próxima volta */ }
}

/** Terminou: soma aqui na hora e manda para o PC. */
export async function registrarSessao(pairing: Pairing, s: SessaoFeita): Promise<void> {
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

/** Só para testes. */
export function _zerarEstudo(): void { copia = COPIA_VAZIA; sessao = null; extras = []; rascunhos = {}; prova = 'fuvest'; fila = []; semPc = false; chaveCarregada = ''; avisar(); }
