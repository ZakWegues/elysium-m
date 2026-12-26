import type { CopiaAcademia, Exercicio, SerieFeita, TipoSerie, Treino, TreinoDoHistorico, TreinoFeito } from './rpc';

/**
 * 21/12 (Etapa 3) — o treino em andamento no celular, estilo Hevy, sem depender do PC: as regras puras
 * (montar pela ficha, ANTERIOR série a série, marcar com o valor do anterior, descanso pela hora em
 * que acaba, mexer nos exercícios, treino esquecido, o que vai para o PC). A tela e a fila moram em
 * `academiaLocal.ts` e `screens/AcademiaScreen.tsx`.
 */

export type SerieAtiva = { tipo: TipoSerie; kg: number | null; reps: number | null; feita: boolean };
export type ExercicioAtivo = { nome: string; nota?: string; descansoS: number; series: SerieAtiva[]; /** 26/12: em dupla com o exercício seguinte: uma série de cada, descanso só no fim. */ dupla?: boolean };
export type TreinoAtivo = {
  id: string;
  treinoId?: string;
  nome: string;
  inicio: number;
  /** A hora da última série marcada (o treino esquecido termina aqui). */
  ultimaSerieEm: number | null;
  /** Quando o descanso acaba (conta certo com o app fechado) e de quanto era. */
  descansoAte: number | null;
  descansoTotal: number;
  exercicios: ExercicioAtivo[];
  /** 21/12: sobe a cada mudança; entre o PC e o celular vale a versão mais alta. */
  rev?: number;
  /** 26/12: quantas dessas mudanças foram do celular (`c`) e do PC (`p`): diz se os dois mexeram sem se ver. */
  vc?: Versao;
};
export type Versao = { c: number; p: number };

/** A versão por aparelho, se dá para confiar nela (um app antigo sobe só o `rev`). Pura. */
export const versaoDe = (a: Pick<TreinoAtivo, 'rev' | 'vc'> | null | undefined): Versao | undefined => (a?.vc && a.vc.c + a.vc.p === (a.rev ?? 0) ? a.vc : undefined);
/** Os dois mexeram sem ver um ao outro: nenhum tem tudo. Pura. */
export const semSeVer = (a: Versao | undefined, b: Versao | undefined): boolean => !!a && !!b && (a.c > b.c) !== (a.p > b.p) && a.c !== b.c && a.p !== b.p;
/** Mudou neste aparelho: a versão sobe. Pura. */
export function subirVersao(a: TreinoAtivo, lado: 'c' | 'p'): TreinoAtivo {
  const rev = (a.rev ?? 0) + 1, { vc: _v, ...resto } = a;
  const antes = versaoDe(a) ?? (a.rev ? undefined : { c: 0, p: 0 });
  return { ...resto, rev, ...(antes ? { vc: { ...antes, [lado]: antes[lado] + 1 } } : {}) };
}

/** Os dois marcaram séries sem se ver: junta tudo o que foi feito, em cima do que mexeu por último. Pura. */
export function juntarAtivos(a: TreinoAtivo, b: TreinoAtivo): TreinoAtivo {
  const [novo, outro] = (b.ultimaSerieEm ?? 0) >= (a.ultimaSerieEm ?? 0) ? [b, a] : [a, b];
  const sobra = [...outro.exercicios];
  const tirar = (nome: string) => { const i = sobra.findIndex((e) => norm(e.nome) === norm(nome)); return i < 0 ? undefined : sobra.splice(i, 1)[0]; };
  const exercicios = novo.exercicios.map((e) => {
    const o = tirar(e.nome);
    if (!o) return e;
    const series = e.series.map((s, i) => (!s.feita && o.series[i]?.feita ? o.series[i]! : s));
    return { ...e, ...(e.nota ?? o.nota ? { nota: e.nota ?? o.nota } : {}), series: [...series, ...o.series.slice(series.length).filter((s) => s.feita)] };
  });
  const va = versaoDe(a) ?? { c: 0, p: 0 }, vb = versaoDe(b) ?? { c: 0, p: 0 };
  const vc = { c: Math.max(va.c, vb.c), p: Math.max(va.p, vb.p) };
  return {
    ...novo, exercicios: [...exercicios, ...sobra.filter((e) => e.series.some((s) => s.feita))],
    ultimaSerieEm: Math.max(a.ultimaSerieEm ?? 0, b.ultimaSerieEm ?? 0) || null, rev: vc.c + vc.p, vc,
  };
}

