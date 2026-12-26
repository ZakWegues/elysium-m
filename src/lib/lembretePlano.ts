import { diagTela, erroCurto } from './telaDiag';
import { guardarJson, lerJson } from './guardar';
import type { Plano } from './rpc';

/**
 * 16/12 — o lembrete do plano toca no celular mesmo sem internet. "Xbox · todo dia às 19h": o
 * celular agenda a notificação repetida (por dia da semana) a partir da cópia do Hoje e refaz quando
 * a cópia muda (o próximo item muda quando ele marca). O PC, avisado no `planos.listar`, para de
 * mandar o push desse lembrete — e a entrega que ainda chega pela fila não aparece de novo.
 */

export type LembreteAgendado = { id: string; plano: string; hora: string; dias: number[]; titulo: string; corpo: string };
const CHAVE = 'lembretes-de-plano';

/** Os lembretes que os planos pedem agora (um por dia da semana; sem dias = todo dia). Pura. */
export function lembretesDosPlanos(planos: Plano[]): LembreteAgendado[] {
  return planos.flatMap((p) => {
    const prox = p.itens.find((i) => !i.feito);
    if (p.arquivado || p.pendente || !p.lembrete || !prox || !/^\d{1,2}:\d{2}$/.test(p.lembrete.hora)) return [];
    const base = { plano: p.id, hora: p.lembrete.hora, titulo: `${p.emoji} ${p.titulo}`, corpo: `Próximo: ${prox.titulo}` };
    const dias = p.lembrete.dias?.length ? p.lembrete.dias : [];
    return dias.length ? dias.map((d) => ({ ...base, id: `plano-${p.id}-${d}`, dias: [d] })) : [{ ...base, id: `plano-${p.id}-todo`, dias: [] }];
  });
}

/** A entrega do lembrete do plano que o PC ainda mandou já tocou aqui? (mesmo plano, até 5 min da hora). Pura. */
export function jaTocouAqui(agendados: LembreteAgendado[], ref: string | undefined, agora: number): boolean {
  if (!ref?.startsWith('plano:')) return false;
  const id = ref.slice(6);
  const d = new Date(agora);
  return agendados.some((l) => {
    if (l.plano !== id || (l.dias.length && !l.dias.includes(d.getDay()))) return false;
    const [h, m] = l.hora.split(':').map(Number);
    const hora = new Date(agora); hora.setHours(h, m, 0, 0);
    return Math.abs(agora - hora.getTime()) <= 5 * 60_000;
  });
}

export async function lembretesAgendados(): Promise<LembreteAgendado[]> {
  return lerJson<LembreteAgendado[]>(CHAVE, []);
}

const chaveDe = (l: LembreteAgendado) => `${l.id}|${l.hora}|${l.corpo}|${l.titulo}`;

/** Agenda o que mudou e cancela o que saiu. Sem o módulo de notificação (prévia web), nada fica marcado. */
export async function agendarLembretesDosPlanos(planos: Plano[]): Promise<void> {
  const { notificacoesAtivas } = await import('./notificacoes');
  const querendo = (await notificacoesAtivas()) ? lembretesDosPlanos(planos) : [];
  const antes = await lembretesAgendados();
  const novas = new Set(querendo.map(chaveDe));
  const velhas = new Set(antes.map(chaveDe));
  // Só entra na lista o que o Android aceitou: o que falhou é tentado de novo na próxima volta.
  const marcados: LembreteAgendado[] = [];
  try {
    const N = await import('expo-notifications');
    for (const l of antes) if (!novas.has(chaveDe(l))) await N.cancelScheduledNotificationAsync(l.id).catch(() => {});
    for (const l of querendo) {
      if (velhas.has(chaveDe(l))) { marcados.push(l); continue; }
      const [hour, minute] = l.hora.split(':').map(Number);
      const trigger = l.dias.length
        ? { type: N.SchedulableTriggerInputTypes.WEEKLY, weekday: l.dias[0] + 1, hour, minute, channelId: 'elysium-entregas' }
        : { type: N.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'elysium-entregas' };
      await N.scheduleNotificationAsync({
        identifier: l.id,
        content: { title: l.titulo, body: l.corpo, sound: 'default', data: { tipo: 'lembrete', ref: `plano:${l.plano}` } },
        trigger: trigger as never,
      }).then(() => { marcados.push(l); }).catch((e) => diagTela(`lembrete do plano ${l.id}: ${erroCurto(e)}`));
    }
  } catch { /* sem o módulo */ }
  await guardarJson(CHAVE, marcados);
}
