import { describe, expect, it } from 'vitest';
import { DESENHOS, desenhoDoEmoji } from '../src/lib/desenhos';
import { TIPOS_DE_PLANO } from '../src/lib/hojeNova';

describe('23/12: desenhos com volume no lugar do emoji', () => {
  it('todo tipo de plano tem desenho, com ou sem o seletor de variação', () => {
    for (const t of TIPOS_DE_PLANO) expect(desenhoDoEmoji(t.emoji), t.id).toBeTruthy();
    expect(desenhoDoEmoji('🗂️')).toBe(DESENHOS.pastas);
  });
  it('emoji escolhido por ele, sem desenho, continua emoji', () => {
    expect(desenhoDoEmoji('🦖')).toBeNull();
    expect(desenhoDoEmoji(undefined)).toBeNull();
  });
  it('cada degradê usado existe no próprio desenho', () => {
    for (const [nome, xml] of Object.entries(DESENHOS)) for (const m of xml.matchAll(/url\(#(\w+)\)/g)) expect(xml, `${nome}: ${m[1]}`).toContain(`id="${m[1]}"`);
  });
});
