import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Pairing } from './pairing';
import { callRpc } from './rpc';

/**
 * 13/12 — lembrete, alarme e timer SEM o PC. "Me lembra às 18h de ligar pro banco", "me acorda às
 * 7", "timer de 10 min": a Ely do celular agenda aqui mesmo (notificação local + Hyper Island). Os
 * lembretes sobem para o PC quando ele volta (aí o espelhamento de sempre assume e o local sai).
 */

export type PedidoDeLembrete = { tipo: 'lembrete' | 'alarme' | 'timer'; quando: number; oque: string };

const NUM: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, 'três': 3, quatro: 4, cinco: 5, dez: 10, quinze: 15, vinte: 20, trinta: 30, meia: 0.5 };
const num = (s: string): number => (/^\d+$/.test(s) ? Number(s) : NUM[s] ?? NaN);
const UNIDADE = '(min|minutos?|h|hrs?|horas?|s|seg|segundos?)';
const QUANT = '(\\d+|um|uma|dois|duas|tr[eê]s|quatro|cinco|dez|quinze|vinte|trinta|meia)';
const ms = (n: number, u: string): number => (u.startsWith('h') ? n * 3600_000 : u.startsWith('s') ? n * 1000 : n * 60_000);

/** "às 18h", "as 7:30", "pras 9 da noite", "meio-dia", "amanhã às 8". Devolve o instante ou null. Pura. */
function horaAbsoluta(t: string, agora: number): { quando: number; trecho: RegExp } | null {
  // \b não enxerga "à"/"ã" como letra: a borda das palavras com acento é feita à mão.
  const amanha = /(?:^|[^a-zà-ÿ])amanh[ãa](?![a-zà-ÿ])/.test(t);
  let h: number, m = 0;
  const meio = /\b(meio[- ]dia|meia[- ]noite)\b/.exec(t);
  const re = /(?:^|[^a-zà-ÿ0-9])(?:[àa]s?|pras?|para as|l[áa] pelas|umas)\s+(\d{1,2})(?:[:h](\d{2}))?\s*(?:h|hs|horas?)?(?:\s+(?:da|de)\s+(manh[ãa]|tarde|noite|madrugada))?(?![a-zà-ÿ0-9])/;
  const r = re.exec(t);
  if (r) {
    h = Number(r[1]); m = r[2] ? Number(r[2]) : 0;
    if ((r[3] === 'tarde' || r[3] === 'noite') && h < 12) h += 12;
  } else if (meio) {
    h = meio[1].startsWith('meio') ? 12 : 0;
  } else return null;
  if (h > 23 || m > 59) return null;
  const d = new Date(agora);
  d.setSeconds(0, 0);
  d.setHours(h, m);
  if (amanha) d.setDate(d.getDate() + 1);
  else if (d.getTime() <= agora) d.setDate(d.getDate() + 1);
  return { quando: d.getTime(), trecho: r ? re : /\b(meio[- ]dia|meia[- ]noite)\b/ };
}

