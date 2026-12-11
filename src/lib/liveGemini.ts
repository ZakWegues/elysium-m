import { lerChaves, sistemaComMemoria } from './elySozinha';

/**
 * Voz ao vivo com o Gemini Live no celular (10/12) — conversa de verdade: ele fala por cima e ela
 * para, ela responde na hora, pesquisa no Google quando precisa. Funciona sem o PC. A sessão roda
 * no módulo nativo `AudioAoVivo` (APK 2.28.0+); sem ele, ou sem a chave do Gemini, o live antigo
 * (gravar → PC → falar) continua valendo.
 */

export type EstadoAoVivo = 'conectando' | 'ouvindo' | 'falando' | 'fim' | 'erro';
type Assinatura = { remove: () => void };
type Nativo = {
  iniciar: (chave: string, modelo: string, sistema: string, voz: string) => void;
  parar: () => void;
  mudo: (m: boolean) => void;
  addListener: (ev: 'estado' | 'fala', fn: (e: any) => void) => Assinatura;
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
  const vivos = modelos.filter((m) => m.supportedGenerationMethods?.includes('bidiGenerateContent')).map((m) => m.name.replace(/^models\//, ''));
  const versao = (n: string) => parseFloat(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] ?? '0');
  const nota = (n: string) => versao(n) * 10 + (/native-audio/.test(n) ? 2 : 0) + (/preview|exp/.test(n) ? 0 : 1);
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

export type Ouvintes = { estado: (e: EstadoAoVivo, detalhe: string) => void; fala: (quem: 'eu' | 'ely', texto: string, fim: boolean) => void };

/** Liga. Devolve a função de desligar. Lança se não deu para começar. */
export async function iniciarAoVivo(ouvintes: Ouvintes, voz = 'Kore'): Promise<() => void> {
  const n = nativo();
  const chave = (await lerChaves()).gemini;
  if (!n || !chave) throw new Error('ao vivo indisponível');
  const modelo = await modeloLive(chave);
  const subs = [
    n.addListener('estado', (e: { estado: EstadoAoVivo; detalhe: string }) => {
      if (e.estado === 'erro' && /HTTP 404|not found/i.test(e.detalhe)) modeloCache = null;
      ouvintes.estado(e.estado, e.detalhe);
    }),
    n.addListener('fala', (e: { quem: 'eu' | 'ely'; texto: string; fim: boolean }) => ouvintes.fala(e.quem, e.texto, e.fim)),
  ];
  n.iniciar(chave, modelo, await sistemaComMemoria(EXTRA), voz);
  return () => { n.parar(); subs.forEach((s) => s.remove()); };
}
