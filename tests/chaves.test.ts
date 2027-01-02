import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";

/** As chaves que o celular vira sozinho moram no Kotlin. Aqui as expressões dele rodam de verdade, lidas do arquivo. */
const ler = (n: string) => readFileSync(`modules/lume/android/src/main/java/expo/modules/lume/${n}.kt`, "utf8").replace(/\r\n/g, "\n");
const kt = ler("Chaves"), shizu = ler("Shizu");
const regex = (fonte: string) => new RegExp(JSON.parse(`"${fonte}"`) as string);
const pegar = (nome: string) => { const m = new RegExp(`val ${nome} = Regex\\("((?:[^"\\\\]|\\\\.)*)"\\)`).exec(kt); if (!m) throw new Error(`não achei ${nome}`); return regex(m[1]); };
const inteira = (r: RegExp) => new RegExp(`^(?:${r.source})$`);
const regras = [...kt.matchAll(/Regra\(Regex\("((?:[^"\\]|\\.)*)"\), "(\w+)", "[^"]+", "(\w+)"(, true)?\)/g)].map((m) => ({ nome: inteira(regex(m[1])), chave: m[2], pagina: m[3], soAqui: !!m[4] }));
const qual = (t: string) => regras.find((r) => r.nome.test(t))?.chave;

describe("chaves do celular sem PC e sem IA", () => {
  it("cada nome cai na chave certa", () => {
    const casos = { "wi-fi": "wifi", wifi: "wifi", bluetooth: "bluetooth", "modo aviao": "aviao", "dados moveis": "dados", nfc: "nfc", localizacao: "local", "modo escuro": "escuro", "economia de bateria": "economia", "nao perturbe": "silencio", "rotacao automatica": "giro" };
    for (const [t, c] of Object.entries(casos)) expect(qual(t), t).toBe(c);
    for (const t of ["tv", "musica", "meu pai", "wifi da sala do vizinho"]) expect(qual(t), t).toBeUndefined();
  });
  it("toda chave tem comando no Shizuku e página de Configurações", () => {
    expect(regras).toHaveLength(10);
    for (const r of regras) { expect(shizu, r.chave).toContain(`"${r.chave}"`); expect(r.pagina).toMatch(/^[A-Z_]+$/); }
  });
  it("só dispensa a palavra celular o que um PC não tem", () => {
    expect(regras.filter((r) => r.soAqui).map((r) => r.chave).sort()).toEqual(["aviao", "dados", "giro", "nfc"]);
  });
  it("ligar e desligar não se confundem, e pedido do PC fica de fora", () => {
    const liga = inteira(pegar("LIGA")), desliga = inteira(pegar("DESLIGA"));
    expect(liga.test("liga o wifi")).toBe(true); expect(liga.test("desliga o wifi")).toBe(false);
    expect(desliga.test("desliga o wifi")).toBe(true); expect(desliga.test("liga o wifi")).toBe(false);
    expect(pegar("DO_PC").test("liga o wifi do pc")).toBe(true);
  });
});
