import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-modules-core', () => ({ uuid: { v4: () => 'a1b2c3d4-e5f6-4a7b-8c9d-0123456789ab' } }));

describe('chave do widget (fase 20)', async () => {
  const { chaveDaUrl } = await import('../src/lib/chaveWidget');
  it('só aceita a chave de 32 hex', () => {
    expect(chaveDaUrl('elysium://falar?k=0123456789abcdef0123456789abcdef')).toBe('0123456789abcdef0123456789abcdef');
    expect(chaveDaUrl('elysium://falar')).toBe('');
    expect(chaveDaUrl('elysium://falar?k=123')).toBe('');
  });
});

describe('a chave do widget sai do gerador seguro (25/12)', () => {
  const guarda = (globalThis as unknown as { __asyncStorage: Map<string, string> }).__asyncStorage;
  afterEach(() => { guarda.clear(); vi.resetModules(); });

  it('nova: do gerador do sistema, sem os traços', async () => {
    vi.resetModules();
    const { chaveDoWidget, urlDoWidget } = await import('../src/lib/chaveWidget');
    expect(await chaveDoWidget()).toBe('a1b2c3d4e5f64a7b8c9d0123456789ab');
    expect(await urlDoWidget('elysium://falar?k=a1b2c3d4e5f64a7b8c9d0123456789ab')).toBe(true);
  });

  it('a que já existe continua: o widget que está na tela não para', async () => {
    vi.resetModules();
    guarda.set('elysium_chave_widget_v1', '0123456789abcdef0123456789abcdef');
    const { chaveDoWidget } = await import('../src/lib/chaveWidget');
    expect(await chaveDoWidget()).toBe('0123456789abcdef0123456789abcdef');
  });
});

describe('acordar o PC só com a chave (25/12)', () => {
  const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

  it('o app confere a chave antes de acordar', () => {
    const trecho = /destino === 'acordar'\)[\s\S]{0,400}/.exec(ler('App.tsx'))?.[0] ?? '';
    expect(trecho).toContain('urlDoWidget(url)');
    expect(trecho.indexOf('urlDoWidget(url)')).toBeLessThan(trecho.indexOf('acordarComIlha('));
  });

  it('o bloco "Abrir no PC" manda a chave dos atalhos', () => {
    expect(ler('modules/notificacoes/android/src/main/java/expo/modules/notificacoes/Blocos.kt')).toContain('elysium://acordar?k=$it');
  });
});
