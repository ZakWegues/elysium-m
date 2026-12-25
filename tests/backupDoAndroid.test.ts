import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

// 25/12: o token do aparelho (elysium_bolha) e a escuta de notificações iam no backup do Google.
const raiz = new URL('../', import.meta.url);
const ler = (p: string) => readFileSync(new URL(p, raiz), 'utf8');
const xml = (nome: string) => ler(`modules/lume/android/src/main/res/xml/${nome}.xml`);
const FORA = ['SecureStore', 'elysium_bolha.xml', 'elysium.notificacoes.xml'];
const excluidos = (t: string) => [...t.matchAll(/<exclude domain="sharedpref" path="([^"]+)"/g)].map((m) => m[1]);

describe('o backup do Android', () => {
  it('Android 11 ou menos: sem o cofre, o token e a escuta', () => {
    expect(excluidos(xml('elysium_backup'))).toEqual(FORA);
  });
  it('Android 12 ou mais: nem na nuvem, nem na troca de aparelho', () => {
    const t = xml('elysium_backup_extracao');
    for (const parte of ['cloud-backup', 'device-transfer']) {
      expect(excluidos(new RegExp(`<${parte}>[\\s\\S]*</${parte}>`).exec(t)?.[0] ?? ''), parte).toEqual(FORA);
    }
  });
  it('o plugin está ligado e aponta o app para essas regras', async () => {
    const plugins = (JSON.parse(ler('app.json')) as { expo: { plugins: (string | [string, unknown])[] } }).expo.plugins;
    expect(plugins).toContain('./plugins/withBackupRules');
    // Sem isto o plugin do cofre disputa as mesmas duas linhas do manifesto.
    expect(plugins).toContainEqual(['expo-secure-store', { configureAndroidBackup: false }]);
    const comRegras = createRequire(import.meta.url)('../plugins/withBackupRules.js') as (c: object) => { mods: { android: { manifest: (c: object) => Promise<{ modResults: { manifest: { application: { $: Record<string, string> }[] } } }> } } };
    const app = { $: { 'android:name': '.MainApplication' } as Record<string, string> };
    const c = comRegras({ name: 'x', slug: 'x' });
    await c.mods.android.manifest({ ...c, modRequest: {}, modResults: { manifest: { application: [app] } } });
    expect(app.$['android:fullBackupContent']).toBe('@xml/elysium_backup');
    expect(app.$['android:dataExtractionRules']).toBe('@xml/elysium_backup_extracao');
  });
});
