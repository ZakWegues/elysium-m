import bruto from './conteudoEstudo.json';
import { paraHoje, responder, type Nota } from './fsrs';
import { gerarSerie, TIPOS_MAT, type NivelMat, type QuestaoPronta } from './geradorMatematica';
import type { CopiaEstudo, ProvaEstudo, TipoSessaoEstudo } from './rpc';

/**
 * 21/12 (Etapa 4) — a parte pura do Estudo no celular: o conteúdo pronto (vai dentro do app, montado
 * no PC por `scripts/montar-estudo.mjs`), a montagem e a correção das sessões, e as contas do
 * desempenho. Nada aqui precisa de internet.
 */

export interface VideoPronto { titulo: string; canal: string; url: string; dur?: string }
export interface Obra { id: string; titulo: string; autor: string; ano: string; t: string; q: Omit<QuestaoPronta, 'tema'>[] }
export interface Fase { nome: string; data: string; previsao: boolean; quando: string; oque: string }
export interface Prova { id: ProvaEstudo; nome: string; resumo: string; fases: Fase[]; pesos: { nome: string; valor: string }[]; nota: string; dicas: string[]; fontes: { nome: string; url: string }[] }
export interface PropostaRedacao { id: string; prova: 'fuvest' | 'enem'; titulo: string; comando: string; apoio: string; caminhos: string[] }
interface Pacote {
  versao: string;
  materias: { id: string; nome: string; peso: number; temas: { id: string; nome: string }[] }[];
  temas: Record<string, { t: string; q: Omit<QuestaoPronta, 'tema'>[]; v: VideoPronto[] }>;
  obras: Obra[];
  conferidoEm: string;
  provas: Prova[];
  redacao: { temas: { prova: 'fuvest' | 'enem'; ano: number; tema: string }[]; criterios: Record<'fuvest' | 'enem', string>; propostas: PropostaRedacao[] };
}

export const PACOTE = bruto as unknown as Pacote;
export const MATERIAS = PACOTE.materias;
export const TEMA_DAS_LEITURAS = 'lit-leituras-obrigatorias-da-fuvest';

export interface TemaCompleto { id: string; nome: string; materia: string; nomeMateria: string; peso: number }
const TEMAS: TemaCompleto[] = MATERIAS.flatMap((m) => m.temas.map((t) => ({ ...t, materia: m.id, nomeMateria: m.nome, peso: m.peso })));
const POR_ID = new Map(TEMAS.map((t) => [t.id, t]));
export const temaDe = (id: string): TemaCompleto | undefined => POR_ID.get(id);
export const TEMAS_ESTUDO = TEMAS;

type Placar = { ok: number; n: number; em: number };
const DIA_MS = 86_400_000;
export const diaDe = (d: Date | number): string => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const pct = (ok: number, n: number): string => (n ? `${Math.round((ok / n) * 100)}%` : '–');

export const COPIA_VAZIA: CopiaEstudo = { dia: '', plano: [], temas: {}, vistas: {}, erros: [], cartoes: [], historico: [], redacoes: [], lidas: [], datas: [], outras: {} };

// ---------- montar ----------

export function embaralhar<T>(a: readonly T[], sorteio: () => number = Math.random): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(sorteio() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; }
  return b;
}

/** Temas com 3 respostas ou mais e abaixo de 70%, piores primeiro (empate: a matéria que pesa mais). */
export function temasFracos(temas: Record<string, Placar>): (TemaCompleto & { ok: number; n: number; acc: number })[] {
  return Object.entries(temas).flatMap(([id, d]) => { const t = temaDe(id); return t && d.n >= 3 && d.ok / d.n < 0.7 ? [{ ...t, ok: d.ok, n: d.n, acc: d.ok / d.n }] : []; })
    .sort((a, b) => a.acc - b.acc || b.peso - a.peso);
}

/** O tema para hoje: o do plano do PC; sem plano, o mais fraco; sem histórico, um novo que gira a cada dia. */
export function temaDoDia(c: CopiaEstudo, agora = Date.now()): TemaCompleto {
  const doPlano = c.dia === diaDe(agora) ? c.plano.find((b) => b.tema && !b.feito)?.tema ?? c.plano.find((b) => b.tema)?.tema : undefined;
  if (doPlano && temaDe(doPlano)) return temaDe(doPlano)!;
  const fraco = temasFracos(c.temas)[0];
  if (fraco) return fraco;
  const pesados = TEMAS.filter((t) => t.peso === 3 && !c.temas[t.id]?.n);
  const lista = pesados.length ? pesados : TEMAS;
  // Pula de 7 em 7 para não ficar a semana inteira na mesma matéria.
  return lista[(Math.floor(agora / DIA_MS) * 7) % lista.length]!;
}

