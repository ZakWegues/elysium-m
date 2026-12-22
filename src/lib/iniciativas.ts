/**
 * 21/12 — a Ely puxa conversa: o controle fica no PC (`iniciativas.*`), que decide o que dizer. Aqui
 * é a parte pura e os tipos, usados na conversa (Gostei / Não gostei) e em Ajustes → Notificações.
 */
export type ControleDosAvisos = {
  porDia: number;
  hoje: number;
  semAssuntos: string[];
  tipos: { tipo: string; rotulo: string; ligado: boolean }[];
  recentes: { id: string; texto: string; em: number; assunto?: string; op?: 'gostou' | 'nao' }[];
};

/** A fala dela que abre o Chat; com `iniciativa`, foi ela que puxou assunto (e dá para avaliar). */
export type FalaDaEly = string | { texto: string; iniciativa?: string };

/** O id da iniciativa no `ref` da notificação (`ely:i:<id>`). As outras falas dela não têm. Pura. */
export function iniciativaDoRef(ref: unknown): string | undefined {
  const m = typeof ref === 'string' ? /^ely:i:(.{1,200})$/.exec(ref) : null;
  return m ? m[1] : undefined;
}

/** A bolha da fala dela. Pura. */
export function bolhaDaFala(f: FalaDaEly, agora = Date.now()) {
  const x = typeof f === 'string' ? { texto: f } : f;
  return { id: `ely-${agora}`, from: 'reply' as const, text: x.texto, ts: agora, ...(x.iniciativa ? { iniciativa: x.iniciativa } : {}) };
}
