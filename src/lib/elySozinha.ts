import { blocoDaPesquisa, pedeAtualidade, perguntaParaPesquisa } from './atualidade';
import { pesquisarNoCelular } from './pesquisaCelular';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import type { Pairing } from './pairing';
import { callRpc } from './rpc';
import { agendarLembreteLocal, fraseDoLembrete, pedeLembrete } from './lembreteLocal';
import { blocoDoAppAqui } from './conhecerOApp';

/**
 * A Ely do celular sem o PC (10/12). Na rua, com o PC desligado, o Chat responde daqui mesmo:
 * conversa, pesquisa na web (`pesquisaCelular.ts`), ler um link e anotar lembranças.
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
export type Chaves = Partial<Record<Provedor, string>>;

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
  for (const p of ['groq', 'gemini', 'openrouter'] as const) if (typeof r.chaves[p] === 'string' && r.chaves[p]) c[p] = r.chaves[p];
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
  // Relê: o que foi anotado enquanto estas subiam não pode sumir.
  const agora = JSON.parse((await AsyncStorage.getItem(CHAVE_NOVOS)) ?? '[]') as string[];
  await AsyncStorage.setItem(CHAVE_NOVOS, JSON.stringify(agora.slice(subiu)));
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

/**
 * Precisa de informação de agora (pesquisa antes de responder). Pura.
 * 20/12: sem acento antes de comparar ("última", "amanhã" nunca casavam com o `\b`), mais a regra do
 * PC para o que é recente (`atualidade.ts`), com a continuação ("não, tô falando do…").
 */
export function pedePesquisa(texto: string, anterior = ''): boolean {
  const t = texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /https?:\/\//.test(texto)
    || /\b(?:hoje|agora|amanha|ontem|resultado|jogo d[oe]|preco|quanto custa|clima|previsao|tempo em|pesquisa|procura|busca)\b/.test(t)
    || pedeAtualidade(texto, anterior);
}

/** 20/12: a data de hoje e o aviso de que a memória do modelo é velha. Pura. */
export function linhaDeHoje(agora = new Date()): string {
  const data = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `Hoje é ${data}. O que você sabe de memória é antigo: modelos de IA, produtos, versões, lançamentos e fatos novos saem o tempo todo depois disso. `
    + 'Nunca diga que algo não existe, é inventado ou "só existe na cabeça dele" só porque você não conhece; sem uma pesquisa de agora, diga que não tem a informação atualizada.';
}

const PERSONA = 'Você é a Ely, assistente pessoal do dono, em português do Brasil. Respostas curtas, de 1 a 3 frases. '
  // 22/12: cópia do JEITO_CURTO do PC (`estiloResposta.ts`).
  + 'Fale como uma amiga dele que entende das coisas, não como atendente: reaja primeiro ao que ele disse, dê a sua opinião e diga o que faria no lugar dele. '
  + 'Palavras simples, sem sigla nem termo técnico que ele não usou. A maioria das falas termina numa afirmação; pergunte só quando estiver curiosa de verdade, nunca pergunta de formulário ("qual seria a sua meta?"). '
  + 'Se ele não entendeu, explique de novo com algo do dia a dia. Se agradeceu ou se despediu, uma frase curta e carinhosa, sem oferecer ajuda. Números em algarismos. '
  + 'Agora você responde pelo celular, com o PC dele desligado ou fora de alcance: não dá para abrir nem mexer em nada no PC.';

/** A persona com as lembranças guardadas no celular (a voz ao vivo usa também). */
export async function sistemaComMemoria(extra = ''): Promise<string> {
  return montarSistema(await fatos()) + extra;
}

export function montarSistema(lembrancas: string[]): string {
  const base = `${PERSONA}\n${linhaDeHoje()}`;
  return lembrancas.length ? `${base}\nO que você sabe sobre ele:\n- ${lembrancas.slice(-20).join('\n- ')}` : base;
}

// ── provedores ───────────────────────────────────────────────────────────────
//
// 13/12 (o dono: "o celular sozinho mais rápido"): a resposta vem AOS POUCOS (SSE) e os provedores
// CORREM — o 1º sai na hora; se em 2,5 s ele não escreveu nada, o 2º sai junto, e quem escrever
// primeiro ganha (os outros são cancelados). Teto de 15 s até a 1ª palavra: nunca mais "…" eterno.

