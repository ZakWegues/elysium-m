import { describe, expect, it } from 'vitest';
import { aoAvisar, avisar } from '../src/lib/aviso';

describe('aviso de rodapé (21/12)', () => {
  it('entrega o texto a quem ouve, sem espaço sobrando, e ignora vazio', () => {
    const vistos: string[] = [];
    const tirar = aoAvisar((t) => vistos.push(t));
    avisar('  Colado no PC.  ');
    avisar('   ');
    tirar();
    expect(vistos).toEqual(['Colado no PC.']);
  });

  it('quem saiu não recebe mais', () => {
    const vistos: string[] = [];
    const tirar = aoAvisar((t) => vistos.push(t));
    tirar();
    avisar('Salvo.');
    expect(vistos).toEqual([]);
  });
});
