// O planeta da Ely (src/lib/planetaArte.ts) em PNG, para o que o Android desenha fora do app: a
// bolinha em cima dos outros apps (camadas, porque ela se mexe) e a figura da ilha e das
// notificações (inteiro). Mudou o desenho? Rode `node scripts/gerar-planeta.mjs` e gere um APK novo.
// Quem desenha é o Electron do repo do PC, numa janela que nunca aparece (igual ao gerar-icone.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const aqui = fileURLToPath(import.meta.url);
const raiz = path.join(path.dirname(aqui), '..');

async function gerar() {
  const { app, BrowserWindow } = await import('electron');
  const A = await import('../src/lib/planetaArte.ts');
  await app.whenReady();
  const janela = new BrowserWindow({ show: false });
  await janela.loadURL('about:blank');
  // Cada item: [svg, x, y, largura, altura, graus] num quadro de `l` × `a`.
  const pintar = async (arquivo, l, a, itens) => {
    const url = await janela.webContents.executeJavaScript(`(async () => {
      const c = document.createElement('canvas'); c.width = ${l}; c.height = ${a}; const x = c.getContext('2d');
      for (const [b64, px, py, w, h, graus] of ${JSON.stringify(itens.map(([s, x, y, w, h, g = 0]) => [Buffer.from(s.replace('<svg ', `<svg width="${w}" height="${h}" `)).toString('base64'), x, y, w, h, g]))}) {
        const i = new Image(); i.src = 'data:image/svg+xml;base64,' + b64; await i.decode();
        x.save(); x.translate(px + w / 2, py + h / 2); x.rotate(graus * Math.PI / 180); x.drawImage(i, -w / 2, -h / 2, w, h); x.restore();
      }
      return c.toDataURL('image/png');
    })()`);
    const destino = path.join(raiz, 'modules', arquivo);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`${arquivo}  ${fs.statSync(destino).size} bytes`);
  };
  const g = A.planetaArte(), m = A.planetaArte({ miudo: true });
  const bolha = 'bolha/android/src/main/res/drawable-nodpi', L = 320;
  await pintar(`${bolha}/elysium_pl_tras.png`, L, L, [[g.tras, 0, 0, L, L]]);
  await pintar(`${bolha}/elysium_pl_corpo.png`, L, L, [[g.corpo, 0, 0, L, L]]);
  await pintar(`${bolha}/elysium_pl_frente.png`, L, L, [[g.frente, 0, 0, L, L]]);
  await pintar(`${bolha}/elysium_pl_sombra.png`, 172, 172, [[A.SOMBRA, 0, 0, 172, 172]]);
  await pintar(`${bolha}/elysium_pl_nuvens.png`, 516, 172, [[A.MANCHAS, 0, 0, 516, 172]]);
  const T = 192;
  await pintar('notificacoes/android/src/main/res/drawable-nodpi/elysium_planeta.png', T, T,
    [[m.tras, 0, 0, T, T, A.INCLINACAO], [m.corpo, 0, 0, T, T], [m.frente, 0, 0, T, T, A.INCLINACAO]]);
  app.quit();
}

if (process.versions.electron) {
  gerar().catch((e) => { console.error(e); process.exit(1); });
} else {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const electron = createRequire(path.join(raiz, '..', 'elysium', 'package.json'))('electron');
  process.exit(spawnSync(electron, [aqui], { stdio: 'inherit', env }).status ?? 1);
}
