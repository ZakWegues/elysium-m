import AsyncStorage from '@react-native-async-storage/async-storage';
import { blocoDoApp, resumoDasReleases, type Release } from './manualDoApp';

/**
 * 13/12 noite — o lado com efeito do manual no celular (`manualDoApp.ts` é puro, cópia do PC):
 * - histórico de versões das releases públicas do GitHub (celular e PC), guardado e renovado no
 *   máximo a cada 6 h — vale para a Ely sem o PC;
 * - estado de agora (versão, tema, modo da Ely), que também vai junto de cada pedido ao PC.
 */

const CHAVE = 'elysium_historico_app_v1';
const VALIDADE_MS = 6 * 3_600_000;
const REPOS = ['ZakWegues/elysium-m', 'ZakWegues/elysium'] as const;

let historico = '';
let buscadoEm = 0;
let buscando = false;
let carregado = false;
let estado = '';

async function releases(repo: string): Promise<Release[]> {
  const r = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=10`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return (await r.json()) as Release[];
}

/** Lê o guardado e, se velho, renova em segundo plano. */
export async function renovarHistorico(agora = Date.now()): Promise<void> {
  if (!carregado) {
    carregado = true;
    try {
      const j = JSON.parse((await AsyncStorage.getItem(CHAVE)) ?? '{}') as { texto?: string; em?: number };
      if (typeof j.texto === 'string') { historico = j.texto; buscadoEm = Number(j.em) || 0; }
    } catch { /* primeira vez */ }
  }
  if (buscando || agora - buscadoEm < VALIDADE_MS) return;
  buscando = true;
  try {
    const [cel, pc] = await Promise.all(REPOS.map(releases));
    const texto = resumoDasReleases(cel, pc);
    if (texto) {
      historico = texto;
      buscadoEm = Date.now();
      await AsyncStorage.setItem(CHAVE, JSON.stringify({ texto, em: buscadoEm }));
    }
  } catch {
    buscadoEm = agora - VALIDADE_MS + 15 * 60_000; // sem internet: tenta de novo em 15 min
  } finally { buscando = false; }
}

const ROTULO_FAMILIA: Record<string, string> = { basico: 'Básico', dark: 'Básico', glass: 'Soft Glass', stark: 'Stark' };
const ROTULO_MODO: Record<string, string> = { auto: 'Automático', celular: 'Só celular', pc: 'Só PC' };

/** Junta o estado de agora numa frase curta (também vai ao PC em cada pedido). Pura. */
export function frasesDoEstado(e: { versao: string; familia?: string | null; aparencia?: string | null; modoEly?: string | null; pcOnline?: boolean | null }): string {
  const tema = e.familia ? `${ROTULO_FAMILIA[e.familia] ?? e.familia}${(e.familia === 'basico' || e.familia === 'dark') && e.aparencia ? ` (${e.aparencia === 'auto' ? 'automático' : e.aparencia})` : ''}` : '';
  return [
    `ELYSIUM-M ${e.versao}`,
    tema ? `tema ${tema}` : '',
    e.modoEly ? `Ely: ${ROTULO_MODO[e.modoEly] ?? e.modoEly}` : '',
    e.pcOnline === true ? 'PC ligado' : e.pcOnline === false ? 'PC fora agora' : '',
  ].filter(Boolean).join(', ') + '.';
}

/** Atualiza o estado guardado (o modo e o PC vêm de quem chama). */
export async function atualizarEstado(modoEly: string, pcOnline: boolean | null): Promise<string> {
  let familia: string | null = null, aparencia: string | null = null;
  try {
    const [[, f], [, a]] = await AsyncStorage.multiGet(['elysium_color_scheme', 'elysium_aparencia']);
    familia = f; aparencia = a ?? 'auto';
  } catch { /* sem tema guardado */ }
  // Importado só aqui: no topo, o expo-application derrubava os testes que só tocam no estado.
  const versao = await import('expo-application').then((A) => A.nativeApplicationVersion ?? '?').catch(() => '?');
  estado = frasesDoEstado({ versao, familia, aparencia, modoEly, pcOnline });
  return estado;
}

/** O último estado (para mandar junto do pedido, sem esperar). */
export function estadoAgora(): string { return estado; }

/** O bloco do prompt da Ely sem o PC; vazio quando a pergunta não é do app. */
export async function blocoDoAppAqui(texto: string, modoEly: string): Promise<string> {
  await renovarHistorico().catch(() => {});
  return blocoDoApp(texto, await atualizarEstado(modoEly, false), historico);
}
