import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Pairing } from './pairing';
import { chavePorPc } from './pcAtivo';
import { callRpc } from './rpc';
import { climaGuardado, lerPrevisao, urlDaCidade, urlDaPrevisao, comLugar, limparLugar, limparLugares, mesmoLugar, type Clima, type Lugar, type RespostaTempo } from './tempo';

/**
 * 22/12: o clima do celular sem depender do PC (o dono abriu a página com o ELYSIUM do PC fechado e
 * só leu "Confira o PC"). Pergunta ao PC, que junta a medição das estações; sem resposta, consulta a
 * Open-Meteo daqui mesmo com a posição da cidade guardada. A última leitura fica no aparelho.
 */

const HORAS_DA_COPIA = 12;
const chave = () => chavePorPc('clima-ultimo');
const chaveLugares = () => chavePorPc('clima-lugares');

/** O lugar de agora e os salvos. `pendente`: mudou aqui e o PC ainda não sabe (com os `tirados`). */
export type Lugares = { atual: Lugar | null; salvos: Lugar[]; pendente?: boolean; tirados?: Lugar[] };
/** O que impediu: falta saber a cidade ou não houve internet. */
export class SemClima extends Error { constructor(readonly motivo: 'sem-cidade' | 'sem-rede') { super(motivo); } }

const ler = async <T,>(k: string): Promise<T | null> => { try { return JSON.parse((await AsyncStorage.getItem(k)) ?? 'null') as T | null; } catch { return null; } };
const gravar = (k: string, v: unknown) => AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {});

/** A última leitura guardada, para abrir na hora. */
export async function climaDoAparelho(): Promise<Clima | null> {
  return climaGuardado(await ler<Clima>(chave()), new Date(), HORAS_DA_COPIA);
}

