import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Pairing } from './pairing';
import { chavePorPc } from './pcAtivo';
import { callRpc, RpcHttpError, type CopiaAcademia, type ResumoDoTreino, type Treino, type TreinoFeito } from './rpc';
import { copiaComTreino, type TreinoAtivo } from './treinoAtivo';

/**
 * 21/12 (Etapa 3) — a Academia do celular funciona sem o PC (o dono: "quero offline no meu celular").
 *
 * - A **cópia** (por PC): ficha, ANTERIOR/recorde/descanso/guia de cada exercício e o histórico, do
 *   `academia.copia`. Abre na hora, com ou sem conexão.
 * - O **treino em andamento** mora só aqui e é gravado a cada toque: sobrevive a fechar o app.
 * - A **fila**: salvar, apagar e trocar a ficha entram com a hora e já mudam a cópia; sobem quando o PC
 *   estiver ao alcance. O id do treino evita repetir (o PC troca o de mesmo id).
 */

type MetodoAcademia = 'academia.salvarTreino' | 'academia.apagarTreino' | 'academia.salvarFicha';
export type OpAcademia = { id: string; metodo: MetodoAcademia; params: Record<string, unknown>; em: number };
export type EstadoSincronia = 'pronto' | 'sem-conexao' | 'sincronizando';

let copia: CopiaAcademia | null = null;
let ativo: TreinoAtivo | null = null;
let fila: OpAcademia[] = [];
let estado: EstadoSincronia = 'pronto';
let chaveCarregada = '';
let vista: { copia: CopiaAcademia | null; ativo: TreinoAtivo | null; fila: number; estado: EstadoSincronia } = { copia, ativo, fila: 0, estado };
const ouvintes = new Set<() => void>();
const avisar = () => { vista = { copia, ativo, fila: fila.length, estado }; ouvintes.forEach((f) => f()); };

const k = (n: string) => chavePorPc(`academia-${n}`);
const gravar = (n: string, v: unknown) => { AsyncStorage.setItem(k(n), JSON.stringify(v)).catch(() => {}); };
const ler = async <T,>(n: string, padrao: T): Promise<T> => { try { return (JSON.parse((await AsyncStorage.getItem(k(n))) ?? 'null') as T) ?? padrao; } catch { return padrao; } };

/** Lê do aparelho a cópia, o treino em andamento e a fila do PC ativo (uma vez por PC). */
export async function carregarAcademia(): Promise<void> {
  const chave = k('copia');
  if (chave === chaveCarregada) return;
  chaveCarregada = chave;
  copia = await ler<CopiaAcademia | null>('copia', null);
  ativo = await ler<TreinoAtivo | null>('ativo', null);
  fila = await ler<OpAcademia[]>('fila', []);
  avisar();
}

export function useAcademia(): typeof vista {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => vista);
}
export const treinoAtivoAgora = (): TreinoAtivo | null => ativo;

/** Troca o treino em andamento (null = acabou/descartou): grava e reagenda o aviso do descanso. */
export function definirAtivo(novo: TreinoAtivo | null): void {
  const antes = ativo?.descansoAte ?? null;
  ativo = novo;
  if (novo) gravar('ativo', novo); else AsyncStorage.removeItem(k('ativo')).catch(() => {});
  if ((novo?.descansoAte ?? null) !== antes) void avisoDoDescanso(novo);
  avisar();
}

/** Só dado inválido (400) sai da fila. Sem rede, token vencido, PC antigo sem o método ou erro dele: o treino fica guardado. */
const recusado = (e: unknown) => e instanceof RpcHttpError && e.status === 400;
let rodando: Promise<boolean> | null = null;
let resumoDoPc: { id: string; resumo: ResumoDoTreino } | null = null;

