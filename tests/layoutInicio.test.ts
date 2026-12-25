import { describe, expect, it } from "vitest";
import { CARDS_PADRAO_V2, layoutV3, migrarLayout, resumoDaInicio } from "../src/lib/layoutInicio";

describe("Início (fase 22)", () => {
  it("cinco cards de fábrica", () => {
    expect([...CARDS_PADRAO_V2]).toEqual(["sugestoes", "hoje", "computador", "musica", "atalhos"]);
  });
  it("migração única: sem a flag, descarta o layout salvo e grava a flag", () => {
    expect(migrarLayout(null, '{"ordem":["energia"]}')).toEqual({ usar: null, gravarFlag: true, apagarSalvo: true });
    expect(migrarLayout(null, null)).toEqual({ usar: null, gravarFlag: true, apagarSalvo: false });
  });
  it("com a flag, o layout salvo vale como sempre", () => {
    expect(migrarLayout("1", '{"ordem":["hoje"]}')).toEqual({ usar: '{"ordem":["hoje"]}', gravarFlag: false, apagarSalvo: false });
  });
  it("linha de estado única", () => {
    expect(resumoDaInicio(0, null)).toBe("");
    expect(resumoDaInicio(1, null)).toBe(" · 1 lembrete");
    expect(resumoDaInicio(3, 21.6)).toBe(" · 3 lembretes · 22° lá fora");
    expect(resumoDaInicio(0, 18)).toBe(" · 18° lá fora");
  });
});

describe("Início nova (22/12)", () => {
  it("o arranjo dele é aproveitado: vivos na frente, o resto na ordem dele", () => {
    const v = layoutV3({ ordem: ["listas", "sugestoes", "hoje", "computador", "atalhos", "energia"], ocultos: ["energia", "clima"], fixos: ["clima", "listas"], tamanhos: { musica: { alt: 300 }, listas: { col: 0.5 } } });
    expect(v.ordem).toEqual(["clima", "musica", "dia", "academia", "rapida", "computador", "jogos", "listas", "sugestoes", "hoje", "atalhos", "energia"]);
    expect(v.ocultos).toEqual(["energia", "sugestoes", "hoje"]);
    expect(v.fixos).toEqual(["listas"]);
    expect(v.tamanhos).toEqual({ listas: { col: 0.5 } });
  });
  it("só acontece uma vez: depois vale o que ele escolher", () => {
    const dele = { ordem: ["hoje", "clima"], ocultos: ["dia"], versao: 3 };
    expect(layoutV3(dele)).toBe(dele);
  });
});