export type PedidoSessao =
  | { tipo: 'tema'; tema: string }
  | { tipo: 'materia'; materia?: string }
  | { tipo: 'mini' | 'simulado' | 'erros' }
  | { tipo: 'leitura'; obra: string }
  | { tipo: 'matematica'; tipos: string[]; nivel: NivelMat; quantidade: number };

/** Do tema, as que ele viu menos vezes (empate: sorteio). Inclui as que a IA fez quando ele pediu mais. */
function doTema(tema: string, n: number, c: CopiaEstudo, extras: QuestaoPronta[], sorteio: () => number): QuestaoPronta[] {
  const todas = [...(PACOTE.temas[tema]?.q ?? []).map((q) => ({ ...q, tema })), ...extras.filter((q) => q.tema === tema)];
  return embaralhar(todas, sorteio).sort((a, b) => (c.vistas[a.id] ?? 0) - (c.vistas[b.id] ?? 0)).slice(0, n);
}

/** Quantas de cada matéria, proporcional ao peso, com pelo menos uma. */
export function distribuicao(n: number): Record<string, number> {
  const total = MATERIAS.reduce((s, m) => s + m.peso, 0);
  const d: Record<string, number> = Object.fromEntries(MATERIAS.map((m) => [m.id, Math.max(1, Math.floor((n * m.peso) / total))]));
  let sobra = n - Object.values(d).reduce((a, b) => a + b, 0);
  const pesadas = MATERIAS.filter((m) => m.peso >= 2);
  for (let i = 0; sobra > 0; i++, sobra--) d[pesadas[i % pesadas.length]!.id]!++;
  while (sobra < 0) { const maior = Object.keys(d).reduce((a, b) => (d[b]! > d[a]! ? b : a)); d[maior]!--; sobra++; }
  return d;
}

/** Monta a sessão só com o que está no aparelho. */
export function montar(p: PedidoSessao, c: CopiaEstudo, extras: QuestaoPronta[] = [], sorteio: () => number = Math.random): QuestaoPronta[] {
  const espalhar = (temas: string[], n: number): QuestaoPronta[] => {
    // Uma de cada tema por rodada, até completar.
    const filas = embaralhar(temas, sorteio).map((t) => doTema(t, n, c, extras, sorteio));
    const saida: QuestaoPronta[] = [];
    for (let r = 0; saida.length < n && filas.some((f) => f[r]); r++) for (const f of filas) if (f[r] && saida.length < n) saida.push(f[r]!);
    return saida;
  };
  switch (p.tipo) {
    case 'tema': return embaralhar(completarMat(p.tema, doTema(p.tema, p.tema.startsWith('mat-') ? 5 : 8, c, extras, sorteio), 8, sorteio), sorteio);
    case 'materia': {
      if (p.materia) return embaralhar(espalhar(TEMAS.filter((t) => t.materia === p.materia).map((t) => t.id), 10), sorteio);
      // "Questões" do dia: metade dos temas mais fracos, metade das matérias que mais pesam.
      const fracos = temasFracos(c.temas).slice(0, 4).map((t) => t.id);
      const a = fracos.length ? espalhar(fracos, 5) : [];
      const b = espalhar(TEMAS.filter((t) => t.peso === 3 && !fracos.includes(t.id)).map((t) => t.id), 10 - a.length);
      return embaralhar([...a, ...b], sorteio);
    }
    case 'mini':
    case 'simulado': {
      // Na ordem da prova: por matéria.
      const d = distribuicao(p.tipo === 'mini' ? 15 : 45);
      return MATERIAS.flatMap((m) => espalhar(m.temas.map((t) => t.id), d[m.id] ?? 0));
    }
    case 'erros': return embaralhar(c.erros, sorteio).slice(0, 10);
    case 'leitura': return (PACOTE.obras.find((o) => o.id === p.obra)?.q ?? []).map((q) => ({ ...q, tema: TEMA_DAS_LEITURAS }));
    case 'matematica': return gerarSerie({ tipos: p.tipos, nivel: p.nivel, quantidade: p.quantidade, semente: Math.floor(sorteio() * 1e9) });
  }
}

