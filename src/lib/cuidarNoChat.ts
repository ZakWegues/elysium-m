/**
 * Arrumar o celular pelo chat da Ely (01/01). Quem mexe no aparelho é o Lume, e o chat mandava tudo
 * ao PC: "meu celular tá com o som baixo" voltava uma lista de dicas em vez do conserto.
 */
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const VIA = /\b(?:via|pelo|com|usa|use|usando)(?: o)? (?:sh?|x)i[mn]?[zs]u[kc][uo]\b/;
/** "Via shizuku", escrito de qualquer jeito. Pura. */
export const pediuPeloShizuku = (texto: string): boolean => VIA.test(norm(texto));

/** "Faz você", "resolve pra mim": a ordem de fazer o que já estava na conversa. Pura. */
export function pediuQueFaca(texto: string): boolean {
  const t = norm(texto);
  return t.length < 80 && (pediuPeloShizuku(t) || /^(?:(?:entao|ah|nao|ta|ok|sim|ely|mas|pode)[, ]+)*(?:faz|faca|fazer|resolve|resolva|arruma|arrume|ajeita|ajeite|conserta|conserte) (?:voce|vc|ce|tu|ai|isso|pra mim|para mim|por mim)\b/.test(t));
}

/** O pedido de arrumar o celular: o que ele escreveu agora ou o de antes ("faz você"). null = é outra conversa. Pura. */
export function alvoDoCuidado(texto: string, antes: string[], eh: (t: string) => boolean): string | null {
  // No chat, "o som tá baixo" pode ser do PC ou do jogo: só vale dizendo que é do celular.
  const daqui = (t: string) => eh(t) && (!/\b(som|volume|audio)\b/.test(norm(t)) || /\b(celular|telefone|aparelho)\b/.test(norm(t)));
  if (daqui(texto)) return texto;
  return pediuQueFaca(texto) ? [...antes].slice(-3).reverse().find(daqui) ?? null : null;
}

/** "Desliga o NFC via shizuku" ou só "faz via shizuku" (o pedido de antes): o que o Lume faz nos apps. null = não falou do Shizuku. Pura. */
export function pedidoPeloShizuku(texto: string, antes: string[]): string | null {
  if (!pediuPeloShizuku(texto)) return null;
  const resto = norm(texto).replace(VIA, ' ').replace(/[,.!]+/g, ' ').replace(/\s+/g, ' ').trim();
  return resto.split(' ').length < 2 || pediuQueFaca(resto) ? antes[antes.length - 1] ?? null : texto;
}
