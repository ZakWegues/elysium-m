import type { CopiaAcademia, Exercicio, GuiaExercicio, Treino } from './rpc';
import { ehComposto, naSemanaLeve, norm, SEMANA_LEVE_MS } from './treinoAtivo';

/**
 * 21/12 — três ajudas da Academia, puras e iguais no celular e no PC (scripts/copiar-do-celular.mjs):
 * editar a ficha na tela, séries por músculo na semana e a conta das anilhas.
 */

/** O que é da academia dele: barra e anilhas, e a faixa-alvo de séries por músculo. */
export type PreferenciasAcademia = {
  placas: number[];
  /** A barra de cada exercício (0 = máquina, sem barra). Sem entrada: 20 kg. */
  barras: Record<string, number>;
  alvos: Record<string, [number, number]>;
  /** 26/12: quando começou a semana leve (vale 7 dias) e quando ele disse "agora não". */
  leve?: number;
  leveNao?: number;
};
export const PLACAS = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
export const PREFERENCIAS_PADRAO: PreferenciasAcademia = { placas: [20, 15, 10, 5, 2.5, 1.25], barras: {}, alvos: {} };

/** O que veio de fora vira preferências válidas. Pura. */
export function limparPreferencias(x: unknown): PreferenciasAcademia {
  const o = (x ?? {}) as Record<string, unknown>;
  const placas = Array.isArray(o.placas) ? PLACAS.filter((p) => (o.placas as unknown[]).includes(p)) : [];
  const barras: Record<string, number> = {};
  for (const [n, v] of Object.entries((o.barras ?? {}) as object).slice(0, 80)) if (typeof v === 'number' && v >= 0 && v <= 60) barras[n.slice(0, 80)] = v;
  const alvos: Record<string, [number, number]> = {};
  for (const [m, v] of Object.entries((o.alvos ?? {}) as object).slice(0, 20)) {
    const [a, b] = Array.isArray(v) ? v.map((n) => Math.round(Number(n))) : [];
    if (a! >= 0 && b! <= 40 && a! <= b! && b! > 0) alvos[m.slice(0, 40)] = [a!, b!];
  }
  const ms = (k: 'leve' | 'leveNao') => (typeof o[k] === 'number' && o[k] > 0 && o[k] < 8.64e15 ? { [k]: o[k] } : {});
  return { placas: placas.length ? placas : PREFERENCIAS_PADRAO.placas, barras, alvos, ...ms('leve'), ...ms('leveNao') };
}

// ── biblioteca ──────────────────────────────────────────────────────────────

/** O exercício do catálogo, com os apelidos que as fichas usam. */
export type ExercicioDaBiblioteca = GuiaExercicio & { apelidos: string[] };

/** O do catálogo pelo nome da ficha ("Supino Sentado (Máquina)"): o apelido mais longo que cabe no nome. Pura. */
export function acharNaBiblioteca<E extends { apelidos: string[] }>(lista: readonly E[], nome: string): E | null {
  const palavras = new Set(norm(nome).split(' '));
  let melhor: { e: E; n: number } | null = null;
  for (const e of lista) for (const a of e.apelidos) if ((!melhor || a.length > melhor.n) && a.split(' ').every((p) => palavras.has(p))) melhor = { e, n: a.length };
  return melhor?.e ?? null;
}

/** O guia (músculos, passo a passo) de um exercício, na ficha ou não. Pura. */
export function guiaDe(copia: CopiaAcademia | null, nome: string): GuiaExercicio | null {
  return copia?.exercicios[nome]?.guia ?? acharNaBiblioteca(copia?.biblioteca ?? [], nome);
}

export type OpcaoDeExercicio = { nome: string; guia: GuiaExercicio | null; meu: boolean };

/**
 * O que dá para pôr na ficha: primeiro os que ele já faz (com o nome que ele usa, para o ANTERIOR
 * continuar), depois o resto do catálogo. Procura por nome, apelido ou músculo. Pura.
 */
