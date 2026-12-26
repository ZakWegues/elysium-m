import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Pairing } from './pairing';
import { guardarJson, lerJson } from './guardar';
import { chavePorPc } from './pcAtivo';
import { callRpc, RpcHttpError, type CopiaAcademia, type ResumoDoTreino, type Treino, type TreinoFeito } from './rpc';
import { limparPreferencias, type PreferenciasAcademia } from './academiaExtras';
import { agendarDescanso } from './sinais';
import { copiaComTreino, proximaSerie, subirVersao, versaoDe, type TreinoAtivo, type Versao } from './treinoAtivo';

/**
 * 21/12 (Etapa 3) — a Academia do celular funciona sem o PC (o dono: "quero offline no meu celular").
 *
 * - A **cópia** (por PC): ficha, ANTERIOR/recorde/descanso/guia de cada exercício e o histórico, do
 *   `academia.copia`. Abre na hora, com ou sem conexão.
 * - O **treino em andamento** é gravado aqui a cada toque (sobrevive a fechar o app) e, com o PC ao
 *   alcance, é o mesmo dos dois lados: cada mudança sobe a versão (`rev`) e a mais alta vale; se os dois
 *   mexeram sem se ver, o PC junta as séries (`vc`).
 * - A **fila**: salvar, apagar e trocar a ficha entram com a hora e já mudam a cópia; sobem quando o PC
 *   estiver ao alcance. O id do treino evita repetir (o PC troca o de mesmo id).
 */

type MetodoAcademia = 'academia.salvarTreino' | 'academia.apagarTreino' | 'academia.salvarFicha' | 'academia.preferencias';
export type OpAcademia = { id: string; metodo: MetodoAcademia; params: Record<string, unknown>; em: number };
export type EstadoSincronia = 'pronto' | 'sem-conexao' | 'sincronizando';

let copia: CopiaAcademia | null = null;
let ativo: TreinoAtivo | null = null;
let fila: OpAcademia[] = [];
let estado: EstadoSincronia = 'pronto';
let chaveCarregada = '';
/** Os que terminaram ou foram descartados aqui e o PC ainda não sabe. */
let encerrados: string[] = [];
/** A versão que o PC já tem: igual à daqui = nada novo deste lado. Fica no aparelho junto do treino. */
let revNoPc = -1;
let pareado: Pairing | null = null;
let vista: { copia: CopiaAcademia | null; ativo: TreinoAtivo | null; fila: number; estado: EstadoSincronia } = { copia, ativo, fila: 0, estado };
const ouvintes = new Set<() => void>();
const avisar = () => { vista = { copia, ativo, fila: fila.length, estado }; ouvintes.forEach((f) => f()); };

const k = (n: string) => chavePorPc(`academia-${n}`);
const gravar = (n: string, v: unknown) => { void guardarJson(k(n), v); };
const ler = <T,>(n: string, padrao: T): Promise<T> => lerJson(k(n), padrao);

/** Lê do aparelho a cópia, o treino em andamento e a fila do PC ativo (uma vez por PC). */
export async function carregarAcademia(): Promise<void> {
  const chave = k('copia');
  if (chave === chaveCarregada) return;
  chaveCarregada = chave;
  copia = await ler<CopiaAcademia | null>('copia', null);
  ativo = await ler<TreinoAtivo | null>('ativo', null);
  fila = await ler<OpAcademia[]>('fila', []);
  encerrados = await ler<string[]>('encerrados', []);
  revNoPc = await ler<number>('rev-no-pc', -1);
  avisar();
}

export function useAcademia(): typeof vista {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => vista);
}
export const treinoAtivoAgora = (): TreinoAtivo | null => ativo;