/** Em matemática, 5 questões do banco e o resto do gerador: assim a sessão não se repete. */
function completarMat(tema: string, qs: QuestaoPronta[], n: number, sorteio: () => number): QuestaoPronta[] {
  if (!tema.startsWith('mat-') || qs.length >= n) return qs;
  const novas = ([1, 2, 3] as const).flatMap((nivel) => gerarSerie({ tipos: tiposDoTema(tema), nivel, quantidade: 3, semente: Math.floor(sorteio() * 1e9) }));
  return [...qs, ...novas.slice(0, n - qs.length)];
}
const tiposDoTema = (tema: string): string[] => TIPOS_MAT.filter((t) => t.tema === tema).map((t) => t.id);

/**
 * 22/12 — "Uma rápida", na Início: uma questão curta que dá para responder ali, com 3 alternativas.
 * As que ele viu menos vêm antes; no empate, a do tema em que erra mais. `n` troca a pergunta.
 */
export function perguntaRapida(c: CopiaEstudo, n = 0): (QuestaoPronta & { opcoes: number[] }) | null {
  const acerto = (t: string) => { const p = c.temas[t]; return p?.n ? p.ok / p.n : 0.6; };
  const curtas = TEMAS.flatMap((t) => (PACOTE.temas[t.id]?.q ?? []).map((q) => ({ ...q, tema: t.id })))
    .filter((q) => q.e.length <= 150 && q.a.every((a) => a.length <= 26));
  if (!curtas.length) return null;
  const giro = (id: string) => { let h = 7; for (const x of `${id}${c.dia}`) h = (h * 31 + x.charCodeAt(0)) >>> 0; return h; };
  const q = curtas.sort((a, b) => (c.vistas[a.id] ?? 0) - (c.vistas[b.id] ?? 0) || acerto(a.tema) - acerto(b.tema) || giro(a.id) - giro(b.id))[n % curtas.length]!;
  const erradas = q.a.map((_, i) => i).filter((i) => i !== q.c).sort((a, b) => giro(`${q.id}${a}`) - giro(`${q.id}${b}`)).slice(0, 2);
  return { ...q, opcoes: [q.c, ...erradas].sort((a, b) => giro(`${q.id}o${a}`) - giro(`${q.id}o${b}`)) };
}

// ---------- corrigir ----------

export interface SessaoFeita { id: string; tipo: TipoSessaoEstudo; prova: ProvaEstudo; em: number; respostas: { id: string; tema: string; acertou: boolean; questao?: Pick<QuestaoPronta, 'e' | 'a' | 'c' | 'x'> }[] }

/** `resp`: o que ele marcou (`null` = em branco, conta como erro; ausente = nem viu, não conta). */
export function corrigir(s: { id: string; tipo: TipoSessaoEstudo; prova: ProvaEstudo; questoes: QuestaoPronta[] }, resp: Record<string, number | null>, em = Date.now()): SessaoFeita {
  return {
    id: s.id, tipo: s.tipo, prova: s.prova, em,
    respostas: s.questoes.filter((q) => q.id in resp).map((q) => {
      const acertou = resp[q.id] === q.c;
      return { id: q.id, tema: q.tema, acertou, ...(acertou ? {} : { questao: { e: q.e, a: q.a, c: q.c, x: q.x } }) };
    }),
  };
}

/** A sessão já aparece no desempenho daqui, antes de subir (o PC faz a mesma conta). */
export function copiaComSessao(c: CopiaEstudo, s: SessaoFeita): CopiaEstudo {
  const temas = { ...c.temas }; const vistas = { ...c.vistas };
  let erros = [...c.erros];
  for (const r of s.respostas) {
    const t = temas[r.tema] ?? { ok: 0, n: 0, em: 0 };
    temas[r.tema] = { ok: t.ok + (r.acertou ? 1 : 0), n: t.n + 1, em: s.em };
    vistas[r.id] = (vistas[r.id] ?? 0) + 1;
    if (r.acertou) erros = erros.filter((e) => e.id !== r.id);
    else if (r.questao && !erros.some((e) => e.id === r.id)) erros.push({ id: r.id, tema: r.tema, ...r.questao });
  }
  const ok = s.respostas.filter((r) => r.acertou).length;
  const tema = s.respostas[0]?.tema;
  const plano = c.dia !== diaDe(s.em) ? c.plano : c.plano.map((b) => ((s.tipo === 'tema' && b.tema === tema) || ((s.tipo === 'mini' || s.tipo === 'simulado') && b.tipo === 'simulado') || (s.tipo === 'erros' && b.tipo === 'erros') ? { ...b, feito: true } : b));
  return { ...c, temas, vistas, plano, erros: erros.slice(-80), historico: [...c.historico, { tipo: s.tipo, prova: s.prova, ok, n: s.respostas.length, em: s.em }] };
}

