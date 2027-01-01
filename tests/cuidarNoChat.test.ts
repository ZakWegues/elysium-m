import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { alvoDoCuidado, pedidoPeloShizuku, pediuPeloShizuku, pediuQueFaca } from "../src/lib/cuidarNoChat";

/** O pedido de arrumar o celular feito no chat da Ely, em vez do Lume. */
const eh = (t: string) => /som.*baixo|bateria.*acabando|celular.*esquentando/.test(t);

describe("pedir à Ely para arrumar o celular", () => {
  it("o pedido direto vale na hora", () => {
    expect(alvoDoCuidado("meu celular está com o som baixo", [], eh)).toBe("meu celular está com o som baixo");
    expect(alvoDoCuidado("minha bateria tá acabando", [], eh)).toBe("minha bateria tá acabando");
  });
  it("som sem dizer de onde não é do celular", () => {
    expect(alvoDoCuidado("o som do jogo tá baixo", [], eh)).toBeNull();
  });
  it("'faz você, via shinzuko' é o pedido de antes", () => {
    const antes = ["oi", "meu celular está com o som baixo"];
    expect(alvoDoCuidado("Faz você, via shinzuko", antes, eh)).toBe(antes[1]);
    expect(alvoDoCuidado("resolve isso pra mim", antes, eh)).toBe(antes[1]);
    expect(alvoDoCuidado("valeu", antes, eh)).toBeNull();
    expect(alvoDoCuidado("faz você", ["me conta uma piada"], eh)).toBeNull();
  });
  it("reconhece o Shizuku escrito de qualquer jeito", () => {
    for (const t of ["pelo shizuku", "via shinzuko", "usa o Shinzuku", "com o xizuku"]) expect(pediuPeloShizuku(t), t).toBe(true);
    expect(pediuPeloShizuku("usa o Spotify")).toBe(false);
  });
  it("perguntar do Shizuku não é mandar fazer", () => {
    expect(alvoDoCuidado("o que é o shizuku?", ["meu celular está com o som baixo"], eh)).toBeNull();
  });
  it("o que não é cuidado vai para o Lume fazer", () => {
    expect(pedidoPeloShizuku("desliga o NFC via shizuku", ["oi"])).toBe("desliga o NFC via shizuku");
    expect(pedidoPeloShizuku("Faz você, via shinzuko", ["desliga o NFC do celular"])).toBe("desliga o NFC do celular");
    expect(pedidoPeloShizuku("desliga o NFC", ["oi"])).toBeNull();
    expect(pedidoPeloShizuku("faz via shizuku", [])).toBeNull();
  });
  it("conversa comum não é ordem de fazer", () => {
    for (const t of ["faz sentido", "faz tempo que não jogo", "faz um resumo do capítulo 3", "você fez a lição?"]) expect(pediuQueFaca(t), t).toBe(false);
    for (const t of ["faz você", "então faz aí", "resolve pra mim", "faz isso", "arruma você mesma"]) expect(pediuQueFaca(t), t).toBe(true);
  });
});

describe("a Ely no mudo", () => {
  it("nenhuma fala que começa sozinha escapa do mudo", () => {
    for (const f of ["src/screens/ChatScreen.tsx", "src/screens/ControlScreen.tsx", "src/components/lume/useConversaDoLume.ts"]) {
      // "Ouvir" é um toque dele: continua falando.
      const s = readFileSync(f, "utf8").split("\n").filter((l) => !l.includes("'Ouvir'"));
      expect(s.filter((l) => /(?<![\w.])falar\(/.test(l)), f).toEqual([]);
      expect(s.filter((l) => /abrirFalaAntecipada\(/.test(l) && !l.includes("elyMuda()")), f).toEqual([]);
    }
  });
});
