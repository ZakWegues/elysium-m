import { describe, expect, it, vi } from 'vitest';

vi.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
const { coresDaBolha } = await import('../src/lib/bolhaFlutuante');
const { climaCurto, ehHoje } = await import('../src/lib/hojeNova');

describe('APK 2.18.0 (01/12)', () => {
  it('as cores da bolha saem do tema, só hex de 6', () => {
    expect(coresDaBolha({ primary: '#d9b168', accent: '#9fd8cf', surface: '#16161A', text: '#FFFFFF', textMuted: '#A1A1AA' }))
      .toEqual({ cor: '#d9b168', cor2: '#9fd8cf', fundo: '#16161A', texto: '#FFFFFF', fraco: '#A1A1AA' });
    expect(coresDaBolha({ primary: 'rgba(1,2,3,1)', surface: '#000000', text: '#ffffff', textMuted: '#999999' }).cor).toBe('#8B5CF6');
  });
  it('a linha do clima e o "é hoje" da Hoje nova', () => {
    expect(climaCurto({ cidade: 'X', temperatura: 26.6, max: 28.2, min: 19, descricao: 'Nublado', icone: '', chuvaHoje: true })).toBe('27° · nublado · máx 28° · leve guarda-chuva');
    const agora = new Date('2026-12-01T13:00:00').getTime();
    expect(ehHoje(agora + 3600_000, agora)).toBe(true);
    expect(ehHoje(agora + 24 * 3600_000, agora)).toBe(false);
  });
});