/** Tira do texto as palavras de comando e a hora; o resto é o "o quê". Pura. */
function oQue(original: string, padroes: RegExp[]): string {
  let s = original;
  for (const p of padroes) s = s.replace(new RegExp(p.source, 'i'), ' ');
  s = s.replace(/(^|[^a-zà-ÿ])(amanh[ãa]|hoje|por favor|pf|pfv)(?![a-zà-ÿ])/gi, '$1 ')
    .replace(/^[\s,]*(ely[,\s]+)?/i, '')
    .replace(/^\s*(de|que|pra|para|sobre)\s+/i, '')
    .replace(/\s+(de|que|pra|para)\s*$/i, '')
    .replace(/[\s,.!?]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  s = s.replace(/^(de|que|pra|para)\s+/i, '').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

/** O pedido de lembrete/alarme/timer no texto, ou null. Pura. */
export function pedeLembrete(texto: string, agora = Date.now()): PedidoDeLembrete | null {
  const t = texto.toLowerCase().trim();
  // Timer: "timer de 10 min", "cronômetro de 5 minutos", "coloca um timer de 1 hora".
  const timer = new RegExp(`\\b(timer|temporizador|cron[oô]metro)\\b(?:\\s+de)?\\s+${QUANT}\\s*${UNIDADE}\\b`).exec(t)
    ?? new RegExp(`\\b${QUANT}\\s*${UNIDADE}\\s+de\\s+(timer|temporizador)\\b`).exec(t);
  if (timer) {
    const [n, u] = timer[1].match(/timer|temporizador|cron/) ? [timer[2], timer[3]] : [timer[1], timer[2]];
    const q = num(n);
    if (!Number.isFinite(q) || q <= 0) return null;
    return { tipo: 'timer', quando: agora + ms(q, u), oque: 'Timer' };
  }

  const alarme = /\b(me acorda|me desperta|despertador|alarme)\b/.test(t);
  const lembrete = /\bme (lembra|lembre|avisa|avise)\b|\blembrete\b/.test(t);
  if (!alarme && !lembrete) return null;

  const relRe = new RegExp(`\\b(?:daqui(?:\\s+a)?|em|dentro de)\\s+${QUANT}\\s*${UNIDADE}\\b`);
  const rel = relRe.exec(t);
  let quando: number | null = null;
  const tirar: RegExp[] = [/\b(me lembra[r]?|me lembre|me avisa[r]?|me avise|cria um lembrete|coloca um lembrete|lembrete|me acorda|me desperta|coloca um despertador|despertador|coloca um alarme|alarme)\b/];
  if (rel) {
    const q = num(rel[1]);
    if (!Number.isFinite(q) || q <= 0) return null;
    quando = agora + ms(q, rel[2]);
    tirar.push(relRe);
  } else {
    const abs = horaAbsoluta(t, agora);
    if (!abs) return null;
    quando = abs.quando;
    tirar.push(abs.trecho);
  }
  const oque = oQue(texto, tirar);
  return { tipo: alarme ? 'alarme' : 'lembrete', quando, oque: oque || (alarme ? 'Hora de acordar' : 'Lembrete') };
}

/** "às 18:00", "amanhã às 07:30", "em 10 min". Pura. */
export function quandoFalado(quando: number, agora = Date.now()): string {
  const falta = quando - agora;
  if (falta < 60 * 60_000) return `em ${Math.max(1, Math.round(falta / 60_000))} min`;
  const d = new Date(quando), hoje = new Date(agora);
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const amanha = new Date(agora); amanha.setDate(amanha.getDate() + 1);
  if (d.toDateString() === hoje.toDateString()) return `às ${hora}`;
  if (d.toDateString() === amanha.toDateString()) return `amanhã às ${hora}`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${hora}`;
}

/** A frase da Ely confirmando. Pura. */
export function fraseDoLembrete(p: PedidoDeLembrete, agora = Date.now()): string {
  const q = quandoFalado(p.quando, agora);
  if (p.tipo === 'timer') return `Timer ligado: acaba ${q}. Está na ilha.`;
  if (p.tipo === 'alarme') return `Combinado, te acordo ${q}.`;
  return `Combinado: te lembro ${q}${p.oque && p.oque !== 'Lembrete' ? ` — ${p.oque.charAt(0).toLowerCase()}${p.oque.slice(1)}` : ''}.`;
}

// ── agendar (efeitos) ─────────────────────────────────────────────────────────

const CHAVE_PENDENTES = 'ely-sozinha-lembretes';
type Pendente = { id: string; text: string; dueAt: number };

/** Agenda no aparelho. Devolve false se não deu (sem permissão de notificação). */
export async function agendarLembreteLocal(p: PedidoDeLembrete): Promise<boolean> {
  const id = `local-${Date.now().toString(36)}`;
  let ok = false;
  try {
    const N = await import('expo-notifications');
    const perm = await N.getPermissionsAsync();
    if (perm.granted || (await N.requestPermissionsAsync()).granted) {
      await N.scheduleNotificationAsync({
        identifier: `lembrete-${id}`,
        content: { title: p.tipo === 'timer' ? 'Timer' : p.tipo === 'alarme' ? 'Alarme' : 'Lembrete', body: p.oque, sound: 'default', data: { tipo: 'lembrete', ref: id } },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: new Date(p.quando), channelId: 'elysium-entregas' } as never,
      });
      ok = true;
    }
  } catch { /* sem o módulo (prévia web) */ }
  try {
    const ilha = await import('./ilha');
    if (p.tipo === 'timer') {
      ilha.mostrarIlha({ id: `timer:${id}`, assunto: 'timer', titulo: 'Timer', texto: `Termina ${quandoFalado(p.quando)}`, curto: quandoFalado(p.quando).replace('em ', ''), fimEm: p.quando });
    } else {
      ilha.agendarIlha({ id: `lembrete:${id}`, assunto: 'lembrete', titulo: p.tipo === 'alarme' ? 'Alarme' : 'Lembrete', texto: p.oque.slice(0, 120), curto: '10 min', fimEm: p.quando,
        acoes: [{ chave: 'pronto', rotulo: 'Pronto' }] }, Math.max(Date.now(), p.quando - 10 * 60_000));
    }
  } catch { /* sem ilha */ }
  if (p.tipo !== 'timer') {
    const lista = await lerPendentes();
    await AsyncStorage.setItem(CHAVE_PENDENTES, JSON.stringify([...lista, { id, text: p.oque, dueAt: p.quando }].slice(-30))).catch(() => {});
  }
  return ok;
}

async function lerPendentes(): Promise<Pendente[]> {
  try { return JSON.parse((await AsyncStorage.getItem(CHAVE_PENDENTES)) ?? '[]') as Pendente[]; } catch { return []; }
}

/**
 * O PC voltou: os lembretes criados sem ele sobem (o PC passa a cuidar deles e o espelhamento
 * agenda de novo); a notificação local sai para não tocar duas vezes. Os que já passaram só saem.
 */
export async function subirLembretesLocais(pairing: Pairing): Promise<number> {
  const lista = await lerPendentes();
  if (!lista.length) return 0;
  const sobra: Pendente[] = [];
  let subiu = 0;
  for (const l of lista) {
    if (l.dueAt <= Date.now() + 30_000) continue;
    try {
      await callRpc(pairing, 'reminders.create', { text: l.text, dueAt: l.dueAt, kind: 'once' });
      subiu++;
      try { const N = await import('expo-notifications'); await N.cancelScheduledNotificationAsync(`lembrete-${l.id}`); } catch { /* já foi */ }
    } catch { sobra.push(l); }
  }
  await AsyncStorage.setItem(CHAVE_PENDENTES, JSON.stringify(sobra)).catch(() => {});
  return subiu;
}
