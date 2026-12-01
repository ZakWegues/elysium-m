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

describe('Hoje mais cheia (01/12)', async () => {
  const { horasDoClima, proximosDeHoje } = await import('../src/lib/hojeNova');
  it('próximas horas e o que ainda vem hoje', () => {
    expect(horasDoClima([{ hora: 16, temp: 26.4, chuva: false }, { hora: 17, temp: 24, chuva: true }, { hora: 18, temp: 23, chuva: false }, { hora: 19, temp: 22, chuva: false }])).toEqual(['16h 26°', '17h ☔ 24°', '18h 23°']);
    const agora = new Date('2026-12-01T15:00:00').getTime();
    const as = (h: number) => new Date(`2026-12-01T${String(h).padStart(2, '0')}:00:00`).getTime();
    const r = proximosDeHoje(
      { lembretes: [{ id: 'a', texto: 'Dentista', em: as(17) }, { id: 'b', texto: 'Passou', em: as(9) }], rotinasHoje: [{ id: 'r', nome: 'Rotina Clovis', em: as(21) }] },
      [{ titulo: 'Filmes do Tim Burton', emoji: '🎬', lembrete: { hora: '19:00', dias: [] }, itens: [{ feito: false }] }, { titulo: 'Feito', emoji: '✨', lembrete: { hora: '18:00', dias: [] }, itens: [{ feito: true }] }],
      agora,
    );
    expect(r.map((x) => x.texto)).toEqual(['Dentista', '🎬 Filmes do Tim Burton', 'Rotina Clovis']);
  });
});

describe('widgets novos (01/12)', async () => {
  const { condicaoDoTempo, coresDaCapa, iconeMidia, visualDoTempo } = await import('../src/widgets/icones');
  it('o tempo vira uma condição e um visual (gelado manda)', () => {
    expect(condicaoDoTempo('sun', 'Céu limpo', 14)).toBe('sol');
    expect(condicaoDoTempo('sun', 'Céu limpo', 21)).toBe('noite');
    expect(condicaoDoTempo('droplet', 'Chuva fraca', 10)).toBe('chuva');
    expect(condicaoDoTempo('zap', 'Trovoada', 10)).toBe('tempestade');
    expect(visualDoTempo('sol', 12).rotulo).toBe('gelado');
    expect(visualDoTempo('sol', 33).rotulo).toBe('calor');
    expect(visualDoTempo('chuva', 22).rotulo).toBe('chuva');
  });
  it('a cor da capa acesa, e capa sem cor ganha cor', () => {
    const c = coresDaCapa('#C0392B');
    expect(c.de).toMatch(/^#[0-9A-F]{6}$/);
    expect(c.de).not.toBe(c.para);
    expect(coresDaCapa(undefined).de).toBe('#5B3FD6');
    expect(coresDaCapa('#808080').de).toMatch(/^#[0-9A-F]{6}$/);
  });
  it('os ícones de mídia são SVG de verdade', () => {
    for (const t of ['play', 'pause', 'prev', 'next'] as const) expect(iconeMidia(t, '#fff')).toMatch(/^<svg [^>]*viewBox="0 0 24 24">.*<\/svg>$/);
  });
});
