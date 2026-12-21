import { describe, expect, it } from 'vitest';
import { telaDoRef } from '../src/lib/irPara';

describe('20/12: aviso do PC que leva a uma página', () => {
  it('lê "ir:<pagina>" e recusa o resto', () => {
    expect(telaDoRef('ir:pc/armazenamento')).toBe('pc/armazenamento');
    expect(telaDoRef('ir:clima')).toBe('clima');
    expect(telaDoRef('abrir:xyz')).toBeNull();
    expect(telaDoRef('ir:../etc')).toBeNull();
    expect(telaDoRef(undefined)).toBeNull();
  });
});