// ---------- cartões ----------

/** Os cartões de hoje, até o limite do dia (o atraso não vira montanha). `mais` = quantos além dele. */
export const cartoesDeHoje = (c: CopiaEstudo, agora = Date.now(), mais = 0): CopiaEstudo['cartoes'] => paraHoje(c.cartoes, diaDe(agora), mais);

/** O cartão respondido, com a mesma conta do PC (`fsrs.ts`). */
export function copiaComCartao(c: CopiaEstudo, id: string, nota: Nota, agora = Date.now()): CopiaEstudo {
  return { ...c, cartoes: c.cartoes.map((k) => (k.id === id ? responder(k, nota, diaDe(agora)) : k)) };
}

// ---------- desempenho ----------

export interface Semana { ok: number; n: number; variacao: number | null }
/** Acerto dos últimos 7 dias e a diferença, em pontos, para os 7 anteriores (com 10+ respostas em cada). */
export function semana(h: CopiaEstudo['historico'], agora = Date.now()): Semana {
  const soma = (de: number, ate: number) => h.filter((x) => x.em > de && x.em <= ate).reduce((s, x) => ({ ok: s.ok + x.ok, n: s.n + x.n }), { ok: 0, n: 0 });
  const a = soma(agora - 7 * DIA_MS, agora); const b = soma(agora - 14 * DIA_MS, agora - 7 * DIA_MS);
  return { ...a, variacao: a.n >= 10 && b.n >= 10 ? Math.round((a.ok / a.n) * 100) - Math.round((b.ok / b.n) * 100) : null };
}

export function porMateria(temas: Record<string, Placar>): { id: string; nome: string; ok: number; n: number; vistos: number; total: number }[] {
  return MATERIAS.map((m) => {
    const d = m.temas.map((t) => temas[t.id]).filter((x): x is Placar => !!x?.n);
    return { id: m.id, nome: m.nome, ok: d.reduce((s, x) => s + x.ok, 0), n: d.reduce((s, x) => s + x.n, 0), vistos: d.length, total: m.temas.length };
  });
}

/** Já fez hoje uma sessão deste tipo? (o ✓ dos cartões do Início) */
export const feitoHoje = (c: CopiaEstudo, tipo: TipoSessaoEstudo, agora = Date.now()): boolean => c.historico.some((h) => h.tipo === tipo && diaDe(h.em) === diaDe(agora));

// ---------- provas ----------

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** As fases da prova; a data oficial que o PC pesquisou (mesmo ano e mesma fase) entra no lugar da previsão. */
export function fasesDe(p: Prova, datas: CopiaEstudo['datas']): Fase[] {
  const oficiais = datas.filter((d) => !d.previsao && semAcento(d.prova).includes(p.id === 'provao' ? 'provao' : p.id)).sort((a, b) => a.data.localeCompare(b.data));
  return p.fases.map((f) => {
    const [fase, dia] = [/(\d)ª fase/.exec(f.nome)?.[1], /(\d)º dia/.exec(f.nome)?.[1]];
    const o = oficiais.find((d) => {
      if (d.data.slice(0, 4) !== f.data.slice(0, 4)) return false;
      const t = semAcento(d.fase);
      return (!fase || t.includes(`${fase}ª`) || t.includes(`${fase}a fase`)) && (!dia || new RegExp(`${dia}\\s*[ºo°]`).test(t));
    });
    return o ? { ...f, data: o.data, previsao: false } : f;
  });
}

export function diasPara(data: string, agora = Date.now()): number {
  const [a, m, d] = data.split('-').map(Number);
  const h = new Date(agora);
  return Math.round((new Date(a!, m! - 1, d!).getTime() - new Date(h.getFullYear(), h.getMonth(), h.getDate()).getTime()) / DIA_MS);
}

/** A próxima fase da prova escolhida, para a contagem do topo. */
export function proximaFase(prova: ProvaEstudo, datas: CopiaEstudo['datas'], agora = Date.now()): { prova: Prova; fase: Fase; dias: number } | null {
  const p = PACOTE.provas.find((x) => x.id === prova)!;
  const f = fasesDe(p, datas).map((fase) => ({ fase, dias: diasPara(fase.data, agora) })).filter((x) => x.dias >= 0).sort((a, b) => a.dias - b.dias)[0];
  return f ? { prova: p, ...f } : null;
}
