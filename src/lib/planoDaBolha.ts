/**
 * 15/12: o plano que a resposta da Ely criou ou mudou — o chat desenha um cartão com "Abrir" (o
 * dono, com pressa, via só "Plano criado" e tinha de ir caçar na aba Hoje).
 */
export type PlanoDaBolha = { id: string; titulo: string; emoji: string; modelo: string; feitos: number; total: number; linhaDoTotal?: string; secoes: { nome: string; n: number }[] };

/** Lê o campo `plano` da resposta do PC (PC antigo não manda). Pura. */
export function lerPlano(v: unknown): { plano?: PlanoDaBolha } {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.titulo !== 'string') return {};
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  return {
    plano: {
      id: o.id, titulo: o.titulo.slice(0, 80), emoji: typeof o.emoji === 'string' ? o.emoji.slice(0, 4) : '📋',
      modelo: typeof o.modelo === 'string' ? o.modelo : 'fichas', feitos: n(o.feitos), total: n(o.total),
      ...(typeof o.linhaDoTotal === 'string' ? { linhaDoTotal: o.linhaDoTotal.slice(0, 80) } : {}),
      secoes: Array.isArray(o.secoes) ? (o.secoes as { nome?: unknown; n?: unknown }[]).filter((s) => typeof s?.nome === 'string').slice(0, 8).map((s) => ({ nome: String(s.nome).slice(0, 30), n: n(s.n) })) : [],
    },
  };
}
