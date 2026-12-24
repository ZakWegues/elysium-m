import { describe, expect, it, vi } from 'vitest';

vi.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
const { coresParaONativo, corDoAndroid } = await import('../src/lib/lumeFlutuante');
const { peleDoLume } = await import('../src/lib/lumeRegras');
const { climaCurto, ehHoje } = await import('../src/lib/hojeNova');

describe('APK 2.18.0 (01/12)', () => {
  it('as cores do Lume viram #AARRGGBB, a transparência na frente', () => {
    expect([corDoAndroid('#d9b168'), corDoAndroid('#FFFFFF17'), corDoAndroid('rgba(255,0,16,0.5)'), corDoAndroid('')]).toEqual(['#ffd9b168', '#17FFFFFF', '#80ff0010', '#00000000']);
    const tema = { claro: false, surface: '#1a1a1a', surfaceRaised: '#262626', text: '#ffffff', textMuted: '#aaaaaa', border: 'rgba(255,255,255,0.1)', primary: '#d9a441', onPrimary: '#111111' };
    for (const d of ['galatico', 'basico', 'colorido'] as const) for (const claro of [true, false]) {
      for (const [k, v] of Object.entries(coresParaONativo(peleDoLume(d, { ...tema, claro })))) expect(v, `${d} ${k}`).toMatch(/^#[0-9a-f]{8}$/i);
    }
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
  const { condicaoDoTempo } = await import('../src/widgets/icones');
  it('o tempo vira uma condição', () => {
    expect(condicaoDoTempo('sun', 'Céu limpo', 14)).toBe('sol');
    expect(condicaoDoTempo('sun', 'Céu limpo', 21)).toBe('noite');
    expect(condicaoDoTempo('droplet', 'Chuva fraca', 10)).toBe('chuva');
    expect(condicaoDoTempo('zap', 'Trovoada', 10)).toBe('tempestade');
  });
});
