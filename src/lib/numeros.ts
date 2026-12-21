/** 20/12 (sistema de design): números digitados (kg, repetições) com vírgula. Puras. */

/** "42,5" → 42.5; vazio ou lixo → null. Pura. */
export function lerNumero(t: string): number | null {
  const n = Number(t.trim().replace(',', '.'));
  return t.trim() && Number.isFinite(n) ? n : null;
}

/** 42.5 → "42,5"; inteiro sem vírgula. Pura. */
export function mostrarNumero(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

/** Soma o passo sem sair do limite e sem erro de ponto flutuante. Pura. */
export function passar(atual: string, passo: number, min = 0, max = 9999): string {
  const n = lerNumero(atual) ?? 0;
  return mostrarNumero(Math.min(max, Math.max(min, Math.round((n + passo) * 100) / 100)));
}

