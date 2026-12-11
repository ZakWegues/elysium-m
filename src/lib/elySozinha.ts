import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import type { Pairing } from './pairing';
import { callRpc } from './rpc';

/**
 * A Ely do celular sem o PC (10/12). Na rua, com o PC desligado, o Chat responde daqui mesmo:
 * conversa, pesquisa na web (Gemini com busca do Google), ler um link e anotar lembranças.
 * Ações no PC ficam para quando ele voltar.
 *
 * Modo (Ajustes → Ely sem o PC, ou a pílula do Chat): **Automático** usa o PC quando ele responde e
 * assume quando não; **Só celular** sempre daqui; **Só PC** como antes (guarda para mandar depois).
 *
 * As chaves vêm do PC uma vez (RPC `celular.chaves`, só depois do OK nos Ajustes do PC) e ficam no
 * cofre do Android (expo-secure-store). Lembranças anotadas aqui sobem para o PC quando ele volta.
 */

export type ModoEly = 'auto' | 'celular' | 'pc';
export type Provedor = 'groq' | 'gemini' | 'openrouter';
export type Fala = { de: 'me' | 'ely'; texto: string };
export type Chaves = Partial<Record<Provedor | 'mistral', string>>;

const CHAVE_MODO = 'ely-sozinha-modo';
const CHAVE_COFRE = 'ely-sozinha-chaves';
const CHAVE_FATOS = 'ely-sozinha-fatos';
const CHAVE_NOVOS = 'ely-sozinha-fatos-novos';

// ── modo ─────────────────────────────────────────────────────────────────────

let modo: ModoEly = 'auto';
const ouvintes = new Set<() => void>();
void AsyncStorage.getItem(CHAVE_MODO).then((m) => { if (m === 'celular' || m === 'pc') { modo = m; ouvintes.forEach((f) => f()); } }).catch(() => {});

export function modoEly(): ModoEly { return modo; }
export function definirModoEly(m: ModoEly): void {
  modo = m;
  ouvintes.forEach((f) => f());
  AsyncStorage.setItem(CHAVE_MODO, m).catch(() => {});
}
export function useModoEly(): ModoEly {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => modo);
}

/** Vai pela Ely do celular? `online` null = ainda não sei (no Automático, tenta o PC). Pura. */
export function respondeSozinha(m: ModoEly, online: boolean | null, temChaves: boolean): boolean {
  if (!temChaves || m === 'pc') return false;
  return m === 'celular' || online === false;
}

export const ROTULO_MODO: Record<ModoEly, string> = { auto: 'Automático', celular: 'Só celular', pc: 'Só PC' };
export function proximoModo(m: ModoEly): ModoEly { return m === 'auto' ? 'celular' : m === 'celular' ? 'pc' : 'auto'; }

// ── chaves ───────────────────────────────────────────────────────────────────

let chavesEmMemoria: Chaves | null = null;
export async function lerChaves(): Promise<Chaves> {
  if (chavesEmMemoria) return chavesEmMemoria;
  try { chavesEmMemoria = JSON.parse((await SecureStore.getItemAsync(CHAVE_COFRE)) ?? '{}') as Chaves; } catch { chavesEmMemoria = {}; }
  return chavesEmMemoria;
}
export async function temChaves(): Promise<boolean> {
  const c = await lerChaves();
  return !!(c.groq || c.gemini || c.openrouter);
}

/** Busca no PC (precisa do OK nos Ajustes do PC). Devolve quais provedores vieram. */
export async function buscarChavesDoPc(pairing: Pairing): Promise<string[]> {
  const r = await callRpc(pairing, 'celular.chaves', {});
  const c: Chaves = {};
  for (const p of ['groq', 'gemini', 'openrouter', 'mistral'] as const) if (typeof r.chaves[p] === 'string' && r.chaves[p]) c[p] = r.chaves[p];
  await SecureStore.setItemAsync(CHAVE_COFRE, JSON.stringify(c));
  chavesEmMemoria = c;
  return Object.keys(c);
}

export async function esquecerChaves(): Promise<void> {
  chavesEmMemoria = {};
  await SecureStore.deleteItemAsync(CHAVE_COFRE);
}

// ── memória ──────────────────────────────────────────────────────────────────

/** Guarda a cópia das lembranças do PC (chamado quando o PC está on-line). */
export async function copiarMemoriaDoPc(pairing: Pairing): Promise<void> {
  const r = await callRpc(pairing, 'memory.list', {});
  await AsyncStorage.setItem(CHAVE_FATOS, JSON.stringify(r.facts.map((f) => f.text)));
}

async function fatos(): Promise<string[]> {
  try {
    const base = JSON.parse((await AsyncStorage.getItem(CHAVE_FATOS)) ?? '[]') as string[];
    const novos = JSON.parse((await AsyncStorage.getItem(CHAVE_NOVOS)) ?? '[]') as string[];
    return [...base, ...novos];
  } catch { return []; }
}

