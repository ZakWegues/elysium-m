import { espalhar, MATERIAS } from './estudoSessao';
import type { QuestaoPronta } from './geradorMatematica';
import type { CopiaEstudo, ProvaEstudo, TipoSessaoEstudo } from './rpc';

/**
 * 26/12 — o simulado por prova, em blocos com relógio. Pura e igual nos dois.
 *
 * O relógio é uma hora marcada (`fimEm`), não uma contagem: com o app fechado ou o PC dormindo ele anda
 * igual ao da parede. Pausar guarda quanto falta (`pausa`) e continuar marca outra hora. Entre um bloco e
 * outro o relógio fica parado; o tempo que sobrou passa para o seguinte.
 */

export interface Bloco { nome: string; de: number; n: number; min: number }
export interface SessaoAtiva {
  id: string; tipo: TipoSessaoEstudo; titulo: string; prova: ProvaEstudo; questoes: QuestaoPronta[];
  i: number; resp: Record<string, number | null>; inicio: number;
  /** Só no simulado: a hora em que o tempo do bloco acaba. Sem ele, corrige na hora. */
  fimEm: number | null;
  /** Sem blocos (simulado começado antes de 26/12), a prova inteira é um só. */
  blocos?: Bloco[];
  bloco?: number;
  /** Relógio parado: quanto falta, em ms. */
  pausa?: number | null;
  /** Quando o relógio voltou a andar e quanto já tinha andado. */
  desde?: number;
  usado?: number;
}

// ---------- modelos ----------

type Parte = { nome: string; qs: Record<string, number>; min: number };
export interface ModeloSimulado { id: string; prova: ProvaEstudo; nome: string; partes: Parte[] }

const LING = (port: number, lit: number, ing: number, min: number): Parte => ({ nome: 'Linguagens', qs: { port, lit, ing }, min });
const HUM = (hist: number, geo: number, filo: number, min: number): Parte => ({ nome: 'Humanas', qs: { hist, geo, filo }, min });
const NAT = (fis: number, qui: number, bio: number, min: number): Parte => ({ nome: 'Natureza', qs: { fis, qui, bio }, min });
const MAT = (mat: number, min: number): Parte => ({ nome: 'Matemática', qs: { mat }, min });
const curtos = (prova: ProvaEstudo): ModeloSimulado[] => [
  { id: 'medio', prova, nome: 'Médio', partes: [LING(6, 4, 2, 36), HUM(6, 5, 3, 42), MAT(7, 21), NAT(4, 4, 4, 36)] },
  { id: 'curto', prova, nome: 'Curto', partes: [{ nome: 'Todas as matérias', qs: { port: 2, lit: 1, ing: 1, hist: 2, geo: 2, filo: 1, mat: 2, fis: 1, qui: 1, bio: 2 }, min: 45 }] },
];

/**
 * O tamanho e o tempo da prova de verdade (Fuvest: 80 em 5 h; Enem: 90 por dia), menos a redação do 1º
 * dia do Enem. No Provão, 3 minutos por questão. A divisão em blocos é nossa, para dar para parar no meio.
 */
export const MODELOS: ModeloSimulado[] = [
  { id: 'completo', prova: 'fuvest', nome: 'Completo', partes: [LING(10, 8, 6, 90), HUM(10, 9, 5, 90), MAT(10, 38), NAT(7, 7, 8, 82)] },
  ...curtos('fuvest'),
  { id: 'dia1', prova: 'enem', nome: '1º dia', partes: [LING(24, 16, 5, 135), HUM(17, 17, 11, 135)] },
  { id: 'dia2', prova: 'enem', nome: '2º dia', partes: [NAT(15, 15, 15, 150), MAT(45, 150)] },
  ...curtos('enem'),
  { id: 'dia1', prova: 'provao', nome: '1º dia', partes: [LING(13, 5, 6, 72), NAT(8, 8, 8, 72)] },
  { id: 'dia2', prova: 'provao', nome: '2º dia', partes: [MAT(18, 54), HUM(7, 7, 10, 72)] },
  ...curtos('provao'),
];
export const modelosDe = (prova: ProvaEstudo): ModeloSimulado[] => MODELOS.filter((m) => m.prova === prova);
const quantas = (p: Parte): number => Object.values(p.qs).reduce((a, b) => a + b, 0);
export const questoesDo = (m: ModeloSimulado): number => m.partes.reduce((s, p) => s + quantas(p), 0);
export const minutosDo = (m: ModeloSimulado): number => m.partes.reduce((s, p) => s + p.min, 0);

export function montarSimulado(m: ModeloSimulado, c: CopiaEstudo, extras: QuestaoPronta[] = [], sorteio: () => number = Math.random): { questoes: QuestaoPronta[]; blocos: Bloco[] } {
  const questoes: QuestaoPronta[] = []; const blocos: Bloco[] = [];
  for (const p of m.partes) {
    const de = questoes.length;
    for (const [mat, n] of Object.entries(p.qs)) questoes.push(...espalhar(MATERIAS.find((x) => x.id === mat)!.temas.map((t) => t.id), n, c, extras, sorteio));
    blocos.push({ nome: p.nome, de, n: questoes.length - de, min: p.min });
  }
  return { questoes, blocos };
}

