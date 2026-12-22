/**
 * 21/12 — a revisão inteligente dos cartões: o FSRS-6 (o algoritmo que o Anki usa), num arquivo só e
 * sem biblioteca. Cada cartão guarda a **estabilidade** (em quantos dias a chance de lembrar cai para
 * 90%) e a **dificuldade** (1 a 10); a resposta muda as duas e diz o dia de voltar. Conferido contra os
 * exemplos do py-fsrs (tests/fsrs.test.ts). O PC usa a mesma cópia (scripts/copiar-do-celular.mjs).
 */

/** 1 Errei · 2 Difícil · 3 Bom · 4 Fácil. */
export type Nota = 1 | 2 | 3 | 4;
export type Memoria = { s: number; d: number };
/** O que a revisão lê e escreve num cartão. `caixa` é a de antes (1 a 5), mantida para o app antigo. */
export type CartaoRever = { caixa: number; proxima: string; s?: number; d?: number; ultimo?: string; acertos?: number; erros?: number };

const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const DECAI = -W[20]!;
const FATOR = 0.9 ** (1 / DECAI) - 1;
const MAX_DIAS = 365;
/** Quantos cartões por dia, para o atraso não virar uma montanha. */
export const POR_DIA = 20;

const limitar = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const estavel = (s: number) => Math.max(0.001, s);
const dificuldadeInicial = (n: number) => W[4]! - Math.exp(W[5]! * (n - 1)) + 1;

/** A chance (0 a 1) de lembrar depois de `dias`. Pura. */
export const chanceDeLembrar = (s: number, dias: number): number => (1 + (FATOR * dias) / s) ** DECAI;

/** A memória depois da resposta. `m` null = primeira vez; `dias` = desde a última revisão. Pura. */
export function depoisDaResposta(m: Memoria | null, nota: Nota, dias: number): Memoria {
  if (!m) return { s: estavel(W[nota - 1]!), d: limitar(dificuldadeInicial(nota), 1, 10) };
  const { s, d } = m;
  let novo: number;
  if (dias < 1) {
    // No mesmo dia: ajuste curto (acertar nunca piora).
    const f = Math.exp(W[17]! * (nota - 3 + W[18]!)) * s ** -W[19]!;
    novo = s * (nota >= 2 ? Math.max(1, f) : f);
  } else {
    const r = chanceDeLembrar(s, dias);
    novo = nota === 1
      ? Math.min(W[11]! * d ** -W[12]! * ((s + 1) ** W[13]! - 1) * Math.exp((1 - r) * W[14]!), s / Math.exp(W[17]! * W[18]!))
      : s * (1 + Math.exp(W[8]!) * (11 - d) * s ** -W[9]! * (Math.exp((1 - r) * W[10]!) - 1) * (nota === 2 ? W[15]! : 1) * (nota === 4 ? W[16]! : 1));
  }
  const andou = d + ((10 - d) * -(W[6]! * (nota - 3))) / 9;
  return { s: estavel(novo), d: limitar(W[7]! * dificuldadeInicial(4) + (1 - W[7]!) * andou, 1, 10) };
}

/** Em quantos dias voltar: quando a chance de lembrar chega a 90%. Pura. */
export const diasAteVoltar = (s: number): number => limitar(Math.round(s), 1, MAX_DIAS);

const numeroDoDia = (dia: string) => { const [a, m, d] = dia.split('-').map(Number); return Date.UTC(a!, m! - 1, d!) / 86_400_000; };
const diaDoNumero = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);
export const somarAoDia = (dia: string, n: number): string => diaDoNumero(numeroDoDia(dia) + n);

const DIAS_DA_CAIXA = [1, 3, 7, 14, 30];

/**
 * A memória do cartão. Quem veio das 5 caixas e já foi revisado entra com o intervalo da caixa como
 * estabilidade e a dificuldade pela parte que errou; nada se perde. null = nunca revisado. Pura.
 */
