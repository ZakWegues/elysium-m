import { abrirAlvo, lerAlvo } from './abrirNoCelular';
import { lerChaves, sistemaComMemoria } from './elySozinha';
import type { Pairing } from './pairing';
import { callRpc } from './rpc';

/**
 * Voz ao vivo com o Gemini Live no celular (10/12) — conversa de verdade: ele fala por cima e ela
 * para, ela responde na hora, pesquisa no Google quando precisa. Funciona sem o PC. A sessão roda
 * no módulo nativo `AudioAoVivo` (APK 2.28.0+); sem ele, ou sem a chave do Gemini, o live antigo
 * (gravar → PC → falar) continua valendo.
 *
 * 22/12: com o PC ao alcance, ela também mexe nele (digitar, abrir, volume, lista…): as ferramentas
 * são as do ao vivo do PC e rodam lá, com as mesmas confirmações. Sem o PC, conversa e pesquisa.
 */

export type EstadoAoVivo = 'conectando' | 'ouvindo' | 'falando' | 'retomando' | 'pausado' | 'fim' | 'erro';
type Assinatura = { remove: () => void };
type Nativo = {
  iniciar: (chave: string, modelo: string, sistema: string, voz: string, modoIlha?: string, ferramentas?: string, nome?: string) => void;
  parar: () => void;
  mudo: (m: boolean) => void;
  /** 13/12: pausar sem fechar. */
  pausar: (p: boolean) => void;
  /** 22/12 (APK 2.31.0+). */
  mandar: (json: string) => boolean;
  addListener: (ev: 'estado' | 'fala' | 'controle' | 'pedido', fn: (e: any) => void) => Assinatura;
};

let modulo: Nativo | null | undefined;
function nativo(): Nativo | null {
  if (modulo === undefined) {
    try {
      const { requireOptionalNativeModule } = require('expo-modules-core') as typeof import('expo-modules-core');
      modulo = requireOptionalNativeModule<Nativo>('AudioAoVivo');
    } catch { modulo = null; }
  }
  return modulo ?? null;
}

export async function aoVivoDisponivel(): Promise<boolean> {
  return !!nativo() && !!(await lerChaves()).gemini;
}

