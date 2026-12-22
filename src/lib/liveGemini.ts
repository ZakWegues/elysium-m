import { lerChaves, sistemaComMemoria } from './elySozinha';

/**
 * Voz ao vivo com o Gemini Live no celular (10/12) — conversa de verdade: ele fala por cima e ela
 * para, ela responde na hora, pesquisa no Google quando precisa. Funciona sem o PC. A sessão roda
 * no módulo nativo `AudioAoVivo` (APK 2.28.0+); sem ele, ou sem a chave do Gemini, o live antigo
 * (gravar → PC → falar) continua valendo.
 */

export type EstadoAoVivo = 'conectando' | 'ouvindo' | 'falando' | 'retomando' | 'pausado' | 'fim' | 'erro';
type Assinatura = { remove: () => void };
type Nativo = {
  iniciar: (chave: string, modelo: string, sistema: string, voz: string, modoIlha?: string) => void;
  parar: () => void;
  mudo: (m: boolean) => void;
  /** 13/12 (APK 2.29.0+): pausar sem fechar e o serviço com a ilha. */
  pausar?: (p: boolean) => void;
  addListener: (ev: 'estado' | 'fala' | 'controle', fn: (e: any) => void) => Assinatura;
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

export type Ouvintes = {
  estado: (e: EstadoAoVivo, detalhe: string) => void;
  fala: (quem: 'eu' | 'ely', texto: string, fim: boolean) => void;
  /** 13/12: ele silenciou ou pausou pela ilha. */
  controle?: (c: { mudo: boolean; pausado: boolean }) => void;
};
export type ControleAoVivo = { parar: () => void; mudo: (m: boolean) => void; pausar: ((p: boolean) => void) | null };

/** Liga. Devolve os controles. Lança se não deu para começar. */
export async function iniciarAoVivo(ouvintes: Ouvintes, voz = 'Kore', modoIlha = 'auto'): Promise<ControleAoVivo> {
  const n = nativo();
  const chave = (await lerChaves()).gemini;
  if (!n || !chave) throw new Error('ao vivo indisponível');
  const modelo = await modeloLive(chave);
  const subs = [
    n.addListener('estado', (e: { estado: EstadoAoVivo; detalhe: string }) => {
      if (e.estado === 'erro' && /404|mudou de nome|not found/i.test(e.detalhe)) modeloCache = null;
      ouvintes.estado(e.estado, e.detalhe);
      if (e.estado === 'fim' || e.estado === 'erro') subs.forEach((s) => s.remove());
    }),
    n.addListener('fala', (e: { quem: 'eu' | 'ely'; texto: string; fim: boolean }) => ouvintes.fala(e.quem, e.texto, e.fim)),
    n.addListener('controle', (e: { mudo: boolean; pausado: boolean }) => ouvintes.controle?.(e)),
  ];
  const sistema = await sistemaComMemoria(EXTRA);
  // APK antigo (sem `pausar`): o iniciar de 4 argumentos.
  if (typeof n.pausar === 'function') n.iniciar(chave, modelo, sistema, voz, modoIlha);
  else n.iniciar(chave, modelo, sistema, voz);
  return {
    parar: () => { n.parar(); subs.forEach((s) => s.remove()); },
    mudo: (m) => n.mudo(m),
    pausar: typeof n.pausar === 'function' ? (p) => n.pausar!(p) : null,
  };
}
