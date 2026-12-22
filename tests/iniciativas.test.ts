import { describe, expect, it } from "vitest";
import { bolhaDaFala, iniciativaDoRef } from "../src/lib/iniciativas";

describe("a Ely puxou conversa (21/12)", () => {
  it("só a iniciativa dela dá para avaliar; tarefa pronta e texto solto, não", () => {
    expect(iniciativaDoRef("ely:i:n:lancamento do modelo")).toBe("n:lancamento do modelo");
    expect(iniciativaDoRef("ely:tarefa-1")).toBeUndefined();
    expect(iniciativaDoRef(null)).toBeUndefined();
    expect(bolhaDaFala({ texto: "Vem chuva.", iniciativa: "w:1" }, 5)).toEqual({ id: "ely-5", from: "reply", text: "Vem chuva.", ts: 5, iniciativa: "w:1" });
    expect(bolhaDaFala("Como foi a prova?", 5)).toEqual({ id: "ely-5", from: "reply", text: "Como foi a prova?", ts: 5 });
  });
});
