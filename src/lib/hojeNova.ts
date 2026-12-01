import type Feather from '@expo/vector-icons/Feather';
import type { Notado, PainelHoje } from './rpc';

/** 01/12 — os pedaços puros da Hoje repaginada (testáveis). */

/** "23° · nublado · máx 27°". Pura. */
export function climaCurto(c: NonNullable<PainelHoje['clima']>): string {
  const desc = c.descricao ? c.descricao.charAt(0).toLowerCase() + c.descricao.slice(1) : '';
  return [`${Math.round(c.temperatura)}°`, desc, `máx ${Math.round(c.max)}°`, c.chuvaHoje ? 'leve guarda-chuva' : ''].filter(Boolean).join(' · ');
}

/** O instante cai hoje (relógio do celular)? Pura. */
export function ehHoje(ms: number, agora = Date.now()): boolean {
  return new Date(ms).toDateString() === new Date(agora).toDateString();
}

export function iconeDoNotado(t: Notado['tipo']): keyof typeof Feather.glyphMap {
  return t === 'mensagem' ? 'message-circle' : t === 'plano' ? 'flag' : t === 'pc' ? 'monitor' : 'heart';
}

export const TIPOS_DE_PLANO = [
  { id: 'filmes', emoji: '🎬', rotulo: 'Filmes' },
  { id: 'series', emoji: '📺', rotulo: 'Séries' },
  { id: 'livros', emoji: '📚', rotulo: 'Livros' },
  { id: 'compras', emoji: '🛒', rotulo: 'Compras' },
  { id: 'estudo', emoji: '📝', rotulo: 'Estudo' },
  { id: 'trabalho', emoji: '💼', rotulo: 'Trabalho' },
  { id: 'geral', emoji: '✨', rotulo: 'Outro' },
] as const;