/** O modelo Live mais novo da lista (os que falam `bidiGenerateContent`), preferindo o de áudio nativo. Pura. */
export function escolherModeloLive(modelos: { name: string; supportedGenerationMethods?: string[] }[]): string | null {
  const vivos = modelos.filter((m) => m.supportedGenerationMethods?.includes('bidiGenerateContent')).map((m) => m.name.replace(/^models\//, '')).filter((n) => !/translat/.test(n));
  const versao = (n: string) => parseFloat(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] ?? '0');
  const nota = (n: string) => versao(n) * 10 + (/native-audio/.test(n) ? 2 : 0) + (/^gemini-live-\d/.test(n) ? 1000 : 0) + (/preview|exp/.test(n) ? 0 : 1);
  return vivos.sort((a, b) => nota(b) - nota(a))[0] ?? null;
}

let modeloCache: string | null = null;
async function modeloLive(chave: string): Promise<string> {
  if (modeloCache) return modeloCache;
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': chave } });
  const m = escolherModeloLive((await r.json())?.models ?? []);
  if (!m) throw new Error('a chave do Gemini não tem modelo ao vivo');
  modeloCache = m;
  return m;
}

const EXTRA = '\nVocê está numa conversa por voz ao vivo: frases curtas e naturais, sem listas nem markdown. Se ele pedir algo atual, pesquise.';

const SEM_PC = '\nO PC dele está fora do alcance agora. Se ele pedir algo do PC, diga isso em uma frase e siga a conversa.';
const NO_CELULAR = '\nEle fala com você pelo celular; as ferramentas mexem no PC dele, que está ligado e ao alcance.';

type Chamada = { id?: string; name: string; args?: Record<string, unknown> };
type RodarNoPc = {
  ferramenta: (nome: string, args: Record<string, unknown>, ouvido: string) => Promise<{ resultado: string; pergunta?: boolean; abrir?: unknown }>;
  resposta: (ouvido: string) => Promise<string | null>;
  mandar: (json: string) => void;
  abrir: (alvo: unknown) => void;
  fazendo: (nome: string | null) => void;
  /** O Lume: toda fala dele vai ao PC, que sabe se há uma licença esperando. */
  sempre?: boolean;
};

/**
 * As ferramentas durante a conversa. Quem confirma ("Confirma? Diga sim.") é a FALA dele, nunca o
 * modelo: depois de uma pergunta, a próxima fala vai ao PC; se o modelo pedir a mesma coisa junto,
 * ele recebe o resultado dessa resposta em vez de rodar de novo. Pura (o PC e a sessão vêm de fora).
 */
export function criarFerramentasDoAoVivo(pc: RodarNoPc) {
  let ouvido = '';
  let esperandoSim = false;
  let sim: Promise<string | null> | null = null;
  const mandarRespostas = (cs: Chamada[], textos: string[]) =>
    pc.mandar(JSON.stringify({ toolResponse: { functionResponses: cs.map((c, i) => ({ id: c.id, name: c.name, response: { result: textos[i] } })) } }));
  return {
    async falou(texto: string): Promise<void> {
      ouvido = texto;
      if (!esperandoSim && !pc.sempre) return;
      esperandoSim = false;
      const minha = pc.resposta(texto).catch(() => null);
      sim = minha;
      const r = await minha;
      // O modelo já levou este resultado como resposta da ferramenta.
      if (sim !== minha) return;
      sim = null;
      if (r) pc.mandar(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: `[resultado no PC: ${r}] Conte em uma frase curta.` }] }], turnComplete: true } }));
    },
    async pediu(cs: Chamada[]): Promise<void> {
      if (sim) {
        const minha = sim;
        sim = null;
        const r = await minha;
        if (r) { mandarRespostas(cs, cs.map(() => r)); return; }
      }
      pc.fazendo(cs[0]?.name ?? null);
      const textos = await Promise.all(cs.map(async (c) => {
        try {
          const r = await pc.ferramenta(c.name, c.args ?? {}, ouvido);
          if (r.pergunta) esperandoSim = true;
          if (r.abrir) pc.abrir(r.abrir);
          return r.resultado;
        } catch (e) { return `Não consegui: ${e instanceof Error ? e.message : 'o PC não respondeu'}`; }
      }));
      pc.fazendo(null);
      mandarRespostas(cs, textos);
    },
  };
}

export type Ouvintes = {
  estado: (e: EstadoAoVivo, detalhe: string) => void;
  fala: (quem: 'eu' | 'ely', texto: string, fim: boolean) => void;
  /** 13/12: ele silenciou ou pausou pela ilha. */
  controle?: (c: { mudo: boolean; pausado: boolean }) => void;
  /** 22/12: o que ela está fazendo no PC agora (o nome da ferramenta) ou null. */
  fazendo?: (nome: string | null) => void;
};
export type ControleAoVivo = { parar: () => void; mudo: (m: boolean) => void; pausar: (p: boolean) => void; /** Um texto dele ou um aviso do programa. */ mandar: (texto: string) => void; /** Uma imagem da tela (JPEG em base64). */ imagem: (jpg: string) => void };
/** A conversa com o Lume, em vez da Ely. */
export type ComOLume = {
  /** Ele também mexe nos apps deste celular. */
  celular: boolean;
  /** Faz aqui; null = não é coisa de tela daqui, vai para o PC. */
  noCelular: (pedido: string, ouvido: string) => Promise<string | null>;
  /** Uma tarefa começou. */
  fez: () => void;
};
/** Uma sessão por vez: começar outra encerra a que estava (o microfone é um só). */
let encerrarAntiga: (() => void) | null = null;