/** Troca o treino em andamento (null = acabou/descartou): grava, reagenda o aviso do descanso e conta ao PC. */
export function definirAtivo(novo: TreinoAtivo | null): void {
  const antes = ativo;
  const mesmo = antes?.id === novo?.id ? antes : null;
  ativo = novo ? subirVersao({ ...novo, rev: mesmo?.rev ?? 0, vc: mesmo?.vc }, 'c') : null;
  if (antes && antes.id !== novo?.id) { encerrados = [...encerrados, antes.id].slice(-10); gravar('encerrados', encerrados); }
  if (ativo) gravar('ativo', ativo); else AsyncStorage.removeItem(k('ativo')).catch(() => {});
  if ((novo?.descansoAte ?? null) !== (antes?.descansoAte ?? null)) void avisoDoDescanso(ativo);
  avisar();
  if (pareado) { clearTimeout(empurrao); const p = pareado; empurrao = setTimeout(() => { void sincronizarAndamento(p); }, 1200); }
}
let empurrao: ReturnType<typeof setTimeout> | undefined;

/** O que fazer com a resposta do PC sobre o treino em andamento. Pura. */
export function decidirAndamento(aqui: TreinoAtivo | null, noPc: { andamento: TreinoAtivo | null; encerrados: string[] }, revSabida: number, encerradosAqui: string[]): TreinoAtivo | null {
  const pc = noPc.andamento && !encerradosAqui.includes(noPc.andamento.id) ? noPc.andamento : null;
  if (!aqui) return pc;
  // Terminou no PC: larga, a não ser que haja algo marcado aqui que ele não viu.
  if (noPc.encerrados.includes(aqui.id)) return (aqui.rev ?? 0) > revSabida ? aqui : pc;
  return pc && pc.id === aqui.id && (pc.rev ?? 0) > (aqui.rev ?? 0) ? pc : aqui;
}

/** Conta ao PC o treino daqui e pega o de lá. Sem PC (ou com um antigo), nada muda. */
export async function sincronizarAndamento(pairing: Pairing): Promise<void> {
  pareado = pairing;
  await carregarAcademia();
  const mandado = ativo;
  // O que terminou e ainda está na fila para salvar: o PC encerra ao receber, juntando o que marcou lá.
  const encerrou = encerrados.find((id) => !fila.some((o) => o.metodo === 'academia.salvarTreino' && (o.params.treino as TreinoFeito).id === id));
  try {
    const r = await callRpc(pairing, 'academia.andamento', { de: 'celular', ...(mandado ? { treino: mandado } : {}), ...(encerrou ? { encerrou } : {}) }, { timeoutMs: 8000 });
    if (encerrou) { encerrados = encerrados.filter((x) => x !== encerrou); gravar('encerrados', encerrados); }
    if (ativo !== mandado) return; // mexeu enquanto falava: a próxima volta resolve
    const vale = decidirAndamento(ativo, r, revNoPc, [...encerrados, ...(encerrou ? [encerrou] : [])]);
    if (r.andamento) { revNoPc = r.andamento.id === (vale?.id ?? '') ? r.andamento.rev ?? 0 : -1; gravar('rev-no-pc', revNoPc); }
    if (vale === ativo) return;
    ativo = vale;
    if (ativo) gravar('ativo', ativo); else AsyncStorage.removeItem(k('ativo')).catch(() => {});
    // O descanso marcado no PC avisa por lá; aqui só sai o aviso velho.
    void avisoDoDescanso(null);
    avisar();
  } catch { /* sem o PC: segue o daqui */ }
}

/**
 * Só dado inválido (400) sai da fila. Sem rede, token vencido, PC antigo sem o método ou erro dele: o
 * treino fica guardado. As preferências num PC antigo (404) saem: ficam só aqui e não travam o resto.
 */
const recusado = (e: unknown, m: MetodoAcademia) => e instanceof RpcHttpError && (e.status === 400 || (e.status === 404 && m === 'academia.preferencias'));
let rodando: Promise<boolean> | null = null;
let resumoDoPc: { id: string; resumo: ResumoDoTreino } | null = null;

