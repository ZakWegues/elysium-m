// Copia o manual do app que a Ely sabe de cor (fonte: elysium/src/services/manualDoApp.ts) para
// src/lib/manualDoApp.ts. Mudou uma tela ou um ajuste? Muda lá e roda isto; o teste
// manualDoApp.test.ts confere que a cópia está igual (quando o repo do PC está ao lado).
import fs from 'node:fs';
import path from 'node:path';

const origem = path.resolve(import.meta.dirname, '..', '..', 'elysium', 'src', 'services', 'manualDoApp.ts');
const destino = path.resolve(import.meta.dirname, '..', 'src', 'lib', 'manualDoApp.ts');
const aviso = '// CÓPIA de elysium/src/services/manualDoApp.ts — não editar aqui; rode `node scripts/copiar-manual.mjs`.\n';
fs.writeFileSync(destino, aviso + fs.readFileSync(origem, 'utf8').replace(/\r\n/g, '\n'));
console.log('manualDoApp.ts copiado');
