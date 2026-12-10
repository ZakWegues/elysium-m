import { describe, expect, it } from 'vitest';
import { resumoDaEly, resumoDaMemoria, resumoDoPareamento, resumoDoPc, resumoDosAvisos } from '../src/lib/resumosAjustes';
import type { GrupoAjustesPc } from '../src/lib/rpc';

const grupos: GrupoAjustesPc[] = [
  { grupo: 'Cérebro', campos: [
    { chave: 'cerebro', rotulo: 'Cérebro', tipo: 'select', valor: 'hermes', opcoes: [['hermes', 'Hermes (com reserva)'], ['elysium', 'ELYSIUM — Groq e modelo local']] },
    { chave: 'semCensura', rotulo: 'Sem censura', tipo: 'bool', valor: true },
  ] },
  { grupo: 'Voz do PC', campos: [
    { chave: 'vozProvedor', rotulo: 'Voz', tipo: 'select', valor: 'gemini', opcoes: [['gemini', 'Gemini'], ['edge', 'Microsoft (Edge)']] },
    { chave: 'vozGemini', rotulo: 'Voz do Gemini', tipo: 'select', valor: 'Kore', opcoes: [['Kore', 'Kore']] },
  ] },
];

describe('resumos dos blocos dos Ajustes (09/12)', () => {
  it('cada bloco diz o que está valendo, curto', () => {
    expect(resumoDoPc(grupos)).toBe('Hermes · sem censura');
    expect(resumoDoPc(null)).toBe('Cérebro, voz e sistema do PC');
    expect(resumoDaEly(grupos, 'equilibrado')).toBe('Gemini Kore · Equilibrado');
    expect(resumoDaEly(null, null)).toBe('Voz e jeito de responder');
    expect(resumoDosAvisos(true, true, true)).toBe('Avisos, ilha e flutuante ligados');
    expect(resumoDosAvisos(false, true, false)).toBe('Ilha ligada');
    expect(resumoDosAvisos(false, false, false)).toBe('Tudo desligado');
    expect(resumoDaMemoria(128)).toBe('128 lembranças');
    expect(resumoDaMemoria(1)).toBe('1 lembrança');
  });
  it('pareamento nunca mostra endereço', () => {
    for (const r of [resumoDoPareamento(true, false, 1), resumoDoPareamento(true, true, 2), resumoDoPareamento(false, false, 1), resumoDoPareamento(null, false, 1)]) {
      expect(r).not.toMatch(/\d+\.\d+\.\d+\.\d+|:\d{2,5}/);
    }
    expect(resumoDoPareamento(true, false, 1)).toBe('Conectado em casa');
    expect(resumoDoPareamento(true, true, 2)).toBe('Conectado pela ponte · 2 PCs');
  });
});