/** Liga. Devolve os controles. Lança se não deu para começar. */
export async function iniciarAoVivo(pairing: Pairing, ouvintes: Ouvintes, voz = 'Kore', modoIlha = 'auto', lume?: ComOLume): Promise<ControleAoVivo> {
  const n = nativo();
  const chave = (await lerChaves()).gemini;
  if (!n || !chave) throw new Error('ao vivo indisponível');
  const [modelo, doPc] = await Promise.all([
    modeloLive(chave),
    callRpc(pairing, 'aoVivo.instrucoes', lume ? { lume: true, celular: lume.celular } : {}, { timeoutMs: 3500 }).catch(() => null),
  ]);
  if (lume && !doPc) throw new Error('Não consegui falar com o PC agora.');
  encerrarAntiga?.();
  const ferramentas = criarFerramentasDoAoVivo({
    ferramenta: async (nome, args, ouvido) => {
      const daqui = lume && nome === 'lume_fazer' && args.onde === 'celular' ? await lume.noCelular(String(args.pedido ?? ''), ouvido) : null;
      const r = daqui !== null ? { resultado: daqui } : await callRpc(pairing, 'aoVivo.ferramenta', { nome, args, ouvido }, { timeoutMs: 45_000 });
      if (nome === 'lume_fazer') lume?.fez();
      return r;
    },
    sempre: !!lume,
    resposta: async (ouvido) => (await callRpc(pairing, 'aoVivo.resposta', { ouvido }, { timeoutMs: 45_000 })).resultado,
    mandar: (json) => { n.mandar(json); },
    abrir: (a) => { const alvo = lerAlvo(a); if (alvo) void abrirAlvo(alvo); },
    fazendo: (nome) => ouvintes.fazendo?.(nome),
  });
  const subs = [
    n.addListener('estado', (e: { estado: EstadoAoVivo; detalhe: string }) => {
      if (e.estado === 'erro' && /404|mudou de nome|not found/i.test(e.detalhe)) modeloCache = null;
      ouvintes.estado(e.estado, e.detalhe);
      if (e.estado === 'fim' || e.estado === 'erro') { subs.forEach((s) => s.remove()); if (encerrarAntiga === encerrar) encerrarAntiga = null; }
    }),
    n.addListener('fala', (e: { quem: 'eu' | 'ely'; texto: string; fim: boolean }) => {
      ouvintes.fala(e.quem, e.texto, e.fim);
      if (e.quem === 'eu' && e.fim && e.texto.trim()) void ferramentas.falou(e.texto.trim());
    }),
    n.addListener('pedido', (e: { pedidos: string }) => { void ferramentas.pediu(JSON.parse(e.pedidos) as Chamada[]); }),
    n.addListener('controle', (e: { mudo: boolean; pausado: boolean }) => ouvintes.controle?.(e)),
  ];
  const encerrar = () => { subs.forEach((s) => s.remove()); ouvintes.estado('fim', ''); };
  encerrarAntiga = encerrar;
  const sistema = doPc ? doPc.sistema + (lume ? '' : NO_CELULAR) : await sistemaComMemoria(EXTRA + SEM_PC);
  n.iniciar(chave, modelo, sistema, voz, modoIlha, doPc ? JSON.stringify(doPc.ferramentas) : '', lume ? 'Lume' : 'Ely');
  return {
    parar: () => { subs.forEach((s) => s.remove()); if (encerrarAntiga === encerrar) { encerrarAntiga = null; n.parar(); } },
    mandar: (texto) => { n.mandar(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: texto }] }], turnComplete: true } })); },
    imagem: (jpg) => { n.mandar(JSON.stringify({ realtimeInput: { video: { data: jpg, mimeType: 'image/jpeg' } } })); },
    mudo: (m) => n.mudo(m),
    pausar: (p) => n.pausar(p),
  };
}