export function opcoesDeExercicio(copia: CopiaAcademia | null, texto = '', musculo = '', fora: readonly string[] = []): OpcaoDeExercicio[] {
  const meus = new Map<string, string>();
  for (const e of [...(copia?.treinos ?? []), ...(copia?.historico ?? [])].flatMap((t) => t.exercicios as { nome: string }[])) if (!meus.has(norm(e.nome))) meus.set(norm(e.nome), e.nome);
  const lista: OpcaoDeExercicio[] = [...meus.values()].map((nome) => { const guia = guiaDe(copia, nome); return { nome, guia, meu: true }; });
  const ja = new Set(lista.map((o) => o.guia?.id));
  for (const { apelidos: _a, ...guia } of copia?.biblioteca ?? []) if (!ja.has(guia.id)) lista.push({ nome: guia.nome, guia, meu: false });
  const apelidos = new Map((copia?.biblioteca ?? []).map((e) => [e.id, e.apelidos.join(' ')]));
  const ps = norm(texto).split(' ').filter(Boolean), tirar = new Set(fora.map(norm));
  const principal = (o: OpcaoDeExercicio) => o.guia?.primarios[0] ?? '';
  return lista
    .filter((o) => !tirar.has(norm(o.nome)) && (!musculo || musculoCurto(principal(o)) === musculo)
      && ps.every((p) => norm([o.nome, apelidos.get(o.guia?.id ?? '') ?? '', ...(o.guia?.primarios ?? [])].join(' ')).includes(p)))
    .sort((a, b) => Number(b.meu) - Number(a.meu) || ordemDo(principal(a)) - ordemDo(principal(b)) || a.nome.localeCompare(b.nome));
}
/** Os músculos principais do catálogo, na ordem do corpo (os filtros da biblioteca). Pura. */
export const musculosDaBiblioteca = (copia: CopiaAcademia | null): string[] => [...new Set((copia?.biblioteca ?? []).map((e) => musculoCurto(e.primarios[0] ?? '')))].filter(Boolean).sort((a, b) => ordemDo(a) - ordemDo(b));

/** O músculo principal do exercício, como nos filtros da biblioteca ('' = não sabe). Pura. */
export const musculoDe = (copia: CopiaAcademia | null, nome: string): string => { const m = musculoCurto(guiaDe(copia, nome)?.primarios[0] ?? ''); return musculosDaBiblioteca(copia).includes(m) ? m : ''; };

// ── editar a ficha ──────────────────────────────────────────────────────────