/** "lembra que eu…", "anota que…" → o fato. Pura. */
export function pedeLembrar(texto: string): string | null {
  const m = /^(?:ely[,\s]+)?(?:lembra(?:-se)?|anota|guarda|grava)\s+(?:que|isso:?)\s+(.{4,200})$/i.exec(texto.trim().replace(/[.!]+$/, ''));
  return m ? m[1].trim() : null;
}

/** As que foram anotadas sem o PC sobem quando ele volta (sem duplicar: o PC ignora repetidas). */
export async function subirLembrancas(pairing: Pairing): Promise<number> {
  const novos = JSON.parse((await AsyncStorage.getItem(CHAVE_NOVOS)) ?? '[]') as string[];
  let subiu = 0;
  for (const t of novos) {
    try { await callRpc(pairing, 'memory.add', { text: t }); subiu++; } catch { break; }
  }
  await AsyncStorage.setItem(CHAVE_NOVOS, JSON.stringify(novos.slice(subiu)));
  return subiu;
}

// ── o que dá para fazer sem o PC ─────────────────────────────────────────────

/** Ações que só o PC faz. Pura. */
export function pedeOPc(texto: string): boolean {
  const t = texto.toLowerCase();
  return /\b(?:abre|abrir|fecha|fechar|desliga|reinicia|suspende|bloqueia|minimiza|maximiza)\b.*\b(?:pc|computador|programa|janela|chrome|spotify|discord|steam|vscode|navegador|jogo)\b/.test(t)
    || /\bno (?:pc|computador)\b/.test(t)
    || /\b(?:print|captura) da tela\b/.test(t);
}

/** Precisa de informação de agora (vai ao Gemini com a busca do Google). Pura. */
export function pedePesquisa(texto: string): boolean {
  return /https?:\/\//.test(texto)
    || /\b(?:hoje|agora|amanh[ãa]|ontem|atual|últim[oa]s?|not[íi]cias?|resultado|placar|jogo d[oe]|pre[çc]o|quanto custa|cota[çc][ãa]o|clima|previs[ãa]o|tempo em|lan[çc]ou|lan[çc]amento|saiu|estreia|pesquisa|procura|busca)\b/i.test(texto);
}

const PERSONA = 'Você é a Ely, assistente pessoal do dono, em português do Brasil. Respostas curtas, diretas e calorosas, sem enrolar. '
  + 'Agora você responde pelo celular, com o PC dele desligado ou fora de alcance: não dá para abrir nem mexer em nada no PC.';

/** A persona com as lembranças guardadas no celular (a voz ao vivo usa também). */
export async function sistemaComMemoria(extra = ''): Promise<string> {
  return montarSistema(await fatos()) + extra;
}

export function montarSistema(lembrancas: string[]): string {
  return lembrancas.length ? `${PERSONA}\nO que você sabe sobre ele:\n- ${lembrancas.slice(-20).join('\n- ')}` : PERSONA;
}

// ── provedores ───────────────────────────────────────────────────────────────

const PRAZO_MS = 25_000;
async function postar(url: string, corpo: unknown, headers: Record<string, string>): Promise<any> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), PRAZO_MS);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(corpo), signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

type Mensagem = { role: 'system' | 'user' | 'assistant'; content: string };

async function groq(chave: string, msgs: Mensagem[]): Promise<string> {
  const j = await postar('https://api.groq.com/openai/v1/chat/completions', { model: 'openai/gpt-oss-120b', messages: msgs, temperature: 0.6, max_tokens: 700 }, { Authorization: `Bearer ${chave}` });
  return String(j?.choices?.[0]?.message?.content ?? '').trim();
}

const OPENROUTER_PREFERIDOS = ['nvidia/nemotron-3.5-lightning:free', 'meta/muse-ember-1.1:free', 'google/gemma-4-26b-a4b-it:free', 'google/gemma-4-31b-it:free'];
let modeloOpenRouter: string | null = null;
async function openrouter(chave: string, msgs: Mensagem[]): Promise<string> {
  if (!modeloOpenRouter) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/models');
      const ids = ((await r.json())?.data ?? []).map((m: { id: string }) => m.id).filter((id: string) => id.endsWith(':free'));
      modeloOpenRouter = OPENROUTER_PREFERIDOS.find((p) => ids.includes(p)) ?? ids[0] ?? OPENROUTER_PREFERIDOS[0];
    } catch { modeloOpenRouter = OPENROUTER_PREFERIDOS[0]; }
  }
  const j = await postar('https://openrouter.ai/api/v1/chat/completions', { model: modeloOpenRouter, messages: msgs, temperature: 0.6, max_tokens: 700 }, { Authorization: `Bearer ${chave}`, 'X-Title': 'ELYSIUM' });
  return String(j?.choices?.[0]?.message?.content ?? '').trim();
}

