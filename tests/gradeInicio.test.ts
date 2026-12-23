import { describe, expect, it } from "vitest";
import { encaixar, lerArranjo, levarPara, proximoTam, tamPorPerto, type Item, type Tam } from "../src/lib/gradeInicio";

const V = 12, M = { largura: 360, vao: V };
const meio = (id: string, alt = 228): Item => ({ id, col: 1, alt }), largo = (id: string, alt = 108): Item => ({ id, col: 2, alt });
const semSobrepor = (itens: Item[]) => {
  const l = Object.values(encaixar(itens, V).lugar).filter((x) => x.alt > 0);
  return l.every((a, i) => l.every((b, j) => i === j || a.col + a.largo <= b.col || b.col + b.largo <= a.col || a.y + a.alt + V <= b.y || b.y + b.alt + V <= a.y));
};

describe("grade da Início (23/12)", () => {
  it("dois meios ficam lado a lado e o largo vem embaixo", () => {
    const { lugar, altura } = encaixar([meio("a"), meio("b"), largo("c")], V);
    expect(lugar.a).toMatchObject({ col: 0, y: 0 });
    expect(lugar.b).toMatchObject({ col: 1, y: 0 });
    expect(lugar.c).toMatchObject({ col: 0, y: 240 });
    expect(altura).toBe(348);
  });
  it("o meio vai para a coluna mais curta e o que ele pôs embaixo não sobe", () => {
    const { lugar } = encaixar([meio("a"), meio("b", 108), meio("c", 108), largo("d"), meio("e", 108)], V);
    expect(lugar.c).toMatchObject({ col: 1, y: 120 });
    expect(lugar.e).toMatchObject({ col: 0, y: 360 });
  });
  it("nunca há um em cima do outro, com qualquer mistura", () => {
    let s = 7;
    const sorte = (n: number) => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
    for (let k = 0; k < 300; k++) {
      const itens = Array.from({ length: 1 + sorte(14) }, (_, i): Item => ({ id: `i${i}`, col: sorte(2) ? 1 : 2, alt: [0, 108, 228, 60 + sorte(300)][sorte(4)]! }));
      expect(semSobrepor(itens)).toBe(true);
    }
  });
  it("quem não desenha nada não deixa buraco", () => {
    expect(encaixar([largo("a", 0), largo("b")], V).lugar.b!.y).toBe(0);
  });
  it("arrastar leva para o lado e para baixo; perto do lugar, fica", () => {
    const itens = [meio("a"), meio("b"), largo("c")];
    expect(levarPara(itens, "a", { x: 270, y: 110 }, M)).toEqual(["b", "a", "c"]);
    expect(levarPara(itens, "a", { x: 95, y: 340 }, M)).toEqual(["b", "c", "a"]);
    expect(levarPara(itens, "a", { x: 100, y: 120 }, M)).toEqual(["a", "b", "c"]);
  });
  it("puxar o canto escolhe o tamanho mais parecido, só entre os que o widget tem", () => {
    const med = (t: Tam) => ({ w: t === "p" || t === "m" ? 174 : 360, h: t === "p" || t === "l" ? 108 : 228 });
    expect(tamPorPerto(["p", "m", "l", "g"], 340, 120, med)).toBe("l");
    expect(tamPorPerto(["p", "m", "l", "g"], 200, 210, med)).toBe("m");
    expect(tamPorPerto(["l", "g"], 170, 100, med)).toBe("l");
    expect(proximoTam(["p", "m", "g"], "g")).toBe("p");
  });
  it("o arranjo antigo é aproveitado", () => {
    const tams = { clima: ["m", "p", "l"], musica: ["m", "p", "l", "g"], dia: ["a", "l"], listas: ["a", "p"] } as Record<string, Tam[]>;
    const v = lerArranjo({ versao: 3, ordem: ["musica", "clima", "sumiu"], ocultos: ["clima"], fixos: ["clima"], tamanhos: { musica: { col: 1, alt: 240 }, clima: { col: 0.5, alt: 100 }, dia: { col: 0.5 } } }, tams, ["clima", "musica", "dia"]);
    expect(v).toEqual({ versao: 4, ordem: ["clima", "musica", "dia", "listas"], ocultos: ["clima", "listas"], tam: { musica: "g", clima: "p" } });
    expect(lerArranjo(v, tams, ["clima", "musica", "dia"])).toEqual(v);
  });
});