/** Lê um corpo SSE aos poucos: os `data:` completos e o resto que ainda não fechou a linha. Pura. */
export function lerSSE(buffer: string): { dados: string[]; resto: string } {
  const linhas = buffer.split(/\r?\n/);
  const resto = linhas.pop() ?? '';
  return { dados: linhas.filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).filter(Boolean), resto };
}

/** Junta falas seguidas do mesmo lado (o Gemini recusa dois "user" em sequência). Pura. */
export function juntarFalas(falas: Fala[]): Fala[] {
  const out: Fala[] = [];
  for (const f of falas) {
    const t = f.texto.trim();
    if (!t) continue;
    const ult = out[out.length - 1];
    if (ult && ult.de === f.de) ult.texto += `\n${t}`;
    else out.push({ de: f.de, texto: t });
  }
  while (out.length && out[0].de !== 'me') out.shift();
  return out;
}

/** O fetch com corpo em fluxo (expo/fetch no aparelho; o global no web e nos testes). */
let fetchDeFluxo: typeof fetch | null = null;
export function _usarFetch(f: typeof fetch | null): void { fetchDeFluxo = f; }
function fetchFluxo(): typeof fetch {
  if (fetchDeFluxo) return fetchDeFluxo;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    fetchDeFluxo = (require('expo/fetch') as { fetch: typeof fetch }).fetch;
  } catch { fetchDeFluxo = fetch; }
  return fetchDeFluxo!;
}

async function postarFluxo(url: string, corpo: unknown, headers: Record<string, string>, sinal: AbortSignal, aoDado: (j: any) => void): Promise<void> {
  const r = await fetchFluxo()(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...headers }, body: JSON.stringify(corpo), signal: sinal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const processa = (d: string) => { if (d === '[DONE]') return; try { aoDado(JSON.parse(d)); } catch { /* pedaço quebrado: ignora */ } };
  const leitor = (r.body as ReadableStream<Uint8Array> | null)?.getReader?.();
  if (!leitor) { lerSSE(`${await r.text()}\n`).dados.forEach(processa); return; }
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await leitor.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const { dados, resto } = lerSSE(buf);
    buf = resto;
    dados.forEach(processa);
  }
  lerSSE(`${buf}${dec.decode()}\n`).dados.forEach(processa);
}

type Mensagem = { role: 'system' | 'user' | 'assistant'; content: string };
export type Fonte = { titulo: string; url: string };
type Resultado = { texto: string };
/** Um provedor na corrida: escreve aos poucos em `aoTexto` (o texto inteiro até agora). */
export type Corredor = (sinal: AbortSignal, aoTexto: (t: string) => void) => Promise<Resultado>;

function corredorOpenAI(url: string, chave: string, modelo: () => Promise<string>, msgs: Mensagem[], extra: Record<string, unknown> = {}, headers: Record<string, string> = {}): Corredor {
  return async (sinal, aoTexto) => {
    let texto = '';
    await postarFluxo(url, { model: await modelo(), messages: msgs, temperature: 0.6, max_tokens: 1200, stream: true, ...extra },
      { Authorization: `Bearer ${chave}`, ...headers }, sinal, (j) => {
        const d = j?.choices?.[0]?.delta?.content;
        if (typeof d === 'string' && d) { texto += d; aoTexto(texto); }
      });
    return { texto: texto.trim() };
  };
}

// Os modelos escolhidos ficam guardados (3 dias): sem perguntar a lista a cada abertura.
const CHAVE_MODELOS = 'ely-sozinha-modelos';
const VALIDADE_MODELOS = 3 * 24 * 3600_000;
type Guardados = { gemini?: string; openrouter?: string; em?: number };
let modelos: Guardados | null = null;
async function lerModelos(): Promise<Guardados> {
  if (modelos) return modelos;
  try {
    const g = JSON.parse((await AsyncStorage.getItem(CHAVE_MODELOS)) ?? '{}') as Guardados;
    modelos = g.em && Date.now() - g.em < VALIDADE_MODELOS ? g : {};
  } catch { modelos = {}; }
  return modelos;
}
function guardarModelo(p: 'gemini' | 'openrouter', m: string | undefined): void {
  modelos = { ...(modelos ?? {}), [p]: m, em: Date.now() };
  AsyncStorage.setItem(CHAVE_MODELOS, JSON.stringify(modelos)).catch(() => {});
}