/** A sessão pronta para guardar, com o relógio do primeiro bloco já andando. */
export function comecarSimulado(m: ModeloSimulado, id: string, titulo: string, c: CopiaEstudo, extras: QuestaoPronta[], agora = Date.now()): SessaoAtiva {
  const { questoes, blocos } = montarSimulado(m, c, extras);
  return { id, tipo: questoesDo(m) <= 15 ? 'mini' : 'simulado', titulo, prova: m.prova, questoes, i: 0, resp: {}, inicio: agora, fimEm: agora + blocos[0]!.min * 60_000, blocos, bloco: 0, pausa: null, desde: agora, usado: 0 };
}

// ---------- relógio ----------

export const blocosDe = (s: SessaoAtiva): Bloco[] => s.blocos ?? [{ nome: s.titulo, de: 0, n: s.questoes.length, min: 0 }];
export const blocoAtual = (s: SessaoAtiva): Bloco => blocosDe(s)[s.bloco ?? 0]!;
export const andando = (s: SessaoAtiva): boolean => s.fimEm !== null && s.pausa == null;
export const parado = (s: SessaoAtiva): boolean => s.fimEm !== null && s.pausa != null;
export const restaMs = (s: SessaoAtiva, agora = Date.now()): number => s.pausa ?? Math.max(0, (s.fimEm ?? 0) - agora);
/** Quanto o relógio andou, sem as pausas. */
export const usadoMs = (s: SessaoAtiva, agora = Date.now()): number => (s.usado ?? 0) + (andando(s) ? Math.max(0, Math.min(agora, s.fimEm!) - (s.desde ?? s.inicio)) : 0);

export const pausar = (s: SessaoAtiva, agora = Date.now()): SessaoAtiva => (andando(s) ? { ...s, pausa: restaMs(s, agora), usado: usadoMs(s, agora) } : s);
export const retomar = (s: SessaoAtiva, agora = Date.now()): SessaoAtiva => (parado(s) ? { ...s, fimEm: agora + s.pausa!, desde: agora, pausa: null } : s);

/** Entrega o bloco: o que ficou em branco nele conta como erro, e o próximo espera com o relógio parado. */
export function fecharBloco(s: SessaoAtiva, agora = Date.now()): { sessao: SessaoAtiva; acabou: boolean } {
  const b = blocoAtual(s), proximo = blocosDe(s)[(s.bloco ?? 0) + 1];
  const resp = { ...s.resp };
  for (const q of s.questoes.slice(b.de, b.de + b.n)) resp[q.id] ??= null;
  const parada = { ...s, resp, usado: usadoMs(s, agora), pausa: restaMs(s, agora) };
  if (!proximo) return { sessao: parada, acabou: true };
  return { sessao: { ...parada, bloco: (s.bloco ?? 0) + 1, i: proximo.de, pausa: parada.pausa + proximo.min * 60_000 }, acabou: false };
}

/** O tempo do bloco acabou, mesmo com o app fechado: a hora em que acabou (ou null). */
export const venceuEm = (s: SessaoAtiva, agora = Date.now()): number | null => (andando(s) && s.fimEm! <= agora ? s.fimEm : null);
/** O bloco da vez ainda não foi aberto (é o intervalo, não uma pausa no meio). */
export const blocoNovo = (s: SessaoAtiva): boolean => { const b = blocoAtual(s); return parado(s) && s.i === b.de && !s.questoes.slice(b.de, b.de + b.n).some((q) => q.id in s.resp) && s.pausa! >= b.min * 60_000; };

/** "1:05:09" no relógio. */
export function relogio(ms: number): string {
  const r = Math.ceil(ms / 1000), h = Math.floor(r / 3600), dois = (n: number) => String(n).padStart(2, '0');
  return `${h ? `${h}:` : ''}${dois(Math.floor((r % 3600) / 60))}:${dois(r % 60)}`;
}
/** "2h15", "45 min". */
export function duracao(min: number): string {
  const m = Math.max(1, Math.round(min)), h = Math.floor(m / 60);
  return h ? `${h}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`;
}

/** A linha do "Continuar" no início do Estudo. */
export function ondeParou(s: SessaoAtiva, agora = Date.now()): string {
  const feitas = Object.values(s.resp).filter((x) => x != null).length;
  const conta = `${feitas} de ${s.questoes.length} respondidas`;
  if (s.fimEm === null) return conta;
  if (parado(s)) return `${conta} · relógio parado`;
  return venceuEm(s, agora) === null ? `${conta} · faltam ${duracao(restaMs(s, agora) / 60_000)}` : `${conta} · o tempo acabou`;
}