/** Sobe a fila em ordem e relê a cópia. Devolve se falou com o PC. */
export function sincronizarAcademia(pairing: Pairing): Promise<boolean> {
  rodando ??= (async () => {
    await carregarAcademia();
    const chave = chaveCarregada;
    void sincronizarAndamento(pairing);
    if (fila.length) { estado = 'sincronizando'; avisar(); }
    while (fila.length) {
      const op = fila[0];
      try {
        const r = await callRpc(pairing, op.metodo, { ...op.params, em: op.em }, { timeoutMs: 20000, ...(op.metodo === 'academia.apagarTreino' ? { confirmed: true } : {}) }) as { resumo?: ResumoDoTreino };
        if (op.metodo === 'academia.salvarTreino' && r.resumo) resumoDoPc = { id: String((op.params.treino as TreinoFeito).id), resumo: r.resumo };
      } catch (e) {
        if (!recusado(e, op.metodo)) { estado = 'sem-conexao'; avisar(); return false; }
      }
      if (chaveCarregada !== chave) return false; // trocou de PC no meio: a fila agora é outra
      fila = fila.slice(1);
      gravar('fila', fila); avisar();
    }
    try {
      const nova = await callRpc(pairing, 'academia.copia', {}, { timeoutMs: 20000 });
      // Entrou mudança enquanto relia: fica a cópia daqui, que já a tem; a próxima volta sobe.
      if (!fila.length && chaveCarregada === chave) { copia = { ...nova, preferencias: nova.preferencias ?? copia?.preferencias }; gravar('copia', copia); }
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

/**
 * Salva (ou troca, se editado) um treino feito. Devolve o resumo do PC se ele estava ao alcance.
 * `doAtivo`: o treino em andamento que terminou (o PC junta as séries que marcou sem a gente ver).
 */
export async function salvarTreinoFeito(pairing: Pairing, t: TreinoFeito, doAtivo?: TreinoAtivo): Promise<ResumoDoTreino | null> {
  await carregarAcademia();
  if (copia) copia = copiaComTreino(copia, t);
  resumoDoPc = null;
  const versao: Versao | undefined = versaoDe(doAtivo);
  await enfileirar(pairing, 'academia.salvarTreino', { treino: t, ...(versao ? { versao } : {}) });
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
  const enxuta = (ts: Treino[]) => ts.map((t) => ({ id: t.id, nome: t.nome, exercicios: t.exercicios }));
  // `base`: a ficha de antes. O PC põe só o que mudou aqui em cima da dele.
  const base = copia && enxuta(copia.treinos);
  if (copia) copia = { ...copia, treinos };
  await enfileirar(pairing, 'academia.salvarFicha', { treinos: enxuta(treinos), ...(base?.length ? { base } : {}) });
}

/** Barra, anilhas e faixas de séries: valem aqui na hora e sobem pela fila. */
export async function salvarPreferencias(pairing: Pairing, mudar: (p: PreferenciasAcademia) => PreferenciasAcademia): Promise<void> {
  await carregarAcademia();
  if (!copia) return;
  const antes = limparPreferencias(copia.preferencias), preferencias = limparPreferencias(mudar(antes));
  copia = { ...copia, preferencias };
  // Só a última vale: as que ainda esperavam saem (a `base` é a de antes da primeira delas).
  const sai = (o: OpAcademia, i: number) => o.metodo === 'academia.preferencias' && !(i === 0 && rodando);
  const base = fila.find(sai)?.params.base ?? antes;
  fila = fila.filter((o, i) => !sai(o, i));
  await enfileirar(pairing, 'academia.preferencias', { preferencias, base });
}

/** A ficha nova lida pelo PC (foto/texto) já salva lá: a cópia acompanha. */
export function trocarCopia(c: CopiaAcademia): void {
  copia = c;
  gravar('copia', c);
  avisar();
}

/** O sinal do fim do descanso (sinais.ts): o nativo toca na hora, com o app aberto ou fechado. */
async function avisoDoDescanso(a: TreinoAtivo | null): Promise<void> {
  const p = a && proximaSerie(a), proximo = p ? a.exercicios[p.ex] : undefined;
  await agendarDescanso(a?.descansoAte ?? null, proximo ? `Próxima série: ${proximo.nome}` : 'Bora para a próxima.');
}
/** Trocou o som ou a vibração no meio de um descanso. */
export function reagendarDescanso(): void { if (ativo?.descansoAte) void avisoDoDescanso(ativo); }

/** Só para testes. */
export function _zerarAcademia(): void { copia = null; ativo = null; fila = []; estado = 'pronto'; chaveCarregada = ''; encerrados = []; revNoPc = -1; pareado = null; clearTimeout(empurrao); avisar(); }
