/** Peças do gerador de matemática: o sorteio com semente, o jeito de escrever número e o formato da questão. */

export type NivelMat = 1 | 2 | 3;

export interface Sorteio {
  int: (de: number, ate: number) => number;
  um: <T>(lista: readonly T[]) => T;
  outros: <T>(lista: readonly T[], n: number) => T[];
}

/** O que um tipo devolve: número (com o jeito de escrever) ou texto pronto. */
export type Bruta =
  | { e: string; certa: number; erradas: number[]; x: string; f?: (n: number) => string; passo?: number }
  | { e: string; certa: string; erradas: string[]; x: string };

export function sorteio(semente: number): Sorteio {
  let s = semente >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (de: number, ate: number) => de + Math.floor(r() * (ate - de + 1));
  const outros = <T,>(lista: readonly T[], n: number) => {
    const l = [...lista];
    for (let i = l.length - 1; i > 0; i--) { const j = int(0, i); [l[i], l[j]] = [l[j]!, l[i]!]; }
    return l.slice(0, n);
  };
  return { int, um: (lista) => lista[int(0, lista.length - 1)]!, outros };
}

/** 1234.5 → "1.234,5" (até 2 casas, sem depender do idioma do aparelho). */
export function num(n: number): string {
  const v = Math.round(n * 100) / 100;
  const [i, d] = Math.abs(v).toString().split('.');
  return `${v < 0 ? '−' : ''}${i!.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${d ? `,${d}` : ''}`;
}
export const reais = (n: number) => {
  const v = Math.round(n * 100) / 100;
  const t = num(v);
  return `R$ ${/,\d$/.test(t) ? `${t}0` : t}`;
};
export const pct = (n: number) => `${num(n)}%`;
export const de = (u: string) => (n: number) => `${num(n)} ${u}`;
export const mdc = (a: number, b: number): number => (b ? mdc(b, a % b) : a);
export const fracao = (a: number, b: number) => { const m = mdc(a, b); return b / m === 1 ? `${a / m}` : `${a / m}/${b / m}`; };
export const comb = (n: number, p: number) => { let r = 1; for (let i = 1; i <= p; i++) r = (r * (n - p + i)) / i; return Math.round(r); };
export const sinal = (n: number) => (n < 0 ? `− ${num(-n)}` : `+ ${num(n)}`);
export const variacao = (n: number) => (n === 0 ? 'nenhuma variação' : n > 0 ? `aumento de ${pct(n)}` : `queda de ${pct(-n)}`);

export type Gera = (s: Sorteio, nivel: NivelMat) => Bruta;

export function sup(n: number): string { return String(n).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join(''); }
export function sub(n: number): string { return n === 10 ? '' : String(n).split('').map((d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]).join(''); }
