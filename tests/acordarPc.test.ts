import { afterEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import { acordarPc, fraseDoAcordar, juntarRespostas } from '../src/lib/acordarPc';
import type { Pairing } from '../src/lib/pairing';

const TOKEN = 'a1b2'.repeat(16);
const p: Pairing = { endpoints: ['192.168.0.10', '127.0.0.1'], activeIp: '192.168.0.10', port: 4200, token: TOKEN, ponte: { url: 'https://ponte.x.workers.dev/', sala: '0123456789abcdef0123456789abcdef' } };

afterEach(() => { vi.unstubAllGlobals(); });

describe('abrir o ELYSIUM no PC (29/11)', () => {
  it('quem está abrindo vence; depois "despertador fora"; senão sem rede', () => {
    expect(juntarRespostas([null, 'sem-despertador', 'acordando'])).toBe('acordando');
    expect(juntarRespostas(['ja-ligado', null])).toBe('ja-ligado');
    expect(juntarRespostas(['sem-despertador', null])).toBe('sem-despertador');
    expect(juntarRespostas([null, null])).toBe('sem-rede');
    expect(fraseDoAcordar('sem-despertador')).toMatch(/desligado, dormindo ou sem internet/);
  });

  it('pede pela ponte (credencial do aparelho) e pela rede de casa (assinado), nunca no endereço da ponte', async () => {
    const pedidos: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      pedidos.push({ url, init });
      if (url.includes('/acordar/')) return new Response('{"acordando":true}', { status: 202 });
      return new Response('{"ok":true,"estado":"abrindo"}', { status: 200 });
    }));
    expect(await acordarPc(p)).toBe('acordando');
    const ponte = pedidos.find((x) => x.url === 'https://ponte.x.workers.dev/acordar/0123456789abcdef0123456789abcdef');
    expect((ponte?.init.headers as Record<string, string>).Authorization).toBe(`Bearer ${crypto.createHmac('sha256', TOKEN).update('ponte-cel').digest('hex')}`);
    const casa = pedidos.filter((x) => x.url.endsWith(':4199/acordar'));
    expect(casa.map((x) => x.url)).toEqual(['http://192.168.0.10:4199/acordar']);
    expect((casa[0].init.headers as Record<string, string>)['X-Elysium-Assinatura']).toMatch(/^v1:\d+:[A-Za-z0-9_-]+:[0-9a-f]{64}$/);
  });

  it('PC desligado: a ponte diz que o despertador não está lá', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/acordar/')) return new Response('{}', { status: 503 });
      throw new Error('sem rota');
    }));
    expect(await acordarPc(p)).toBe('sem-despertador');
  });
});