/** O mesmo treino terminado com séries que o outro aparelho não tinha: fica a lista maior de cada exercício. Pura. */
export function juntarFeitos(novo: TreinoFeito, outro: Pick<TreinoFeito, 'exercicios'>): TreinoFeito {
  const sobra = [...outro.exercicios];
  const exercicios = novo.exercicios.map((e) => {
    const i = sobra.findIndex((x) => norm(x.nome) === norm(e.nome));
    const o = i < 0 ? undefined : sobra.splice(i, 1)[0];
    return o && o.series.length > e.series.length ? { ...e, series: o.series } : e;
  });
  return { ...novo, exercicios: [...exercicios, ...sobra.filter((e) => e.series.length)] };
}

// ── 26/12: semana leve, dupla e aquecimento ─────────────────────────────────

export const SEMANA_LEVE_MS = 7 * 86400_000;
/** Na semana leve os pesos vêm com 60%. Ela não conta como "a última vez" depois. Pura. */
export const naSemanaLeve = (p: { leve?: number } | undefined, quando: number): boolean => !!p?.leve && quando >= p.leve && quando < p.leve + SEMANA_LEVE_MS;
const leve = (kg: number) => Math.max(2.5, Math.round((kg * 0.6) / 2.5) * 2.5);

/** O outro exercício da dupla; -1 = não está em dupla. Pura. */
export function parDe(a: Pick<TreinoAtivo, 'exercicios'>, ex: number): number {
  const xs = a.exercicios;
  return xs[ex]?.dupla && xs[ex + 1] ? ex + 1 : xs[ex - 1]?.dupla && xs[ex] ? ex - 1 : -1;
}
/** Tira o exercício da dupla em que ele estiver. */
const soltar = (xs: ExercicioAtivo[], ex: number): ExercicioAtivo[] => xs.map((e, k) => { if (!e.dupla || (k !== ex && k !== ex - 1)) return e; const { dupla: _d, ...n } = e; return n; });
/** Liga (com o seguinte) ou desfaz a dupla. Pura. */
export function mudarDupla(a: TreinoAtivo, ex: number, ligar: boolean): TreinoAtivo {
  const exercicios = soltar(soltar(a.exercicios, ex), ex + (ligar ? 1 : 0));
  return { ...a, exercicios: ligar && exercicios[ex + 1] ? exercicios.map((e, k) => (k === ex ? { ...e, dupla: true } : e)) : exercicios };
}

const AQUECE: Record<number, [number, number][]> = { 1: [[0.5, 10]], 2: [[0.5, 10], [0.7, 6]], 3: [[0.4, 10], [0.6, 6], [0.8, 3]] };
/**
 * O que vale se ele só marcar: o da última vez (na semana leve, 60%) e, no aquecimento, a conta pela carga
 * do dia: a que ele já digitou nas séries de verdade ou a maior da última vez. Pura.
 */
export function valorDaVez(a: Pick<TreinoAtivo, 'exercicios' | 'inicio'>, copia: CopiaAcademia | null, ex: number, i: number): SerieFeita | null {
  const e = a.exercicios[ex], s = e?.series[i];
  if (!e || !s) return null;
  const ant = anteriorDe(copia, e.nome, i), eLeve = naSemanaLeve(copia?.preferencias, a.inicio);
  if (s.tipo !== 'aquecimento') return ant?.kg && eLeve ? { ...ant, kg: leve(ant.kg) } : ant;
  const antes = Math.max(0, ...anteriorDoExercicio(copia, e.nome).filter((x) => x.tipo !== 'aquecimento').map((x) => x.kg ?? 0));
  const carga = e.series.find((x) => x.tipo !== 'aquecimento' && x.kg)?.kg ?? (eLeve && antes ? leve(antes) : antes);
  if (!carga) return ant;
  const n = e.series.filter((x) => x.tipo === 'aquecimento').length, k = e.series.slice(0, i).filter((x) => x.tipo === 'aquecimento').length;
  const [parte, reps] = AQUECE[Math.min(3, n)]![Math.min(2, k)]!;
  return { tipo: 'aquecimento', kg: Math.min(carga, Math.max(copia?.preferencias?.barras[e.nome] ?? 0, Math.round((carga * parte) / 2.5) * 2.5)), reps };
}