async function buscar<T>(url: string): Promise<T> {
  const corte = new AbortController();
  const t = setTimeout(() => corte.abort(), 8000);
  try {
    const r = await fetch(url, { signal: corte.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json() as T;
  } finally { clearTimeout(t); }
}

/** Quem mostra o clima (a Hoje) troca o número na hora em que ele muda. */
const ouvintes = new Set<(c: Clima) => void>();
export function aoMudarClima(f: (c: Clima) => void): () => void { ouvintes.add(f); return () => { ouvintes.delete(f); }; }
async function guardar(c: Clima): Promise<void> {
  await gravar(chave(), c);
  ouvintes.forEach((f) => f(c));
}

/** Os bairros e cidades com esse nome, para ele escolher o certo. */
export async function procurarCidade(nome: string): Promise<Lugar[]> {
  const j = await buscar<{ results?: { name: string; latitude: number; longitude: number; admin1?: string; admin2?: string; country?: string }[] }>(urlDaCidade(nome.trim()));
  // Bairro vem com a cidade junto ("São Paulo, Brasil"), sem repetir o nome.
  const daqui = (c: { country?: string }) => (c.country === 'Brasil' ? 0 : 1);
  return (j.results ?? []).sort((a, b) => daqui(a) - daqui(b)).slice(0, 5).map((c) => ({ cidade: c.name, lat: c.latitude, lon: c.longitude, regiao: [...new Set([c.admin2, c.admin1, c.country])].filter((x) => x && x !== c.name).join(', ') }));
}

// ── os lugares ──────────────────────────────────────────────────────────────────

export async function lugaresSalvos(): Promise<Lugares> {
  const l = await ler<Lugares>(chaveLugares());
  return { atual: limparLugar(l?.atual), salvos: limparLugares(l?.salvos), ...(l?.pendente ? { pendente: true, tirados: limparLugares(l.tirados) } : {}) };
}

const comPrazo = <T,>(p: Promise<T>, ms: number): Promise<T | null> => Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);

/** Conta ao PC a troca feita aqui. `false` = ele não soube (desligado ou versão antiga) e fica para depois. */
async function contarAoPc(pairing: Pairing, l: Lugares, timeoutMs: number): Promise<boolean> {
  const r = await comPrazo(callRpc(pairing, 'clima.lugares.guardar', { atual: l.atual, salvos: l.salvos, tirados: l.tirados ?? [] }, { timeoutMs }), timeoutMs);
  if (!r) return false;
  // Trocou de novo enquanto isto viajava? Então a troca mais nova continua esperando.
  if (JSON.stringify(await lugaresSalvos()) === JSON.stringify(l)) await gravar(chaveLugares(), { atual: limparLugar(r.atual), salvos: limparLugares(r.salvos) });
  return true;
}

/** Os lugares do PC, a não ser que haja uma troca daqui esperando. */
export async function lerLugares(pairing: Pairing | null, timeoutMs = 5000): Promise<Lugares> {
  const daqui = await lugaresSalvos();
  if (!pairing || daqui.pendente) return daqui;
  const r = await comPrazo(callRpc(pairing, 'clima.lugares', {}, { timeoutMs }), timeoutMs);
  if (!r || (await lugaresSalvos()).pendente) return lugaresSalvos();
  const l: Lugares = { atual: limparLugar(r.atual), salvos: limparLugares(r.salvos) };
  await gravar(chaveLugares(), l);
  return l;
}

/** Usa este lugar (e deixa salvo). A leitura guardada era de outro lugar: sai. */
export async function usarLugar(l: Lugar): Promise<Lugares> {
  const a = await lugaresSalvos();
  const novo: Lugares = { atual: l, salvos: comLugar(a.salvos, l), pendente: true, tirados: (a.tirados ?? []).filter((x) => !mesmoLugar(x, l)) };
  await gravar(chaveLugares(), novo);
  await AsyncStorage.removeItem(chave()).catch(() => {});
  return novo;
}

export async function tirarLugar(l: Lugar): Promise<Lugares> {
  const a = await lugaresSalvos();
  const novo: Lugares = { atual: a.atual, salvos: a.salvos.filter((x) => !mesmoLugar(x, l)), pendente: true, tirados: [...(a.tirados ?? []), l] };
  await gravar(chaveLugares(), novo);
  return novo;
}

// ── a leitura ───────────────────────────────────────────────────────────────────

/** Direto da internet, sem o PC. */
export async function climaDireto(): Promise<Clima> {
  const l = (await lugaresSalvos()).atual;
  if (!l) throw new SemClima('sem-cidade');
  try {
    const c = { ...lerPrevisao(await buscar<RespostaTempo>(urlDaPrevisao(l.lat, l.lon)), l.cidade, new Date()), lat: l.lat, lon: l.lon };
    await guardar(c);
    return c;
  } catch { throw new SemClima('sem-rede'); }
}

async function doPc(pairing: Pairing, timeoutMs: number): Promise<Clima | null> {
  // O prazo vale para o pedido inteiro: com o PC desligado, o `callRpc` ainda tentaria outro caminho.
  const c = await comPrazo(callRpc(pairing, 'weather.now', {}, { timeoutMs }), timeoutMs);
  return c && typeof c.temperatura === 'number' ? { ...c, em: c.em ?? Date.now() } : null;
}

/** O clima de agora: o PC primeiro, a consulta direta depois. Sem nenhum dos dois, lança `SemClima`. */
export async function lerClima(pairing: Pairing | null, timeoutMs = 5000): Promise<Clima> {
  const l = await lugaresSalvos();
  const c = pairing && (!l.pendente || await contarAoPc(pairing, l, timeoutMs)) ? await doPc(pairing, timeoutMs) : null;
  const agora = await lugaresSalvos();
  // Trocou de lugar no meio do caminho: esta resposta é do lugar antigo.
  if (!c || agora.pendente) return climaDireto();
  if (typeof c.lat === 'number' && typeof c.lon === 'number') {
    const atual: Lugar = { cidade: c.cidade, lat: c.lat, lon: c.lon };
    if (!agora.atual || !mesmoLugar(agora.atual, atual)) await gravar(chaveLugares(), { atual, salvos: comLugar(agora.salvos, atual) });
  }
  await guardar(c);
  return c;
}
