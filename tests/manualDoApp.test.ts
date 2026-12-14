import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';


import { paginaPedida, telaDaPergunta } from '../src/lib/manualDoApp';
import { telaDoLink } from '../src/lib/irPara';
import { frasesDoEstado } from '../src/lib/conhecerOApp';

describe('manual do app no celular (13/12 noite)', () => {
  it('a cópia é igual à fonte do PC (quando o repo do PC está ao lado)', () => {
    const fonte = path.resolve(__dirname, '..', '..', 'elysium', 'src', 'services', 'manualDoApp.ts');
    if (!fs.existsSync(fonte)) return; // CI só com este repo
    const copia = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'lib', 'manualDoApp.ts'), 'utf8').replace(/\r\n/g, '\n');
    expect(copia.split('\n').slice(1).join('\n')).toBe(fs.readFileSync(fonte, 'utf8').replace(/\r\n/g, '\n'));
  });

  it('me leva lá → a página e o link interno', () => {
    expect(paginaPedida('me leva para a página de monitorar o PC')?.tela).toBe('pc/monitor');
    expect(telaDoLink('elysium://ir/pc/monitor')).toBe('pc/monitor');
    expect(telaDoLink('elysium://ir/ajustes')).toBe('ajustes');
    expect(telaDoLink('elysium://ir/../x')).toBeNull();
    expect(telaDoLink('https://x.com')).toBeNull();
    expect(telaDaPergunta('onde fica o modo escuro?')?.tela).toBe('ajustes/aparencia');
  });

  it('o estado de agora em uma frase', () => {
    expect(frasesDoEstado({ versao: '2.30.0', familia: 'dark', aparencia: 'auto', modoEly: 'celular', pcOnline: false }))
      .toBe('ELYSIUM-M 2.30.0, tema Básico (automático), Ely: Só celular, PC fora agora.');
    expect(frasesDoEstado({ versao: '2.30.0', familia: 'glass', aparencia: 'claro', modoEly: 'auto', pcOnline: true }))
      .toBe('ELYSIUM-M 2.30.0, tema Soft Glass, Ely: Automático, PC ligado.');
  });
});
