/**
 * 21/12 (Etapa 5) — o aviso curto no rodapé, de qualquer lugar do app ("Colado no PC",
 * "Não consegui marcar: …"). Ficava num `Alert`, que para tudo e pede um OK para uma frase.
 * Pergunta com escolha continua sendo `ConfirmDialog`/`Alert` com botões; isto é só aviso.
 * Quem mostra é o `AvisoGlobal` (App.tsx), por cima das telas e das gavetas.
 */
type Ouvinte = (texto: string) => void;
const ouvintes = new Set<Ouvinte>();

export function avisar(texto: string): void {
  const t = texto.trim();
  if (t) ouvintes.forEach((f) => f(t));
}

export function aoAvisar(f: Ouvinte): () => void {
  ouvintes.add(f);
  return () => { ouvintes.delete(f); };
}
