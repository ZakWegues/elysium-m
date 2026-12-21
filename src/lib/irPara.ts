/**
 * 13/12 noite — "me leva para a página de monitorar o PC": a Ely (daqui ou do PC) pede uma página
 * do app e o App.tsx, que é quem troca de aba e abre os Ajustes, navega. `tela` vem de
 * `PAGINAS` em manualDoApp.ts: "pc/monitor", "ajustes/aparencia", "clima"…
 */
type Ouvinte = (tela: string) => void;
const ouvintes = new Set<Ouvinte>();

export function irPara(tela: string): void {
  ouvintes.forEach((f) => f(tela));
}

export function aoIrPara(f: Ouvinte): () => void {
  ouvintes.add(f);
  return () => { ouvintes.delete(f); };
}

/** 20/12: o ref de um aviso do PC que leva a uma página: "ir:pc/armazenamento" → "pc/armazenamento". Pura. */
export function telaDoRef(ref: unknown): string | null {
  const m = typeof ref === 'string' ? /^ir:([a-z]+(?:\/[a-z]+)?)$/.exec(ref) : null;
  return m ? m[1] : null;
}

/** "elysium://ir/pc/monitor" → "pc/monitor". Só letras e barras. Pura. */
export function telaDoLink(url: string | undefined): string | null {
  const m = /^elysium:\/\/ir\/([a-z]+(?:\/[a-z]+)?)$/.exec(url ?? '');
  return m ? m[1] : null;
}
