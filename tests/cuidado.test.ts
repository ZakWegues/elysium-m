import { readFileSync } from "fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ StyleSheet: { create: (x: unknown) => x } }));

/** O cuidado do celular mora no Kotlin. Aqui as expressões dele rodam de verdade, lidas do próprio arquivo. */
const kt = readFileSync("modules/lume/android/src/main/java/expo/modules/lume/Cuidado.kt", "utf8").replace(/\r\n/g, "\n");
const pegar = (depois: string, flags = ""): RegExp => {
  const i = kt.indexOf(depois), m = /Regex\("((?:[^"\\]|\\.)*)"\)/.exec(kt.slice(i));
  if (i < 0 || !m) throw new Error(`não achei ${depois}`);
  const fonte = JSON.parse(`"${m[1]}"`) as string, soltas = /^\(\?(\w+)\)/.exec(fonte);
  return new RegExp(soltas ? fonte.slice(soltas[0].length) : fonte, flags + (soltas?.[1] ?? ""));
};
const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

describe("cuidado do celular", () => {
  const frase = pegar("private val FRASE"), fora = pegar("private val FORA"), pede = (t: string) => frase.test(norm(t)) && !fora.test(norm(t));
  it("entende reclamação de bateria e de calor", () => {
    for (const t of ["minha bateria tá acabando rápido", "meu celular tá esquentando", "o que tá gastando minha bateria?", "economiza bateria aí", "esfria meu celular", "a bateria não dura nada"]) expect(pede(t), t).toBe(true);
  });
  it("não toma para si recado, lembrete nem o PC", () => {
    for (const t of ["manda pra Ana que minha bateria tá acabando", "me lembra de comprar bateria quando acabar", "meu pc tá esquentando", "abre o YouTube", "quanto de bateria eu tenho"]) expect(pede(t), t).toBe(false);
  });
  it("entende som baixo e não confunde com ordem de abaixar", () => {
    const som = pegar("private val SOM"), manda = pegar("private val MANDA"), pedeSom = (t: string) => som.test(norm(t)) && !manda.test(norm(t)) && !fora.test(norm(t));
    for (const t of ["To sentindo meu celular com o som meio baixo, mesmo estando no dolby atmos, e volume no máximo. Tem como me ajudar a resolver?", "o som do celular tá muito baixo", "volume do celular fraco demais", "o áudio tá abafado"]) expect(pedeSom(t), t).toBe(true);
    for (const t of ["deixa o som baixo", "abaixa o volume", "bota o volume do celular baixinho", "o som do pc tá baixo", "aumenta o volume", "que som é esse?"]) expect(pedeSom(t), t).toBe(false);
  });
  it("entende 'ajeita meu celular'", () => {
    for (const t of ["ajeita meu celular", "otimiza o celular aí", "arruma o meu celular"]) expect(pede(t), t).toBe(true);
    for (const t of ["arruma meu quarto", "ajeita o texto do trabalho"]) expect(pede(t), t).toBe(false);
  });
  it("lê quem gastou no relatório do Android novo e no do antigo", () => {
    const t = "  Estimated power use (mAh):\n    Capacity: 6000, Computed drain: 1200\n    UID u0a245: 312.5 fg: 200 bg: 100 ( screen=10 cpu=5 )\n    UID 1000: 80.1 ( cpu=80 )\n    Uid u0a12: 4.25 ( cpu=4.25 )\n  u0a245:\n    Wake lock x";
    const l = [...t.matchAll(pegar("fun lerBateria", "g"))].map((m) => [m[1] ? Number(m[1]) + 10000 : Number(m[2]), parseFloat(m[3])]);
    expect(l).toEqual([[10245, 312.5], [1000, 80.1], [10012, 4.25]]);
  });
  it("lê o processador de agora por app", () => {
    const t = "Load: 1.2 / 2.3\n  42% 1234/com.app.video: 30% user + 12% kernel\n  6.5% 99/com.app.video:servico: 6% user\n  +0% 7/kworker/0:1: 0% user\n100% TOTAL: 50% user";
    expect([...t.matchAll(pegar("fun lerProcessador", "g"))].map((m) => [m[2], Number(m[1])])).toEqual([["com.app.video", 42], ["com.app.video", 6.5], ["kworker", 0]]);
  });
  it("mensagem e escola nunca são segurados; o resto pode", () => {
    const nunca = pegar("private val NUNCA"), essencial = pegar("private val ESSENCIAL");
    for (const p of ["com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "com.discord", "com.instagram.android", "com.google.android.apps.classroom", "com.microsoft.teams"]) expect(nunca.test(p), p).toBe(true);
    for (const p of ["com.zhiliaoapp.musically", "com.spotify.music", "com.android.chrome"]) { expect(nunca.test(p), p).toBe(false); expect(essencial.test(p), p).toBe(false); }
    for (const p of ["android", "com.android.systemui", "com.google.android.gms", "com.miui.home", "moe.shizuku.privileged.api"]) expect(essencial.test(p), p).toBe(true);
  });
  it("nenhum comando do Shizuku é montado com texto de fora sem conferir o nome do app", () => {
    expect(kt).not.toMatch(/"sh",\s*"-c"/);
    expect(pegar("private val NOME").source).toBe("[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+");
  });
});
