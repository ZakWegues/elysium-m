/**
 * 23/12 — a grade da Início: onde cada widget fica, que tamanho tem e para onde vai quando se arrasta.
 * Pura e testada em tests/gradeInicio.test.ts; o PC usa a mesma, copiada.
 *
 * Duas colunas. Cada widget ocupa um dos tamanhos abaixo e entra sempre depois do que já está na
 * coluna: nenhum fica em cima do outro, e quem ele levou para baixo não volta sozinho para cima.
 */
export type Tam = 'p' | 'm' | 'l' | 'g' | 'a';
/** Colunas e linhas. `a` = a largura toda, com a altura do conteúdo. */
export const FORMA: Record<Tam, { col: 1 | 2; lin: 0 | 1 | 2 }> = {
  p: { col: 1, lin: 1 }, m: { col: 1, lin: 2 }, l: { col: 2, lin: 1 }, g: { col: 2, lin: 2 }, a: { col: 2, lin: 0 },
};
export const NOME_DO_TAM: Record<Tam, string> = { p: 'pequeno', m: 'alto', l: 'largo', g: 'grande', a: 'completo' };

export interface Item { id: string; col: 1 | 2; alt: number }
export interface Lugar { col: 0 | 1; y: number; largo: 1 | 2; alt: number }
export interface Encaixe { lugar: Record<string, Lugar>; altura: number }

/** Na ordem dada: o meio vai para a coluna mais curta, o largo vai embaixo das duas. Altura zero não ocupa espaço. */
export function encaixar(itens: readonly Item[], vao: number): Encaixe {
  const fim = [0, 0], lugar: Record<string, Lugar> = {};
  for (const i of itens) {
    const col = i.col === 1 && fim[1]! < fim[0]! ? 1 : 0;
    const y = i.col === 2 ? Math.max(fim[0]!, fim[1]!) : fim[col]!;
    lugar[i.id] = { col, y, largo: i.col, alt: Math.max(0, i.alt) };
    if (i.alt <= 0) continue;
    if (i.col === 2) fim[0] = fim[1] = y + i.alt + vao; else fim[col] = y + i.alt + vao;
  }
  return { lugar, altura: Math.max(0, Math.max(fim[0]!, fim[1]!) - vao) };
}

export interface Medidas { largura: number; vao: number }
const larguraDe = (l: 1 | 2, m: Medidas) => (l === 2 ? m.largura : (m.largura - m.vao) / 2);
const centro = (l: Lugar, m: Medidas) => ({ x: l.col * ((m.largura + m.vao) / 2) + larguraDe(l.largo, m) / 2, y: l.y + l.alt / 2 });

/** A ordem que deixa `id` mais perto do dedo. Só muda com ganho claro, para não ficar pulando. */
export function levarPara(itens: readonly Item[], id: string, dedo: { x: number; y: number }, m: Medidas): string[] {
  const eu = itens.find((i) => i.id === id), resto = itens.filter((i) => i.id !== id), hoje = itens.map((i) => i.id);
  if (!eu) return hoje;
  const longe = (ordem: readonly Item[]) => { const c = centro(encaixar(ordem, m.vao).lugar[id]!, m); return Math.hypot(c.x - dedo.x, c.y - dedo.y); };
  let melhor = hoje, menor = longe(itens) - 14;
  for (let n = 0; n <= resto.length; n++) {
    const ordem = [...resto.slice(0, n), eu, ...resto.slice(n)], d = longe(ordem);
    if (d < menor) { menor = d; melhor = ordem.map((i) => i.id); }
  }
  return melhor;
}

/** O tamanho permitido mais parecido com o retângulo que o dedo desenhou. */
export function tamPorPerto(permitidos: readonly Tam[], w: number, h: number, medida: (t: Tam) => { w: number; h: number }): Tam {
  return permitidos.reduce((a, b) => { const x = medida(a), y = medida(b); return Math.hypot(y.w - w, y.h - h) < Math.hypot(x.w - w, x.h - h) ? b : a; });
}
export const proximoTam = (permitidos: readonly Tam[], t: Tam): Tam => permitidos[(permitidos.indexOf(t) + 1) % permitidos.length] ?? t;

export interface ArranjoDaGrade { versao: 4; ordem: string[]; ocultos: string[]; tam: Record<string, Tam> }
type Antigo = { ordem?: string[]; ocultos?: string[]; fixos?: string[]; tamanhos?: Record<string, { col?: number; alt?: number }>; tam?: Record<string, Tam>; versao?: number };

/** O arranjo gravado (de qualquer versão) no formato da grade: a ordem dele fica, o tamanho livre vira o mais parecido. */
export function lerArranjo(salvo: Antigo, tams: Record<string, readonly Tam[]>, padrao: readonly string[]): ArranjoDaGrade {
  const existe = (id: string) => id in tams;
  const fixos = salvo.versao === 4 ? [] : (salvo.fixos ?? []).filter(existe);
  const ordem = [...new Set([...fixos, ...(salvo.ordem ?? []).filter(existe)])];
  const novos = Object.keys(tams).filter((id) => !ordem.includes(id));
  for (const id of novos) {
    // Widget novo de fábrica entra depois do vizinho dele, não no fim da tela.
    const i = padrao.indexOf(id), antes = i > 0 ? padrao.slice(0, i).reverse().find((v) => ordem.includes(v)) : undefined;
    if (i < 0) ordem.push(id); else if (antes) ordem.splice(ordem.indexOf(antes) + 1, 0, id); else ordem.unshift(id);
  }
  const tam: Record<string, Tam> = {};
  for (const [id, t] of Object.entries(salvo.tam ?? {})) if (tams[id]?.includes(t)) tam[id] = t;
  if (salvo.versao !== 4) {
    for (const [id, t] of Object.entries(salvo.tamanhos ?? {})) {
      const baixo = (t.alt ?? 200) < 150, quer: Tam = t.col === 0.5 ? (baixo ? 'p' : 'm') : baixo ? 'l' : 'g';
      if (tams[id]?.includes(quer)) tam[id] = quer;
    }
  }
  return { versao: 4, ordem, ocultos: [...new Set([...(salvo.ocultos ?? []).filter(existe), ...novos.filter((id) => !padrao.includes(id))])], tam };
}