const novoIdDaFicha = () => Array.from({ length: 10 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
export const FAIXAS_DE_REPS = ['4–6', '6–8', '8–10', '8–12', '10–12', '12–15', '15–20'];
export const DESCANSOS = [45, 60, 90, 120, 150, 180, 240];

export function moverNaLista<X>(xs: readonly X[], de: number, para: number): X[] {
  const r = [...xs];
  const [x] = r.splice(de, 1);
  if (x !== undefined) r.splice(Math.max(0, Math.min(r.length, para)), 0, x);
  return r;
}

const noTreino = (ts: Treino[], id: string, f: (t: Treino) => Treino) => ts.map((t) => (t.id === id ? f(t) : t));
export const moverNaFicha = (ts: Treino[], id: string, de: number, para: number) => noTreino(ts, id, (t) => ({ ...t, exercicios: moverNaLista(t.exercicios, de, para) }));
export const tirarDaFicha = (ts: Treino[], id: string, i: number) => noTreino(ts, id, (t) => ({ ...t, exercicios: t.exercicios.filter((_, k) => k !== i) }));

/** Muda séries, repetições, descanso… dentro do que o PC aceita. Pura. */
export function mudarNaFicha(ts: Treino[], id: string, i: number, campos: Partial<Exercicio>): Treino[] {
  return noTreino(ts, id, (t) => ({ ...t, exercicios: t.exercicios.map((e, k) => {
    if (k !== i) return e;
    const n = { ...e, ...campos };
    n.series = Math.max(1, Math.min(10, Math.round(n.series)));
    n.aquecimento = Math.max(0, Math.min(5, Math.round(n.aquecimento)));
    n.reps = (n.reps.trim() || e.reps).replace(/\s*-\s*/g, '–').slice(0, 12);
    if (n.descanso !== undefined) n.descanso = Math.max(15, Math.min(600, Math.round(n.descanso)));
    return n;
  }) }));
}

/** Põe no fim (nome da biblioteca ou digitado), com o padrão de composto ou isolador. Pura. */
export function porNaFicha(ts: Treino[], id: string, nome: string): Treino[] {
  const n = nome.trim().slice(0, 80);
  if (!n) return ts;
  // Já está em outro treino: vem com as séries de lá.
  const ja = ts.flatMap((t) => t.exercicios).find((e) => norm(e.nome) === norm(n));
  const composto = ehComposto(n);
  const novo: Exercicio = ja ? { ...ja } : { nome: n, tipo: composto ? 'composto' : 'isolador', aquecimento: composto ? 2 : 0, series: 3, reps: composto ? '8–10' : '10–12', descanso: composto ? 120 : 90 };
  return noTreino(ts, id, (t) => (t.exercicios.length >= 30 ? t : { ...t, exercicios: [...t.exercicios, novo] }));
}

/** Troca o exercício no lugar: séries, repetições e descanso ficam; a carga era do outro. Pura. */
export function trocarNaFicha(ts: Treino[], id: string, i: number, nome: string): Treino[] {
  const n = nome.trim().slice(0, 80);
  if (!n) return ts;
  return noTreino(ts, id, (t) => ({ ...t, exercicios: t.exercicios.map((e, k) => { if (k !== i) return e; const { carga: _c, obs: _o, ...resto } = e; return { ...resto, nome: n, tipo: ehComposto(n) ? 'composto' : 'isolador' }; }) }));
}

const nomeLivre = (ts: Treino[], base: string) => { let n = base, k = 2; while (ts.some((t) => norm(t.nome) === norm(n))) n = `${base} ${k++}`; return n.slice(0, 40); };
/** Treino novo, vazio, no fim ("Treino C"). Devolve a ficha e o id dele. Pura (fora o id). */
export function treinoNovo(ts: Treino[], id = novoIdDaFicha()): { treinos: Treino[]; id: string } {
  const letra = 'ABCDEFGHIJKLMN'[ts.length] ?? String(ts.length + 1);
  return { id, treinos: [...ts, { id, nome: nomeLivre(ts, `Treino ${letra}`), exercicios: [], ordem: ts.length }] };
}
export function duplicarTreino(ts: Treino[], de: string, id = novoIdDaFicha()): { treinos: Treino[]; id: string } {
  const i = ts.findIndex((t) => t.id === de);
  if (i < 0) return { treinos: ts, id: de };
  const t = ts[i]!, r = [...ts];
  r.splice(i + 1, 0, { ...t, id, nome: nomeLivre(ts, `${t.nome.slice(0, 32)} cópia`), exercicios: t.exercicios.map((e) => ({ ...e })) });
  return { id, treinos: r.map((x, k) => ({ ...x, ordem: k })) };
}
export const renomearTreino = (ts: Treino[], id: string, nome: string) => noTreino(ts, id, (t) => ({ ...t, nome: nome.trim().slice(0, 40) || t.nome }));
export const apagarDaFicha = (ts: Treino[], id: string) => ts.filter((t) => t.id !== id).map((x, k) => ({ ...x, ordem: k }));

/** O motivo de não dar para salvar, em português; null = pode. Pura. */
export function problemaDaFicha(ts: Treino[]): string | null {
  if (!ts.length) return 'A ficha precisa de pelo menos um treino.';
  const vazio = ts.find((t) => !t.exercicios.length);
  if (vazio) return `${vazio.nome} está sem exercícios.`;
  const nomes = ts.map((t) => norm(t.nome));
  const igual = ts.find((_, i) => nomes.indexOf(nomes[i]!) !== i);
  return igual ? `Há dois treinos com o nome ${igual.nome}.` : null;
}

/** "2 aquec. + 3 × 8–10 · 1:30". Pura. */
export function resumoDoExercicio(e: Exercicio): string {
  const d = e.descanso;
  return `${e.aquecimento ? `${e.aquecimento} aquec. + ` : ''}${e.series} × ${e.reps}${d ? ` · ${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}` : ''}`;
}

// ── séries por músculo ──────────────────────────────────────────────────────

/** "costas (dorsais)" → "costas"; "posteriores da coxa" → "posteriores". */
export const musculoCurto = (m: string) => m.replace(/\s*\(.*\)$/, '').replace(/ da coxa$/, '');
const ORDEM_DO_CORPO = ['peito', 'costas', 'ombros', 'bíceps', 'tríceps', 'antebraço', 'trapézio', 'abdômen', 'lombar', 'quadríceps', 'posteriores', 'glúteos', 'adutores', 'panturrilhas'];
const ordemDo = (m: string) => { const i = ORDEM_DO_CORPO.indexOf(musculoCurto(m)); return i < 0 ? 99 : i; };
const PEQUENOS = new Set(['antebraço', 'trapézio', 'abdômen', 'lombar', 'adutores', 'panturrilhas']);
/** A faixa comum para crescer: 10 a 20 séries por semana (os pequenos já trabalham junto dos grandes). */
export const alvoPadrao = (m: string): [number, number] => (PEQUENOS.has(m) ? [4, 12] : [10, 20]);

export type SeriesDoMusculo = { musculo: string; series: number; alvo: [number, number]; falta: number; estado: 'abaixo' | 'na faixa' | 'acima' };

/** Principal conta 1, secundário conta meia. */
function somar(contas: Map<string, number>, g: GuiaExercicio | null, n: number) {
  if (!g || !n) return;
  for (const m of g.primarios) contas.set(musculoCurto(m), (contas.get(musculoCurto(m)) ?? 0) + n);
  for (const m of g.secundarios) contas.set(musculoCurto(m), (contas.get(musculoCurto(m)) ?? 0) + n / 2);
}

function comAlvo(contas: Map<string, number>, mostrar: Set<string>, p: PreferenciasAcademia | undefined): SeriesDoMusculo[] {
  return [...mostrar].sort((a, b) => ordemDo(a) - ordemDo(b)).map((musculo) => {
    const series = contas.get(musculo) ?? 0, alvo = p?.alvos[musculo] ?? alvoPadrao(musculo);
    return { musculo, series, alvo, falta: Math.max(0, alvo[0] - series), estado: series < alvo[0] ? 'abaixo' : series > alvo[1] ? 'acima' : 'na faixa' };
  });
}

const doTreino = (ts: Treino[], copia: CopiaAcademia | null) => new Set(ts.flatMap((t) => t.exercicios.flatMap((e) => (guiaDe(copia, e.nome)?.primarios ?? []).map(musculoCurto))));

/** Segunda-feira, 0 h, da semana de `agora`. Pura. */
export function inicioDaSemana(agora: number): number {
  const d = new Date(agora); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** As séries válidas desta semana por músculo (aquecimento não conta) e quanto falta para a faixa. Pura. */
export function seriesDaSemana(copia: CopiaAcademia | null, agora: number): SeriesDoMusculo[] {
  if (!copia) return [];
  const de = inicioDaSemana(agora), contas = new Map<string, number>();
  const mostrar = doTreino(copia.treinos, copia);
  for (const h of copia.historico) {
    if (h.inicio < de || h.inicio > agora) continue;
    for (const e of h.exercicios) {
      const g = guiaDe(copia, e.nome);
      somar(contas, g, e.series.filter((s) => s.tipo !== 'aquecimento').length);
      g?.primarios.forEach((m) => mostrar.add(musculoCurto(m)));
    }
  }
  return comAlvo(contas, mostrar, copia.preferencias);
}

/** O que a ficha rende numa semana, fazendo cada treino uma vez. Pura. */
export function seriesDaFicha(ts: Treino[], copia: CopiaAcademia | null): SeriesDoMusculo[] {
  const contas = new Map<string, number>();
  for (const e of ts.flatMap((t) => t.exercicios)) somar(contas, guiaDe(copia, e.nome), e.series);
  return comAlvo(contas, doTreino(ts, copia), copia?.preferencias);
}

/** "Faltam 4 de costas e 2,5 de ombros". Pura. */
export function fraseDoQueFalta(xs: SeriesDoMusculo[]): string {
  const f = xs.filter((x) => x.falta > 0).sort((a, b) => b.falta - a.falta);
  if (!f.length) return xs.length ? 'Todos os músculos na faixa' : '';
  if (f.length > 3) return `Faltam séries em ${f.length} músculos`;
  const t = f.map((x) => `${String(x.falta).replace('.', ',')} de ${x.musculo}`);
  return `${f[0]!.falta === 1 && f.length === 1 ? 'Falta' : 'Faltam'} ${t.length > 1 ? `${t.slice(0, -1).join(', ')} e ${t.at(-1)}` : t[0]}`;
}

// ── semana leve e o mês ─────────────────────────────────────────────────────

/** A força da melhor série (peso e repetições numa conta só). */
const forca = (e: { series: { tipo?: string; kg?: number; reps: number }[] }) => Math.max(0, ...e.series.filter((s) => s.tipo !== 'aquecimento' && s.kg).map((s) => s.kg! * (1 + s.reps / 30)));

/** Os exercícios da ficha que não melhoram há 3 treinos (contando depois da última semana leve). Pura. */
export function exerciciosParados(copia: CopiaAcademia, agora: number): string[] {
  const de = Math.max(agora - 56 * 86400_000, (copia.preferencias?.leve ?? -SEMANA_LEVE_MS) + SEMANA_LEVE_MS);
  const treinos = copia.historico.filter((h) => h.inicio >= de && h.inicio <= agora).sort((a, b) => b.inicio - a.inicio);
  const nomes = [...new Map(copia.treinos.flatMap((t) => t.exercicios).map((e) => [norm(e.nome), e.nome])).values()];
  return nomes.filter((nome) => {
    const f = treinos.flatMap((h) => h.exercicios.filter((e) => norm(e.nome) === norm(nome)).slice(0, 1)).map(forca).filter(Boolean);
    return f.length >= 4 && Math.max(...f.slice(0, 3)) <= f[3]!;
  });
}

/** Dois ou mais parados: sugere a semana leve, com o porquê em uma linha. null = não precisa. Pura. */
export function sugerirSemanaLeve(copia: CopiaAcademia | null, agora: number): string | null {
  if (!copia || naSemanaLeve(copia.preferencias, agora) || agora - (copia.preferencias?.leveNao ?? 0) < 14 * 86400_000) return null;
  const p = exerciciosParados(copia, agora);
  if (p.length < 2) return null;
  return `${p.length === 2 ? `${p[0]} e ${p[1]}` : `${p.length} exercícios`} não sobem há 3 treinos: uma semana com 60% do peso ajuda a voltar a subir.`;
}

/** Começa hoje; se já treinou hoje, amanhã. O começo é à meia-noite, para o celular e o PC contarem os mesmos dias. Pura. */
export function comecarSemanaLeve(copia: CopiaAcademia, agora: number): number {
  const d = new Date(agora); d.setHours(0, 0, 0, 0);
  return copia.historico.some((h) => h.inicio >= d.getTime()) ? d.setDate(d.getDate() + 1) : d.getTime();
}
/** Tocou sem querer: dá para desfazer enquanto não treinou nela (depois, os pesos leves virariam "a última vez"). Pura. */
export const daParaDesfazerLeve = (copia: CopiaAcademia): boolean => !copia.historico.some((h) => naSemanaLeve(copia.preferencias, h.inicio));
/** A linha da semana leve que está valendo (ou que começa amanhã). Pura. */
export function fraseDaSemanaLeve(p: PreferenciasAcademia | undefined, agora: number): string | null {
  if (!p?.leve || agora >= p.leve + SEMANA_LEVE_MS) return null;
  if (agora < p.leve) return 'A semana leve começa amanhã, com 60% do peso.';
  return `Semana leve até ${new Date(p.leve + SEMANA_LEVE_MS - 1).toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')}. Os pesos já vêm com 60%.`;
}

export type ResumoDoMes = { mes: string; treinos: number; volume: number; /** O mês passado até o mesmo dia; null = não dá para saber. */ antes: number | null; recordes: { exercicio: string; kg: number; antes: number }[] };
/** Os recordes e o volume do mês. null = nenhum treino neste mês. Pura. */
export function resumoDoMes(copia: CopiaAcademia | null, agora: number): ResumoDoMes | null {
  const d = new Date(agora), de = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), passado = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
  const h = copia?.historico ?? [], meus = h.filter((t) => t.inicio >= de && t.inicio <= agora);
  if (!copia || !meus.length) return null;
  const soma = (xs: typeof h) => xs.reduce((s, t) => s + t.volume, 0), maior = (xs: typeof h, n: string) => Math.max(0, ...xs.flatMap((t) => t.exercicios.filter((e) => norm(e.nome) === n)).flatMap((e) => e.series.filter((s) => s.tipo !== 'aquecimento').map((s) => s.kg ?? 0)));
  const ate = Math.min(de, passado + (agora - de)), doPassado = h.filter((t) => t.inicio >= passado && t.inicio < ate), velhos = h.filter((t) => t.inicio < de);
  const nomes = new Map(meus.flatMap((t) => t.exercicios).map((e) => [norm(e.nome), e.nome]));
  const recordes = [...nomes].map(([n, exercicio]) => ({ exercicio, kg: maior(meus, n), antes: maior(velhos, n) }))
    .filter((r) => r.antes > 0 && r.kg > r.antes && r.kg >= (copia.exercicios[r.exercicio]?.recorde ?? 0)).sort((a, b) => b.kg / b.antes - a.kg / a.antes);
  // O histórico guardado pode não chegar ao começo do mês passado: aí a comparação enganaria.
  const chega = h.some((t) => t.inicio < passado + 5 * 86400_000);
  const mes = d.toLocaleDateString('pt-BR', { month: 'long' });
  return { mes: mes[0]!.toUpperCase() + mes.slice(1), treinos: meus.length, volume: soma(meus), antes: chega && doPassado.length ? soma(doPassado) : null, recordes };
}

/** "12% a mais que no mês passado até aqui". Pura. */
export function fraseDoMes(r: ResumoDoMes): string | null {
  if (!r.antes) return null;
  const p = Math.round((r.volume / r.antes - 1) * 100);
  return p ? `${Math.abs(p)}% a ${p > 0 ? 'mais' : 'menos'} que no mês passado até aqui` : 'Igual ao mês passado até aqui';
}

// ── anilhas ─────────────────────────────────────────────────────────────────

/** A cor (a das anilhas de verdade) e a altura de cada uma no desenho. */
export const VISUAL_DA_ANILHA: Record<number, [string, number]> = {
  25: ['#C94A45', 104], 20: ['#3F72C4', 98], 15: ['#D9A93A', 86], 10: ['#3E9A67', 74], 5: ['#D8D8D8', 58], 2.5: ['#5A5F6B', 48], 2: ['#5B7DB8', 44], 1.25: ['#8C919C', 40], 1: ['#5FA57F', 36], 0.5: ['#BFC3CC', 32],
};

export type Montagem = {
  /** As anilhas de cada lado, da maior para a menor, do peso que dá para montar. */
  lado: number[];
  total: number;
  exato: boolean;
  /** Os pesos possíveis mais próximos (null = não há). */
  abaixo: number | null;
  acima: number | null;
};

/** Monta a barra: anilhas de cada lado (o menor número delas) ou, se não dá o peso exato, os vizinhos. Pura. */
export function montarAnilhas(peso: number, barra: number, placas: readonly number[]): Montagem {
  const Q = 4; // conta em 0,25 kg
  const ps = [...placas].filter((p) => p > 0).sort((a, b) => b - a).map((p) => Math.round(p * Q));
  const alvo = Math.max(0, ((peso - barra) / 2) * Q);
  const teto = Math.ceil(alvo) + (ps[0] ?? 0);
  const n = new Array<number>(teto + 1).fill(Infinity), veio = new Array<number>(teto + 1).fill(0);
  n[0] = 0;
  for (let i = 1; i <= teto; i++) for (const p of ps) if (p <= i && n[i - p]! + 1 < n[i]!) { n[i] = n[i - p]! + 1; veio[i] = p; }
  const total = (i: number) => barra + (i * 2) / Q;
  let ab = Math.floor(alvo); while (ab > 0 && !Number.isFinite(n[ab]!)) ab--;
  let ac = Math.ceil(alvo); while (ac <= teto && !Number.isFinite(n[ac]!)) ac++;
  const exato = peso >= barra && ab === alvo;
  const usar = exato || ac > teto || alvo - ab <= ac - alvo ? ab : ac;
  const lado: number[] = [];
  for (let i = usar; i > 0; i -= veio[i]!) lado.push(veio[i]! / Q);
  return { lado: lado.sort((a, b) => b - a), total: total(usar), exato, abaixo: exato || peso < barra ? null : total(ab), acima: exato ? null : ac <= teto ? total(ac) : null };
}

/** Tem anilha para pôr? Halter, cabo e esteira não. Pura. */
export const usaAnilhas = (nome: string): boolean => !/halter|cabo|polia|corda|esteira|bicicleta|peso do corpo/.test(norm(nome));
/** A barra do exercício: a que ele escolheu; senão 20 kg, ou nenhuma se for máquina. Pura. */
export const barraDe = (p: PreferenciasAcademia | undefined, nome: string): number => p?.barras[nome] ?? (/maquina|leg ?press|hack|sentado|cadeira|mesa|articulad/.test(norm(nome)) ? 0 : 20);
