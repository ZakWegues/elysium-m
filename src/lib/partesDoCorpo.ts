import type { CopiaAcademia } from './rpc';
import { guiaDe } from './academiaExtras';
import { norm } from './treinoAtivo';

/**
 * 22/12: qual parte do corpo é o ícone de um treino, de um exercício ou de um músculo (o dono: "um
 * bracinho se for braço, uma perna pra perna"). Só a escolha mora aqui, pura e igual nos dois
 * aparelhos; as imagens são `assets/corpo/<parte>.webp` (scripts/gerar-icones-do-corpo.py).
 */
export const PARTES = [
  'peito', 'costas', 'trapezio', 'ombros', 'biceps', 'triceps', 'abdomen', 'gluteos', 'quadriceps', 'posteriores', 'adutores', 'panturrilhas', 'cardio',
] as const;
export type Parte = (typeof PARTES)[number];

/** O nome do músculo (do catálogo ou escrito no nome do treino) e o ícone dele. */
const MUSCULO: [RegExp, Parte][] = [
  [/\bpeito(?:ral|rais)?\b/, 'peito'],
  [/\b(?:costas?|dorsa(?:l|is)|lombar)\b/, 'costas'],
  [/\btrapezios?\b/, 'trapezio'],
  [/\b(?:ombros?|deltoides?)\b/, 'ombros'],
  [/\btriceps\b/, 'triceps'],
  [/\b(?:biceps|bracos?|antebracos?)\b/, 'biceps'],
  [/\b(?:abdomen|abdomina(?:l|is)|abs|core)\b/, 'abdomen'],
  [/\b(?:gluteos?|bumbum)\b/, 'gluteos'],
  [/\b(?:posterior(?:es)?(?! d[eo] ombro)|isquiotibiais)\b/, 'posteriores'],
  [/\b(?:quadriceps|pernas?|coxas?|inferior(?:es)?|legs?)\b/, 'quadriceps'],
  [/\badutor(?:es|a)?\b/, 'adutores'],
  [/\b(?:panturrilhas?|gemeos)\b/, 'panturrilhas'],
  [/\b(?:cardio|aerobicos?|corrida|esteira|bicicleta|bike|eliptico)\b/, 'cardio'],
];

/** O exercício pelo jeito de fazer, para o que não está no catálogo. A primeira regra que casa vale. */
const EXERCICIO: [RegExp, Parte][] = [
  [/\b(?:esteira|corrida|correr|caminhada|bicicleta|bike|eliptico|transport|escada|pular corda)\b/, 'cardio'],
  [/crucifixo inverso|voador inverso|face ?pull|remada alta|elevacao (?:lateral|frontal)|desenvolvimento|arnold/, 'ombros'],
  [/encolhimento/, 'trapezio'],
  [/gluteo|elevacao pelvica|hip thrust|abdutora|abducao/, 'gluteos'],
  [/triceps|\btesta\b|frances|\bcoice\b|mergulho|paralelas?|supino fechado/, 'triceps'],
  [/supino|crucifixo|\bvoador\b|peck|cross ?over|flex(?:ao|oes)(?: de braco)?$/, 'peito'],
  [/\bstiff\b|flexora|terra romeno|bom dia/, 'posteriores'],
  [/puxada|puxador|remada|barra fixa|pull ?down|pull ?over|serrote|levantamento terra|\bterra\b|hiperextensao/, 'costas'],
  [/rosca/, 'biceps'],
  [/panturrilha|gemeos/, 'panturrilhas'],
  [/adutora|aducao/, 'adutores'],
  [/agachamento|leg ?press|extensora|\bhack\b|afundo|passada|avanco|bulgaro|sissy/, 'quadriceps'],
  [/prancha|abdominal|crunch|infra|obliquo/, 'abdomen'],
];

/** O músculo que aparece primeiro no texto ("Treino A: peito e bíceps" → peito). */
export function parteDoTexto(texto: string): Parte | null {
  const t = norm(texto);
  let melhor: { em: number; parte: Parte } | null = null;
  for (const [re, parte] of MUSCULO) {
    const em = t.search(re);
    if (em >= 0 && (!melhor || em < melhor.em)) melhor = { em, parte };
  }
  return melhor?.parte ?? null;
}

/** O ícone de um exercício: o músculo principal do catálogo ou, sem ele, o nome. */
export function parteDoExercicio(nome: string, primario?: string | null): Parte | null {
  const t = norm(nome);
  if (EXERCICIO[0][0].test(t)) return 'cardio';
  return (primario ? parteDoTexto(primario) : null) ?? EXERCICIO.find(([re]) => re.test(t))?.[1] ?? parteDoTexto(nome);
}

/** O ícone de um treino: o músculo do nome ou, sem ele, o que tem mais séries. */
export function parteDoTreino(t: { nome: string; exercicios: { nome: string; series: number | unknown[] }[] }, copia: CopiaAcademia | null): Parte | null {
  const doNome = parteDoTexto(t.nome);
  if (doNome) return doNome;
  const soma = new Map<Parte, number>();
  for (const e of t.exercicios) {
    const p = parteDoExercicio(e.nome, guiaDe(copia, e.nome)?.primarios[0]);
    if (p) soma.set(p, (soma.get(p) ?? 0) + (typeof e.series === 'number' ? e.series : e.series.length));
  }
  return [...soma].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