/** Sobe a fila em ordem e relê a cópia. Devolve se falou com o PC. */
export function sincronizarAcademia(pairing: Pairing): Promise<boolean> {
  rodando ??= (async () => {
    await carregarAcademia();
    if (fila.length) { estado = 'sincronizando'; avisar(); }
    while (fila.length) {
      const op = fila[0];
      try {
        const r = await callRpc(pairing, op.metodo, op.params, { timeoutMs: 20000, ...(op.metodo === 'academia.apagarTreino' ? { confirmed: true } : {}) }) as { resumo?: ResumoDoTreino };
        if (op.metodo === 'academia.salvarTreino' && r.resumo) resumoDoPc = { id: String((op.params.treino as TreinoFeito).id), resumo: r.resumo };
      } catch (e) {
        if (!recusado(e)) { estado = 'sem-conexao'; avisar(); return false; }
      }
      fila = fila.slice(1);
      gravar('fila', fila); avisar();
    }
    try {
      const nova = await callRpc(pairing, 'academia.copia', {}, { timeoutMs: 20000 });
      // Entrou mudança enquanto relia: fica a cópia daqui, que já a tem; a próxima volta sobe.
      if (!fila.length) { copia = nova; gravar('copia', copia); }
      estado = 'pronto';
    } catch { estado = 'sem-conexao'; }
    avisar();
    return estado === 'pronto';
  })().finally(() => { rodando = null; });
  return rodando;
}

async function enfileirar(pairing: Pairing, metodo: MetodoAcademia, params: Record<string, unknown>): Promise<void> {
  const id = `op-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  fila = [...fila, { id, metodo, params, em: Date.now() }];
  gravar('fila', fila);
  if (copia) gravar('copia', copia);
  avisar();
  while (fila.some((o) => o.id === id) && (await sincronizarAcademia(pairing))) { /* sobe na próxima volta */ }
}

/** Salva (ou troca, se editado) um treino feito. Devolve o resumo do PC se ele estava ao alcance. */
export async function salvarTreinoFeito(pairing: Pairing, t: TreinoFeito): Promise<ResumoDoTreino | null> {
  await carregarAcademia();
  if (copia) copia = copiaComTreino(copia, t);
  resumoDoPc = null;
  await enfileirar(pairing, 'academia.salvarTreino', { treino: t });
  const veio = resumoDoPc as { id: string; resumo: ResumoDoTreino } | null;
  return veio?.id === t.id ? veio.resumo : null;
}

export async function apagarTreinoFeito(pairing: Pairing, id: string): Promise<void> {
  await carregarAcademia();
  if (copia) copia = copiaComTreino(copia, { apagar: id });
  await enfileirar(pairing, 'academia.apagarTreino', { id });
}

/** "Atualizar a ficha com as mudanças?" — vale aqui na hora e sobe pela fila. */
export async function salvarFichaNova(pairing: Pairing, treinos: Treino[]): Promise<void> {
  await carregarAcademia();
  if (copia) copia = { ...copia, treinos };
  await enfileirar(pairing, 'academia.salvarFicha', { treinos: treinos.map((t) => ({ nome: t.nome, exercicios: t.exercicios })) });
}

/** A ficha nova lida pelo PC (foto/texto) já salva lá: a cópia acompanha. */
export function trocarCopia(c: CopiaAcademia): void {
  copia = c;
  gravar('copia', c);
  avisar();
}

/** Aviso do fim do descanso (toca com o app fechado). */
async function avisoDoDescanso(a: TreinoAtivo | null): Promise<void> {
  try {
    const N = await import('expo-notifications');
    await N.cancelScheduledNotificationAsync('descanso-academia').catch(() => {});
    if (!a?.descansoAte || a.descansoAte < Date.now() + 3000) return;
    const proximo = a.exercicios.find((e) => e.series.some((s) => !s.feita));
    await N.scheduleNotificationAsync({
      identifier: 'descanso-academia',
      content: { title: 'Descanso acabou', body: proximo ? `Próxima série: ${proximo.nome}` : 'Bora para a próxima.', sound: 'default', data: { ref: 'ir:academia' } },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: new Date(a.descansoAte), channelId: 'elysium-entregas' } as never,
    });
  } catch { /* sem o módulo (prévia web) */ }
}

/** Só para testes. */
export function _zerarAcademia(): void { copia = null; ativo = null; fila = []; estado = 'pronto'; chaveCarregada = ''; avisar(); }
