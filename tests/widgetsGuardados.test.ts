import { describe, expect, it } from 'vitest';
import { chaveDosDados, desenharGuardadoAntes, linhaDeDiagnostico } from '../src/widgets/guardado';

describe('widgets com o último desenho guardado (02/12)', () => {
  it('a chave é por nome do widget', () => {
    expect(chaveDosDados('Hoje')).toBe('widget:dados:Hoje');
  });
  it('desenha o guardado antes só de quem lê o PC e só se o guardado era bom', () => {
    expect(desenharGuardadoAntes('Hoje', JSON.stringify({ online: true, tarefas: [] }))).toBe(true);
    expect(desenharGuardadoAntes('Clima', JSON.stringify({ online: true }))).toBe(true);
    expect(desenharGuardadoAntes('Hoje', JSON.stringify({ online: false }))).toBe(false);
    expect(desenharGuardadoAntes('Hoje', null)).toBe(false);
    expect(desenharGuardadoAntes('Hoje', '{quebrado')).toBe(false);
    expect(desenharGuardadoAntes('Esfera', JSON.stringify({ online: true }))).toBe(false);
  });
  it('a linha do diagnóstico tem só nome, tamanho, fase e tempo', () => {
    expect(linhaDeDiagnostico('Hoje', 4, 2, 'fresco', 3400)).toBe('Hoje 4x2 fresco 3.4s');
    expect(linhaDeDiagnostico('Hoje', 4, 2, 'guardado', 120)).toBe('Hoje 4x2 guardado 120ms');
    expect(linhaDeDiagnostico('Clima', 2, 1, 'erro')).toBe('Clima 2x1 erro');
  });
});