const OPENROUTER_PREFERIDOS = ['prime-intellect/intellect-4:free', 'z-ai/glm-5.3:free', 'nvidia/nemotron-3.5-lightning:free', 'google/gemma-4-26b-a4b-it:free', 'google/gemma-4-31b-it:free'];
async function modeloOpenRouter(): Promise<string> {
  const g = await lerModelos();
  if (g.openrouter) return g.openrouter;
  let m = OPENROUTER_PREFERIDOS[0];
  try {
    const r = await fetch('https://openrouter.ai/api/v1/models');
    const ids = ((await r.json())?.data ?? []).map((x: { id: string }) => x.id).filter((id: string) => id.endsWith(':free'));
    m = OPENROUTER_PREFERIDOS.find((p) => ids.includes(p)) ?? ids[0] ?? m;
  } catch { /* fica no preferido */ }
  guardarModelo('openrouter', m);
  return m;
}

/**
 * O Gemini mais novo que serve para conversar. 21/12: os novos vêm sem número ("gemini-helium") e
 * passam à frente; na mesma versão, o Lite, que responde antes e tem mais cota. Pura.
 */
export function melhorGemini(nomes: string[]): string | undefined {
  const versao = (n: string) => {
    if (/^gemini-[\d.]+-flash(-lite)?$/.test(n)) return parseFloat(n.slice(7));
    const m = /^gemini-([a-z]+)(-lite)?$/.exec(n);
    return m && !/^(pro|ultra|nano|omni|live|exp|embedding|transcribe|flash|robotics|tts|image|latest)$/.test(m[1]) ? 100 : 0;
  };
  return nomes.filter((n) => versao(n) > 0).sort((a, b) => versao(b) - versao(a) || b.length - a.length)[0];
}