export function memoriaDoCartao(c: CartaoRever): (Memoria & { ultimo: string }) | null {
  if (c.s && c.d && c.ultimo) return { s: c.s, d: c.d, ultimo: c.ultimo };
  const feitas = (c.acertos ?? 0) + (c.erros ?? 0);
  if (!feitas && c.caixa <= 1) return null;
  const dias = DIAS_DA_CAIXA[limitar(c.caixa, 1, 5) - 1]!;
  const facil = dificuldadeInicial(3), dificil = dificuldadeInicial(1);
  return { s: dias, d: facil + (dificil - facil) * (feitas ? (c.erros ?? 0) / feitas : 0), ultimo: somarAoDia(c.proxima, -dias) };
}

const caixaDe = (dias: number) => (dias <= 1 ? 1 : dias <= 3 ? 2 : dias <= 7 ? 3 : dias <= 14 ? 4 : 5);

/** Daqui a quantos dias o cartão volta com cada resposta (Errei = amanhã; Fácil sempre depois de Bom). Pura. */
export function voltaEm(c: CartaoRever, hoje: string): Record<Nota, number> {
  const m = memoriaDoCartao(c), dias = m ? Math.max(0, numeroDoDia(hoje) - numeroDoDia(m.ultimo)) : 0;
  const de = (n: Nota) => diasAteVoltar(depoisDaResposta(m, n, dias).s);
  const bom = de(3), dificil = Math.min(de(2), bom);
  return { 1: 1, 2: dificil, 3: bom, 4: Math.min(MAX_DIAS, Math.max(de(4), bom + 1)) };
}

/** O cartão depois da resposta. Pura. */
export function responder<C extends CartaoRever>(c: C, nota: Nota, hoje: string): C {
  const m = memoriaDoCartao(c), dias = m ? Math.max(0, numeroDoDia(hoje) - numeroDoDia(m.ultimo)) : 0;
  const novo = depoisDaResposta(m, nota, dias), volta = voltaEm(c, hoje)[nota];
  const cinco = (x: number) => Math.round(x * 1e5) / 1e5;
  return { ...c, s: cinco(novo.s), d: cinco(novo.d), ultimo: hoje, proxima: somarAoDia(hoje, volta), caixa: caixaDe(volta), acertos: (c.acertos ?? 0) + (nota > 1 ? 1 : 0), erros: (c.erros ?? 0) + (nota === 1 ? 1 : 0) };
}

/** Os vencidos, do que está mais perto de sumir da memória para o mais firme; os nunca vistos por último. Pura. */
export function vencidos<C extends CartaoRever>(lista: readonly C[], hoje: string): C[] {
  const chance = (c: C) => { const m = memoriaDoCartao(c); return m ? chanceDeLembrar(m.s, Math.max(0, numeroDoDia(hoje) - numeroDoDia(m.ultimo))) : 2; };
  return lista.filter((c) => c.proxima <= hoje).map((c) => [chance(c), c] as const).sort((a, b) => a[0] - b[0] || a[1].proxima.localeCompare(b[1].proxima)).map((x) => x[1]);
}

/** Os de hoje, até o limite do dia (conta os que ele já respondeu hoje). `mais` = quantos além. Pura. */
export function paraHoje<C extends CartaoRever>(lista: readonly C[], hoje: string, mais = 0): C[] {
  const feitos = lista.filter((c) => c.ultimo === hoje).length;
  return vencidos(lista, hoje).slice(0, mais || Math.max(0, POR_DIA - feitos));
}

/** "amanhã", "em 4 dias", "em 3 semanas", "em 5 meses". Pura. */
export function emQuanto(dias: number): string {
  if (dias <= 1) return 'amanhã';
  if (dias < 14) return `em ${dias} dias`;
  if (dias < 60) return `em ${Math.round(dias / 7)} semanas`;
  return `em ${Math.round(dias / 30)} meses`;
}