export const ESQUECIDO_MS = 3 * 3600_000;
const ORDEM_TIPO: TipoSerie[] = ['normal', 'aquecimento', 'falha', 'drop'];

export const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
export const novoIdTreino = (agora = Date.now()) => `t-${agora.toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** "12:05", "1:02:09". Pura. */
export function relogio(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
}

const descansoPadrao = (e: Pick<Exercicio, 'tipo'> | undefined) => (e?.tipo === 'composto' ? 120 : 90);
export const ehComposto = (nome: string) => /supino|puxada|remada|leg ?press|agachamento|terra|stiff|desenvolvimento|barra fixa|paralela|afundo|hack|levantamento/i.test(nome);

/** O treino da ficha vira o treino em andamento: aquecimento + séries válidas, sem valores (o ANTERIOR sugere). Pura. */
export function montarAtivo(treino: Treino, copia: CopiaAcademia | null, agora: number, id = novoIdTreino(agora)): TreinoAtivo {
  return {
    id, treinoId: treino.id, nome: treino.nome, inicio: agora, ultimaSerieEm: null, descansoAte: null, descansoTotal: 0,
    exercicios: treino.exercicios.map((e) => ({
      nome: e.nome,
      descansoS: copia?.exercicios[e.nome]?.descansoS ?? e.descanso ?? descansoPadrao(e),
      ...(e.dupla ? { dupla: true } : {}),
      series: [
        ...Array.from({ length: Math.min(e.aquecimento, 5) }, () => serieVazia('aquecimento')),
        ...Array.from({ length: Math.max(1, Math.min(e.series, 10)) }, () => serieVazia('normal')),
      ],
    })),
  };
}

const serieVazia = (tipo: TipoSerie): SerieAtiva => ({ tipo, kg: null, reps: null, feita: false });

/** As séries da última vez do exercício: a da cópia do PC, senão a do histórico guardado. Pura. */
export function anteriorDoExercicio(copia: CopiaAcademia | null, nome: string): SerieFeita[] {
  if (!copia) return [];
  const direto = copia.exercicios[nome]?.anterior;
  if (direto?.length) return direto;
  const n = norm(nome);
  for (const t of copia.historico) {
    if (naSemanaLeve(copia.preferencias, t.inicio)) continue;
    const e = t.exercicios.find((x) => norm(x.nome) === n);
    if (e?.series.length) return e.series;
  }
  return [];
}

/** O ANTERIOR da linha `i`: a série de mesmo número da última vez. Pura. */
export function anteriorDe(copia: CopiaAcademia | null, nome: string, i: number): SerieFeita | null {
  return anteriorDoExercicio(copia, nome)[i] ?? null;
}

const mudarEx = (a: TreinoAtivo, ex: number, f: (e: ExercicioAtivo) => ExercicioAtivo): TreinoAtivo =>
  ({ ...a, exercicios: a.exercicios.map((e, k) => (k === ex ? f(e) : e)) });
const mudarSerie = (a: TreinoAtivo, ex: number, i: number, f: (s: SerieAtiva) => SerieAtiva): TreinoAtivo =>
  mudarEx(a, ex, (e) => ({ ...e, series: e.series.map((s, k) => (k === i ? f(s) : s)) }));

const feitasDe = (e: ExercicioAtivo) => e.series.filter((s) => s.feita).length;
/** 22/12: a próxima série por fazer, a partir do exercício `de`; na dupla, uma de cada. `null` = tudo marcado. Pura. */
export function proximaSerie(a: TreinoAtivo, de = 0): { ex: number; i: number } | null {
  const n = a.exercicios.length, par = parDe(a, de), inicio = par >= 0 && par < de ? par : de;
  const falta = (ex: number) => a.exercicios[ex]!.series.findIndex((s) => !s.feita);
  for (let k = 0; k < n; k++) {
    const ex = (inicio + k) % n, i = falta(ex), p = parDe(a, ex);
    if (p > ex && falta(p) >= 0 && (i < 0 || feitasDe(a.exercicios[p]!) < feitasDe(a.exercicios[ex]!))) return { ex: p, i: falta(p) };
    if (i >= 0) return { ex, i };
  }
  return null;
}
/** 22/12: o treino em andamento como o palco da Início conta. Pura. */
export function andamentoDoPalco(a: TreinoAtivo, copia: CopiaAcademia | null): { nome: string; exercicio: string; serie: number; series: number; descansoAte: number | null; descansoTotal: number; anterior: string | null } | null {
  const p = proximaSerie(a);
  if (!p) return null;
  const e = a.exercicios[p.ex]!, ant = anteriorDe(copia, e.nome, p.i);
  const kg = ant?.kg === undefined || ant.kg === null ? '' : `${String(ant.kg).replace('.', ',')} kg × `;
  return { nome: a.nome, exercicio: e.nome, serie: p.i + 1, series: e.series.length, descansoAte: a.descansoAte ?? null, descansoTotal: a.descansoTotal, anterior: ant ? `${kg}${ant.reps}` : null };
}

/** 22/12: marca (ou desmarca) pela Início, com o que está na tela. `null` = falta dizer as repetições. Pura. */
export function marcarNaInicio(a: TreinoAtivo, copia: CopiaAcademia | null, ex: number, i: number, agora: number): TreinoAtivo | null {
  const s = painelDoTreino(a, copia, ex)?.series[i];
  return alternarFeita(a, ex, i, s?.reps ? { tipo: s.tipo, kg: s.kg ?? undefined, reps: s.reps } : null, agora);
}

export type PainelDoTreino = {
  ex: number; i: number | null; exercicio: string; nExercicios: number;
  series: { tipo: TipoSerie; kg: number | null; reps: number | null; feita: boolean; atual: boolean }[];
  /** O que vai valer ao marcar: o digitado; vazio, o da última vez; sem última vez, o da série que ele acabou de fazer. */
  kg: number | null; reps: number | null;
  feitas: number; total: number; proximo: string | null;
};
/** 22/12: o treino inteiro dentro da Início: `ex` é o exercício que ele escolheu ver; sem escolha, o da vez. Pura. */
export function painelDoTreino(a: TreinoAtivo, copia: CopiaAcademia | null, ex?: number | null): PainelDoTreino | null {
  if (!a.exercicios.length) return null;
  const k = Math.min(a.exercicios.length - 1, Math.max(0, ex ?? proximaSerie(a)?.ex ?? a.exercicios.length - 1));
  const e = a.exercicios[k]!, vez = e.series.findIndex((s) => !s.feita), i = vez < 0 ? null : vez;
  const series = e.series.map((s, j) => {
    const ant = s.feita ? null : valorDaVez(a, copia, k, j) ?? e.series.slice(0, j).reverse().find((x) => x.feita && x.tipo !== 'aquecimento');
    return { tipo: s.tipo, kg: s.kg ?? ant?.kg ?? null, reps: s.reps ?? ant?.reps ?? null, feita: s.feita, atual: j === i };
  });
  const depois = a.exercicios.find((x, j) => j > k && x.series.some((s) => !s.feita));
  return {
    ex: k, i, exercicio: e.nome, nExercicios: a.exercicios.length, series, kg: i === null ? null : series[i]!.kg, reps: i === null ? null : series[i]!.reps,
    feitas: marcadas(a), total: marcadas(a) + naoMarcadas(a), proximo: depois?.nome ?? null,
  };
}
/** Os botões − e + da Início: anda 2,5 kg ou 1 repetição a partir do que está valendo. Pura. */
export function ajustarSerie(a: TreinoAtivo, copia: CopiaAcademia | null, ex: number, campo: 'kg' | 'reps', dir: -1 | 1): TreinoAtivo {
  const p = painelDoTreino(a, copia, ex);
  if (!p || p.i === null) return a;
  return editarSerie(a, p.ex, p.i, campo, campo === 'kg' ? (p.kg ?? 0) + dir * 2.5 : Math.max(1, (p.reps ?? (dir > 0 ? 9 : 11)) + dir));
}

/** Digitou kg ou reps (null = apagou), dentro do que o PC aceita: até 500 kg, até 100 repetições inteiras. Pura. */
export function editarSerie(a: TreinoAtivo, ex: number, i: number, campo: 'kg' | 'reps', valor: number | null): TreinoAtivo {
  return mudarSerie(a, ex, i, (s) => ({ ...s, [campo]: valor === null ? null : campo === 'kg' ? Math.min(500, Math.max(0, valor)) : Math.min(100, Math.max(0, Math.round(valor))) }));
}

/** Tocou no ANTERIOR: copia peso e repetições. Pura. */
export function copiarAnterior(a: TreinoAtivo, ex: number, i: number, ant: SerieFeita | null): TreinoAtivo {
  if (!ant) return a;
  return mudarSerie(a, ex, i, (s) => ({ ...s, kg: ant.kg ?? s.kg, reps: ant.reps }));
}

/**
 * ✓ da série: vale o digitado; o que estiver vazio vem do ANTERIOR. Liga o descanso (drop não descansa).
 * Sem repetições em lugar nenhum: devolve null (a tela pede). Desmarcar não mexe no descanso. Pura.
 */
export function alternarFeita(a: TreinoAtivo, ex: number, i: number, ant: SerieFeita | null, agora: number): TreinoAtivo | null {
  const s = a.exercicios[ex]?.series[i];
  if (!s) return a;
  if (s.feita) return mudarSerie(a, ex, i, (x) => ({ ...x, feita: false }));
  const reps = s.reps ?? ant?.reps ?? null;
  if (!reps) return null;
  const kg = s.kg ?? ant?.kg ?? null;
  const marcado = mudarSerie(a, ex, i, (x) => ({ ...x, reps, kg, feita: true }));
  // Drop não descansa; na dupla, só depois da série do outro.
  const par = marcado.exercicios[parDe(marcado, ex)];
  if (s.tipo === 'drop' || (par && feitasDe(par) < feitasDe(marcado.exercicios[ex]!) && par.series.some((x) => !x.feita))) return { ...marcado, ultimaSerieEm: agora };
  const desc = s.tipo === 'aquecimento' ? Math.min(60, a.exercicios[ex].descansoS) : a.exercicios[ex].descansoS;
  return { ...marcado, ultimaSerieEm: agora, descansoAte: agora + desc * 1000, descansoTotal: desc };
}

/** Normal → A → F → D → normal. Pura. */
export function proximoTipo(t: TipoSerie): TipoSerie {
  return ORDEM_TIPO[(ORDEM_TIPO.indexOf(t) + 1) % ORDEM_TIPO.length];
}
export function trocarTipo(a: TreinoAtivo, ex: number, i: number): TreinoAtivo {
  return mudarSerie(a, ex, i, (s) => ({ ...s, tipo: proximoTipo(s.tipo) }));
}

/** "+ Série": repete os valores da última (não marcada). Pura. */
export function adicionarSerie(a: TreinoAtivo, ex: number): TreinoAtivo {
  return mudarEx(a, ex, (e) => {
    const ult = e.series.at(-1);
    return { ...e, series: [...e.series, { tipo: ult?.tipo === 'aquecimento' ? 'normal' : ult?.tipo ?? 'normal', kg: ult?.kg ?? null, reps: ult?.reps ?? null, feita: false }].slice(0, 20) };
  });
}
export function removerSerie(a: TreinoAtivo, ex: number, i: number): TreinoAtivo {
  return mudarEx(a, ex, (e) => ({ ...e, series: e.series.filter((_, k) => k !== i) }));
}

/** + Exercício (da ficha ou digitado): 3 séries vazias. Pura. */
export function adicionarExercicio(a: TreinoAtivo, nome: string, copia: CopiaAcademia | null): TreinoAtivo {
  const n = nome.trim().slice(0, 80);
  if (!n) return a;
  const daFicha = copia?.treinos.flatMap((t) => t.exercicios).find((e) => norm(e.nome) === norm(n));
  const series = daFicha
    ? [...Array.from({ length: Math.min(daFicha.aquecimento, 5) }, () => serieVazia('aquecimento')), ...Array.from({ length: Math.max(1, daFicha.series) }, () => serieVazia('normal'))]
    : Array.from({ length: 3 }, () => serieVazia('normal'));
  const descansoS = copia?.exercicios[daFicha?.nome ?? n]?.descansoS ?? daFicha?.descanso ?? (ehComposto(n) ? 120 : 90);
  return { ...a, exercicios: [...a.exercicios, { nome: daFicha?.nome ?? n, descansoS, series }].slice(0, 30) };
}
export function removerExercicio(a: TreinoAtivo, ex: number): TreinoAtivo {
  return { ...a, exercicios: soltar(a.exercicios, ex).filter((_, k) => k !== ex) };
}
/** Trocar o exercício (máquina ocupada): o nome muda, as séries ficam e perdem os valores não marcados. Pura. */
export function trocarExercicio(a: TreinoAtivo, ex: number, nome: string, copia: CopiaAcademia | null): TreinoAtivo {
  const n = nome.trim().slice(0, 80);
  if (!n) return a;
  const daFicha = copia?.treinos.flatMap((t) => t.exercicios).find((e) => norm(e.nome) === norm(n));
  return mudarEx(a, ex, (e) => ({ ...e, nome: daFicha?.nome ?? n, descansoS: copia?.exercicios[daFicha?.nome ?? n]?.descansoS ?? e.descansoS, series: e.series.map((s) => (s.feita ? s : { ...s, kg: null, reps: null })) }));
}
export function moverExercicio(a: TreinoAtivo, ex: number, dir: -1 | 1): TreinoAtivo {
  const j = ex + dir;
  if (j < 0 || j >= a.exercicios.length) return a;
  const xs = soltar(soltar(a.exercicios, ex), j);
  [xs[ex], xs[j]] = [xs[j], xs[ex]];
  return { ...a, exercicios: xs };
}
export function mudarNota(a: TreinoAtivo, ex: number, nota: string): TreinoAtivo {
  return mudarEx(a, ex, (e) => { const n = { ...e }; if (nota.trim()) n.nota = nota.trim().slice(0, 200); else delete n.nota; return n; });
}
export function mudarDescansoDoExercicio(a: TreinoAtivo, ex: number, s: number): TreinoAtivo {
  return mudarEx(a, ex, (e) => ({ ...e, descansoS: Math.max(15, Math.min(600, Math.round(s))) }));
}

/** −15 / +15 / pular. Pura. */
export function ajustarDescanso(a: TreinoAtivo, delta: number | 'pular', agora: number): TreinoAtivo {
  if (delta === 'pular' || !a.descansoAte) return { ...a, descansoAte: null, descansoTotal: 0 };
  const ate = Math.max(agora, a.descansoAte + delta * 1000);
  return ate <= agora ? { ...a, descansoAte: null, descansoTotal: 0 } : { ...a, descansoAte: ate, descansoTotal: Math.max(a.descansoTotal + delta, 1) };
}

/** Séries feitas (sem aquecimento) e volume. Pura. */
export function totais(a: Pick<TreinoAtivo, 'exercicios'>): { series: number; volume: number } {
  let series = 0, volume = 0;
  for (const e of a.exercicios) for (const s of e.series) {
    if (!s.feita || s.tipo === 'aquecimento') continue;
    series++;
    volume += (s.reps ?? 0) * (s.kg ?? 0);
  }
  return { series, volume: Math.round(volume) };
}
export const naoMarcadas = (a: TreinoAtivo) => a.exercicios.reduce((n, e) => n + e.series.filter((s) => !s.feita).length, 0);
export const marcadas = (a: TreinoAtivo) => a.exercicios.reduce((n, e) => n + e.series.filter((s) => s.feita).length, 0);

/** "Marcar todas": as vazias ganham o ANTERIOR; sem reps em lugar nenhum, ficam de fora. Pura. */
export function marcarTodas(a: TreinoAtivo, copia: CopiaAcademia | null): TreinoAtivo {
  return {
    ...a,
    exercicios: a.exercicios.map((e, ex) => ({
      ...e,
      series: e.series.map((s, i) => {
        if (s.feita) return s;
        const ant = valorDaVez(a, copia, ex, i);
        const reps = s.reps ?? ant?.reps ?? null;
        return reps ? { ...s, reps, kg: s.kg ?? ant?.kg ?? null, feita: true } : s;
      }),
    })),
  };
}

/** O que vai para o PC: só as séries marcadas. Pura. */
export function paraEnviar(a: TreinoAtivo, inicio: number, fim: number): TreinoFeito {
  return {
    id: a.id, ...(a.treinoId ? { treinoId: a.treinoId } : {}), nome: a.nome, inicio, fim: Math.min(Math.max(fim, inicio), inicio + 12 * 3600_000),
    exercicios: a.exercicios.map((e) => ({
      nome: e.nome, ...(e.nota ? { nota: e.nota } : {}),
      series: e.series.filter((s) => s.feita && s.reps).map((s) => ({ tipo: s.tipo, reps: s.reps!, ...(s.kg !== null ? { kg: s.kg } : {}) })),
    })).filter((e) => e.series.length),
  };
}

/** Do histórico de volta para a tabela (editar um treino antigo). Pura. */
export function ativoDoHistorico(t: TreinoDoHistorico, copia: CopiaAcademia | null): TreinoAtivo {
  return {
    id: t.id, ...(t.treinoId ? { treinoId: t.treinoId } : {}), nome: t.nome, inicio: t.inicio, ultimaSerieEm: t.fim, descansoAte: null, descansoTotal: 0,
    exercicios: t.exercicios.map((e) => ({
      nome: e.nome, ...(e.nota ? { nota: e.nota } : {}), descansoS: copia?.exercicios[e.nome]?.descansoS ?? 90,
      series: e.series.map((s) => ({ tipo: s.tipo ?? 'normal', kg: s.kg ?? null, reps: s.reps, feita: true })),
    })),
  };
}

/**
 * Treino esquecido: 3 h sem série nova. Devolve a hora sugerida para terminar (a da última série; sem
 * série nenhuma, null = sugerir descartar). Não esquecido: undefined. Pura.
 */
export function esquecido(a: TreinoAtivo, agora: number): { fim: number | null } | undefined {
  const ref = a.ultimaSerieEm ?? a.inicio;
  if (agora - ref < ESQUECIDO_MS) return undefined;
  return { fim: a.ultimaSerieEm };
}

/** A melhor série (maior kg, depois mais reps) de cada exercício e os recordes contra a cópia. Pura. */
export function resumoLocal(a: TreinoAtivo, copia: CopiaAcademia | null): { melhores: { exercicio: string; kg: number | null; reps: number }[]; recordes: { exercicio: string; kg: number }[] } {
  const melhores: { exercicio: string; kg: number | null; reps: number }[] = [];
  const recordes: { exercicio: string; kg: number }[] = [];
  for (const e of a.exercicios) {
    const validas = e.series.filter((s) => s.feita && s.reps && s.tipo !== 'aquecimento');
    if (!validas.length) continue;
    const m = validas.reduce((x, s) => ((s.kg ?? -1) > (x.kg ?? -1) || ((s.kg ?? -1) === (x.kg ?? -1) && s.reps! > x.reps!) ? s : x));
    melhores.push({ exercicio: e.nome, kg: m.kg, reps: m.reps! });
    const antes = copia?.exercicios[e.nome]?.recorde;
    if (m.kg !== null && antes !== null && antes !== undefined && m.kg > antes) recordes.push({ exercicio: e.nome, kg: m.kg });
  }
  return { melhores, recordes };
}

/** 26/12: hoje contra a última vez, série com série: o peso; com o mesmo peso, as repetições. null = sem o que comparar. Pura. */
export function compararComAntes(hoje: readonly SerieFeita[], antes: readonly SerieFeita[]): { texto: string; sinal: -1 | 0 | 1 } | null {
  const valem = (xs: readonly SerieFeita[]) => xs.filter((s) => s.tipo !== 'aquecimento' && s.reps);
  const a = valem(hoje), b = valem(antes), n = Math.min(a.length, b.length);
  if (!n) return null;
  const peso = (xs: SerieFeita[]) => Math.max(0, ...xs.slice(0, n).map((s) => s.kg ?? 0)), reps = (xs: SerieFeita[]) => xs.slice(0, n).reduce((s, x) => s + x.reps, 0);
  const kg = Math.round((peso(a) - peso(b)) * 100) / 100, r = reps(a) - reps(b), d = kg || r;
  if (!d) return { texto: 'Igual à última vez', sinal: 0 };
  const quanto = kg ? `${String(Math.abs(kg)).replace('.', ',')} kg` : `${Math.abs(r)} ${Math.abs(r) === 1 ? 'repetição' : 'repetições'}`;
  return { texto: `${quanto} a ${d > 0 ? 'mais' : 'menos'} que da última vez`, sinal: d > 0 ? 1 : -1 };
}
/** As séries marcadas de um exercício do treino aberto. */
export const feitasDoExercicio = (e: ExercicioAtivo): SerieFeita[] => e.series.filter((s) => s.feita && s.reps).map((s) => ({ tipo: s.tipo, reps: s.reps!, ...(s.kg !== null ? { kg: s.kg } : {}) }));
/** O mesmo exercício no treino de antes deste do histórico. Pura. */
export function antesNoHistorico(copia: CopiaAcademia | null, inicio: number, nome: string): SerieFeita[] {
  const t = (copia?.historico ?? []).filter((h) => h.inicio < inicio && !naSemanaLeve(copia?.preferencias, h.inicio)).sort((x, y) => y.inicio - x.inicio).find((h) => h.exercicios.some((e) => norm(e.nome) === norm(nome)));
  return t?.exercicios.find((e) => norm(e.nome) === norm(nome))?.series ?? [];
}

/** Os exercícios mudaram em relação à ficha (nomes, ordem ou número de séries)? Pura. */
export function mudouAFicha(a: TreinoAtivo, treino: Treino | undefined): boolean {
  if (!treino) return false;
  const assin = (xs: { nome: string; n: number; dupla?: boolean }[]) => xs.map((x) => `${norm(x.nome)}:${x.n}${x.dupla ? '+' : ''}`).join('|');
  return assin(a.exercicios.map((e) => ({ nome: e.nome, n: e.series.filter((s) => s.tipo !== 'aquecimento').length, dupla: e.dupla })))
    !== assin(treino.exercicios.map((e) => ({ nome: e.nome, n: e.series, dupla: e.dupla })));
}

/** A ficha nova com os exercícios do treino (o que já existia mantém reps, carga e obs). Pura. */
export function fichaComMudancas(treinos: Treino[], a: TreinoAtivo): Treino[] {
  return treinos.map((t) => {
    if (t.id !== a.treinoId) return t;
    return {
      ...t,
      exercicios: a.exercicios.map((e) => {
        const ja = t.exercicios.find((x) => norm(x.nome) === norm(e.nome));
        const series = Math.max(1, e.series.filter((s) => s.tipo !== 'aquecimento').length);
        const aquecimento = e.series.filter((s) => s.tipo === 'aquecimento').length;
        const { dupla: _d, ...antes } = ja ?? {} as Exercicio, dupla = e.dupla ? { dupla: true } : {};
        return ja
          ? { ...antes, series, aquecimento, descanso: e.descansoS, ...dupla }
          : { ...dupla, nome: e.nome, tipo: ehComposto(e.nome) ? 'composto' : 'isolador', aquecimento, series, reps: ehComposto(e.nome) ? '8–10' : '10–12', descanso: e.descansoS };
      }),
    };
  });
}

/** A cópia depois de salvar ou apagar sem o PC: o histórico e o ANTERIOR/recorde já mudam aqui. Pura. */
export function copiaComTreino(c: CopiaAcademia, t: TreinoFeito | { apagar: string }): CopiaAcademia {
  if ('apagar' in t) return { ...c, historico: c.historico.filter((h) => h.id !== t.apagar) };
  const { series, volume } = totais({ exercicios: t.exercicios.map((e) => ({ nome: e.nome, descansoS: 0, series: e.series.map((s) => ({ tipo: s.tipo ?? 'normal', kg: s.kg ?? null, reps: s.reps, feita: true })) })) });
  const exercicios = { ...c.exercicios };
  for (const e of t.exercicios) {
    const ja = exercicios[e.nome];
    if (!ja) continue;
    // A semana leve não vira "a última vez".
    if (naSemanaLeve(c.preferencias, t.inicio)) continue;
    // Editou um treino antigo: o ANTERIOR continua o do treino mais novo.
    if (c.historico.some((h) => h.id !== t.id && h.inicio > t.inicio && h.exercicios.some((x) => norm(x.nome) === norm(e.nome)))) continue;
    const kgs = e.series.filter((s) => s.tipo !== 'aquecimento' && s.kg !== undefined).map((s) => s.kg!);
    exercicios[e.nome] = { ...ja, anterior: e.series, recorde: kgs.length ? Math.max(ja.recorde ?? 0, ...kgs) : ja.recorde };
  }
  const historico = [{ ...t, series, volume }, ...c.historico.filter((h) => h.id !== t.id)].sort((x, y) => y.inicio - x.inicio).slice(0, 60);
  return { ...c, exercicios, historico };
}
