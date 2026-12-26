import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const pasta = () => { const p = mkdtempSync(join(tmpdir(), "ely-")); copyFileSync("app.config.js", join(p, "app.config.cjs")); return p; };
const montar = (p: string) => createRequire(join(p, "x.cjs"))("./app.config.cjs")({ config: { name: "ELYSIUM", android: { package: "x", googleServicesFile: "./google-services.json" } } });

describe("montar o app num computador que não é o do dono", () => {
  it("sem o google-services.json, a configuração não aponta para um arquivo que não existe", () => {
    expect(montar(pasta())).toEqual({ name: "ELYSIUM", android: { package: "x" } });
  });
  it("com ele, nada muda", () => {
    const p = pasta(); writeFileSync(join(p, "google-services.json"), "{}");
    expect(montar(p).android.googleServicesFile).toBe("./google-services.json");
  });
  it("a montagem só encerra o java que é do Gradle", () => {
    const s = readFileSync("scripts/build-local.ps1", "utf8");
    expect(s).not.toMatch(/Get-Process\s+java/);
    expect(s).toMatch(/GradleDaemon/);
  });
});