/** Os modelos Flash mudam de nome; pergunta à API qual existe e guarda. */
let modeloGemini: string | null = null;
async function escolherGemini(chave: string): Promise<string> {
  if (modeloGemini) return modeloGemini;
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': chave } });
    const nomes: string[] = ((await r.json())?.models ?? []).map((m: { name: string }) => m.name.replace(/^models\//, ''));
    const flash = nomes.filter((n) => /^gemini-[\d.]+-flash(?:-lite)?$/.test(n)).sort((a, b) => parseFloat(b.slice(7)) - parseFloat(a.slice(7)) || a.length - b.length);
    modeloGemini = flash[0] ?? 'gemini-flash-latest';
  } catch { modeloGemini = 'gemini-flash-latest'; }
  return modeloGemini;
}

export type Fonte = { titulo: string; url: string };
async function gemini(chave: string, sistema: string, historico: Fala[], texto: string, buscar: boolean): Promise<{ texto: string; fontes: Fonte[] }> {
  const modelo = await escolherGemini(chave);
  const contents = [...historico, { de: 'me' as const, texto }].map((f) => ({ role: f.de === 'me' ? 'user' : 'model', parts: [{ text: f.texto }] }));
  const corpo = {
    systemInstruction: { parts: [{ text: sistema }] },
    contents,
    ...(buscar ? { tools: [{ google_search: {} }, { url_context: {} }] } : {}),
    generationConfig: { temperature: 0.6, maxOutputTokens: 900 },
  };
  let j: any;
  try {
    j = await postar(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, corpo, { 'x-goog-api-key': chave });
  } catch (e) {
    if (e instanceof Error && /HTTP 404/.test(e.message)) modeloGemini = null;
    throw e;
  }
  const cand = j?.candidates?.[0];
  const out = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('').trim();
  const fontes: Fonte[] = (cand?.groundingMetadata?.groundingChunks ?? [])
    .map((c: { web?: { title?: string; uri?: string } }) => ({ titulo: c.web?.title ?? '', url: c.web?.uri ?? '' }))
    .filter((f: Fonte) => f.url).slice(0, 4);
  return { texto: out, fontes };
}

/** Ordem: pesquisa → Gemini com busca primeiro; conversa → Groq (mais rápida). Pura. */
export function ordemDosProvedores(c: Chaves, pesquisa: boolean): Provedor[] {
  const base: Provedor[] = pesquisa ? ['gemini', 'groq', 'openrouter'] : ['groq', 'gemini', 'openrouter'];
  return base.filter((p) => !!c[p]);
}

export type RespostaSozinha = { texto: string; fontes?: Fonte[]; provedor: Provedor | 'local' };

/** Responde sem o PC. Lança se nenhum provedor respondeu. */
export async function responderSozinha(texto: string, historico: Fala[]): Promise<RespostaSozinha> {
  const fato = pedeLembrar(texto);
  if (fato) {
    const novos = JSON.parse((await AsyncStorage.getItem(CHAVE_NOVOS)) ?? '[]') as string[];
    if (!novos.includes(fato)) await AsyncStorage.setItem(CHAVE_NOVOS, JSON.stringify([...novos, fato].slice(-50)));
    return { texto: 'Anotado. Passo para o PC quando ele voltar.', provedor: 'local' };
  }
  if (pedeOPc(texto)) return { texto: 'O PC está desligado ou fora de alcance agora, então não consigo mexer nele. Se quiser, toque em "Ligar o PC" na Início, ou eu guardo o pedido para quando ele voltar.', provedor: 'local' };

  const c = await lerChaves();
  const pesquisa = pedePesquisa(texto);
  const sistema = montarSistema(await fatos());
  const hist = historico.slice(-8);
  const msgs: Mensagem[] = [{ role: 'system', content: sistema }, ...hist.map((f) => ({ role: f.de === 'me' ? 'user' as const : 'assistant' as const, content: f.texto })), { role: 'user', content: texto }];
  let ultimoErro: unknown = new Error('sem chaves');
  for (const p of ordemDosProvedores(c, pesquisa)) {
    try {
      if (p === 'gemini') {
        const r = await gemini(c.gemini!, sistema, hist, texto, pesquisa);
        if (r.texto) return { texto: r.texto, fontes: r.fontes.length ? r.fontes : undefined, provedor: p };
      } else {
        const t = p === 'groq' ? await groq(c.groq!, msgs) : await openrouter(c.openrouter!, msgs);
        if (t) return { texto: t, provedor: p };
      }
    } catch (e) { ultimoErro = e; }
  }
  throw ultimoErro instanceof Error ? ultimoErro : new Error(String(ultimoErro));
}
