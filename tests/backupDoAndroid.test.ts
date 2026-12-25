import { readFileSync } from 'node:fs';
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
});
