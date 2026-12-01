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

/** "16h 26°" etc. para as próximas horas (até 3), com ☔ quando chove. Pura. */
export function horasDoClima(horas: { hora: number; temp: number; chuva: boolean }[] | undefined, max = 3): string[] {
  return (horas ?? []).slice(0, max).map((h) => `${h.hora}h ${h.chuva ? '☔ ' : ''}${Math.round(h.temp)}°`);
}

export type Proximo = { em: number; texto: string; icone: 'bell' | 'repeat' | 'flag' };

/**
 * O que ainda vem hoje, com hora: lembretes, automações (rotinas) e o lembrete dos planos — em ordem,
 * só o que não passou (folga de 10 min). Pura.
 */
export function proximosDeHoje(
  painel: Pick<PainelHoje, 'lembretes' | 'rotinasHoje'> | null,
  planos: { titulo: string; emoji: string; arquivado?: boolean; lembrete?: { hora: string; dias: number[] }; itens: { feito: boolean }[] }[] | null,
  agora = Date.now(),
): Proximo[] {
  const hoje = new Date(agora);
  const lista: Proximo[] = [];
  for (const l of painel?.lembretes ?? []) if (ehHoje(l.em, agora)) lista.push({ em: l.em, texto: l.texto, icone: 'bell' });
  for (const r of painel?.rotinasHoje ?? []) lista.push({ em: r.em, texto: r.nome, icone: 'repeat' });
  for (const p of planos ?? []) {
    if (p.arquivado || !p.lembrete || !p.itens.some((i) => !i.feito)) continue;
    if (p.lembrete.dias.length && !p.lembrete.dias.includes(hoje.getDay())) continue;
    const [h, m] = p.lembrete.hora.split(':').map(Number);
    const em = new Date(hoje); em.setHours(h, m, 0, 0);
    lista.push({ em: em.getTime(), texto: `${p.emoji} ${p.titulo}`, icone: 'flag' });
  }
  return lista.filter((x) => x.em >= agora - 10 * 60_000 && ehHoje(x.em, agora)).sort((a, b) => a.em - b.em).slice(0, 6);
}