/** Os modelos Flash mudam de nome; pergunta à API qual existe e guarda. */
async function modeloGemini(chave: string): Promise<string> {
  const g = await lerModelos();
  if (g.gemini) return g.gemini;
  let m = 'gemini-flash-latest';
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': chave } });
    const nomes: string[] = ((await r.json())?.models ?? []).map((x: { name: string }) => x.name.replace(/^models\//, ''));
    m = melhorGemini(nomes) ?? m;
  } catch { /* fica no -latest */ }
  guardarModelo('gemini', m);
  return m;
}

function corredorGemini(chave: string, sistema: string, historico: Fala[], texto: string, maximo = 1200): Corredor {
  return async (sinal, aoTexto) => {
    const modelo = await modeloGemini(chave);
    const contents = juntarFalas([...historico, { de: 'me', texto }]).map((f) => ({ role: f.de === 'me' ? 'user' : 'model', parts: [{ text: f.texto }] }));
    const corpo = {
      systemInstruction: { parts: [{ text: sistema }] },
      contents,
      generationConfig: { temperature: 0.6, maxOutputTokens: maximo },
    };
    let out = '';
    try {
      await postarFluxo(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:streamGenerateContent?alt=sse`, corpo, { 'x-goog-api-key': chave }, sinal, (j) => {
        const cand = j?.candidates?.[0];
        const d = (cand?.content?.parts ?? []).map((p: { text?: string; thought?: boolean }) => (p.thought ? '' : p.text ?? '')).join('');
        if (d) { out += d; aoTexto(out); }
      });
    } catch (e) {
      if (e instanceof Error && /HTTP 404/.test(e.message)) guardarModelo('gemini', undefined);
      throw e;
    }
    return { texto: out.trim() };
  };
}

/** Ordem: pesquisa → Gemini primeiro (cabe mais texto por minuto); conversa → Groq (mais rápida). Pura. */
export function ordemDosProvedores(c: Chaves, pesquisa: boolean): Provedor[] {
  const base: Provedor[] = pesquisa ? ['gemini', 'groq', 'openrouter'] : ['groq', 'gemini', 'openrouter'];
  return base.filter((p) => !!c[p]);
}

/**
 * A corrida. O 1º sai já; cada `atraso` sem nenhuma palavra (ou na hora em que um falha) sai o
 * próximo. Quem escrever primeiro ganha e os outros são cancelados. Se o vencedor cair no meio, o
 * que ele já escreveu vale. Sem nenhuma palavra até `prazo`, lança.
 */
export function correr<N extends string>(
  corredores: { nome: N; rodar: Corredor }[], aoTexto: (t: string) => void,
  o: { atraso?: number; prazo?: number; sinal?: AbortSignal } = {},
): Promise<Resultado & { nome: N }> {
  const atraso = o.atraso ?? 2500, prazoMs = o.prazo ?? 15_000;
  return new Promise((resolve, reject) => {
    let vencedor = -1, proximo = 0, vivos = 0, acabou = false;
    let ultimoErro: unknown = new Error('sem chaves');
    const ctls: AbortController[] = [];
    const parcial: string[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const prazo = setTimeout(() => { if (vencedor < 0) fim(new Error('Nenhum provedor respondeu a tempo')); }, prazoMs);
    const aoParar = () => fim(new Error('parado'));
    o.sinal?.addEventListener?.('abort', aoParar);
    function fim(erro: unknown, res?: Resultado & { nome: N }) {
      if (acabou) return;
      acabou = true;
      clearTimeout(prazo); clearTimeout(timer);
      o.sinal?.removeEventListener?.('abort', aoParar);
      ctls.forEach((c, i) => { if (!res || i !== vencedor) c.abort(); });
      if (res) resolve(res); else reject(erro);
    }
    function largar() {
      if (acabou || vencedor >= 0) return;
      if (proximo >= corredores.length) { if (vivos === 0) fim(ultimoErro); return; }
      const i = proximo++;
      const ctl = new AbortController();
      ctls[i] = ctl;
      vivos++;
      clearTimeout(timer);
      timer = setTimeout(largar, atraso);
      corredores[i].rodar(ctl.signal, (t) => {
        if (acabou) return;
        if (vencedor < 0) { vencedor = i; clearTimeout(timer); ctls.forEach((c, j) => { if (j !== i) c.abort(); }); }
        if (vencedor === i) { parcial[i] = t; aoTexto(t); }
      }).then((r) => {
        vivos--;
        if (acabou) return;
        if ((vencedor < 0 || vencedor === i) && r.texto) { vencedor = i; fim(null, { ...r, nome: corredores[i].nome }); return; }
        ultimoErro = new Error('resposta vazia');
        if (vencedor === i) fim(ultimoErro); else largar();
      }, (e) => {
        vivos--;
        if (acabou) return;
        if (vencedor === i) {
          if (parcial[i]?.trim()) fim(null, { texto: `${parcial[i].trim()} …`, nome: corredores[i].nome });
          else fim(e);
          return;
        }
        if (vencedor < 0) { ultimoErro = e; largar(); }
      });
    }
    largar();
  });
}

export type RespostaSozinha = { texto: string; fontes?: Fonte[]; provedor: Provedor | 'local' };

/**
 * Responde sem o PC. `aoTexto` recebe a resposta crescendo; `sinal` para tudo (o "Parar" do Chat).
 * Lança se nenhum provedor respondeu.
 */
export async function responderSozinha(texto: string, historico: Fala[], aoTexto: (t: string) => void = () => {}, sinal?: AbortSignal): Promise<RespostaSozinha> {
  const fato = pedeLembrar(texto);
  if (fato) {
    const novos = JSON.parse((await AsyncStorage.getItem(CHAVE_NOVOS)) ?? '[]') as string[];
    if (!novos.includes(fato)) await AsyncStorage.setItem(CHAVE_NOVOS, JSON.stringify([...novos, fato].slice(-50)));
    return { texto: 'Anotado. Passo para o PC quando ele voltar.', provedor: 'local' };
  }
  // 13/12: lembrete, alarme e timer sem o PC (lib/lembreteLocal.ts).
  const lembrete = pedeLembrete(texto);
  if (lembrete) {
    const ok = await agendarLembreteLocal(lembrete);
    return { texto: ok ? fraseDoLembrete(lembrete) : 'Não consegui agendar: o ELYSIUM está sem permissão de notificação no celular.', provedor: 'local' };
  }
  // 14/12: "bota no Hoje…" sem o PC: o plano fica no celular e sobe quando ele voltar (lib/planoLocal.ts).
  const { pedePlano, criarPlanoLocal } = await import('./planoLocal');
  if (pedePlano(texto)) {
    const frase = await criarPlanoLocal(texto, historico.filter((f) => f.de === 'me').slice(-3).map((f) => f.texto)).catch(() => null);
    if (frase) return { texto: frase, provedor: 'local' };
  }
  if (pedeOPc(texto)) return { texto: 'O PC está desligado ou fora de alcance agora, então não consigo mexer nele. Se quiser, toque em "Abrir ELYSIUM no PC" na Início, ou eu guardo o pedido para quando ele voltar.', provedor: 'local' };

  const c = await lerChaves();
  const anterior = [...historico].reverse().find((f) => f.de === 'me')?.texto ?? '';
  const pesquisa = pedePesquisa(texto, anterior);
  const achado = pesquisa && Object.keys(c).length ? await pesquisarNoCelular(perguntaParaPesquisa(texto, anterior)).catch(() => null) : null;
  if (sinal?.aborted) throw new Error('parado');
  // 13/12 noite: pergunta do app → o manual (celular primeiro), o estado e as versões.
  const sistema = montarSistema(await fatos()) + await blocoDoAppAqui(texto, modo).catch(() => '') + (pesquisa ? blocoDaPesquisa(achado?.texto ?? null) : '');
  const hist = juntarFalas(historico.slice(-8));
  const msgs: Mensagem[] = [{ role: 'system', content: sistema }, ...hist.map((f) => ({ role: f.de === 'me' ? 'user' as const : 'assistant' as const, content: f.texto })), { role: 'user', content: texto }];
  const corredores = ordemDosProvedores(c, pesquisa).map((p) => ({
    nome: p,
    rodar: p === 'gemini' ? corredorGemini(c.gemini!, sistema, hist, texto)
      : p === 'groq'
        // gpt-oss pensa antes: esforço baixo, senão os tokens acabam no raciocínio e a resposta vem vazia.
        ? corredorOpenAI('https://api.groq.com/openai/v1/chat/completions', c.groq!, async () => 'openai/gpt-oss-120b', msgs, { reasoning_effort: 'low' })
        : corredorOpenAI('https://openrouter.ai/api/v1/chat/completions', c.openrouter!, modeloOpenRouter, msgs, {}, { 'X-Title': 'ELYSIUM' }),
  }));
  try {
    const r = await correr(corredores, aoTexto, { sinal });
    return { texto: r.texto, fontes: achado?.fontes, provedor: r.nome };
  } catch (e) {
    throw new Error(fraseDoErro(e));
  }
}

/** 14/12: um pedido "cru" (sem persona, sem histórico) aos provedores do celular — o plano feito sem o PC usa. */
export async function gerarSozinha(prompt: string, sinal?: AbortSignal, maximo = 1200): Promise<string> {
  const c = await lerChaves();
  const msgs: Mensagem[] = [{ role: 'user', content: prompt }];
  const corredores = ordemDosProvedores(c, false).map((p) => ({
    nome: p,
    rodar: p === 'gemini' ? corredorGemini(c.gemini!, '', [], prompt, maximo)
      : p === 'groq' ? corredorOpenAI('https://api.groq.com/openai/v1/chat/completions', c.groq!, async () => 'openai/gpt-oss-120b', msgs, { reasoning_effort: 'low', max_tokens: maximo })
        : corredorOpenAI('https://openrouter.ai/api/v1/chat/completions', c.openrouter!, modeloOpenRouter, msgs, { max_tokens: maximo }, { 'X-Title': 'ELYSIUM' }),
  }));
  return (await correr(corredores, () => {}, { sinal, prazo: 25_000 })).texto;
}

/** O erro dos provedores em português (e nunca um TypeError, que o Chat trataria como "PC fora"). Pura. */
export function fraseDoErro(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/HTTP 40[13]/.test(m)) return 'As chaves da Ely do celular foram recusadas. Busque de novo em Ajustes → Pareamento, com o PC ligado.';
  if (/HTTP 429/.test(m)) return 'Os provedores grátis estão no limite agora. Tenta de novo em um minuto.';
  if (/a tempo/.test(m)) return 'Nenhum provedor respondeu a tempo. A internet do celular pode estar lenta.';
  if (/parado/.test(m)) return 'parado';
  if (/sem chaves/.test(m)) return 'A Ely do celular ainda não tem chaves. Busque em Ajustes → Pareamento, com o PC ligado.';
  if (e instanceof TypeError || /network|fetch/i.test(m)) return 'Sem internet no celular agora.';
  return `Não consegui responder daqui (${m.slice(0, 60)}).`;
}
