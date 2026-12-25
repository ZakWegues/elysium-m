import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
const { enderecosDe } = await import('../src/lib/notificacoesLidas');

// 25/12: o Lume e as notificações falam com o PC pelo nativo, com o app fechado. Com o certificado do
// PC fixado, só em https: um endereço em http na lista seria a porta aberta para quem está no Wi-Fi.
const ler = (p: string) => readFileSync(new URL(`../modules/${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const PC = { activeIp: '192.168.0.10', endpoints: ['192.168.0.10', '100.64.0.5'], port: 4200 };
const TLS = { porta: 4201, sha256: 'ab'.repeat(32) };
const PONTE = { url: 'https://x.y.workers.dev', sala: 'a'.repeat(32) };

describe('os endereços do lado nativo', () => {
  it('com https conhecido, nenhum endereço da rede em http', () => {
    expect(enderecosDe({ ...PC, tls: TLS })).toEqual(['https://192.168.0.10:4201', 'https://100.64.0.5:4201']);
  });
  it('a ponte segue pelo túnel, que já é cifrado, e por último', () => {
    expect(enderecosDe({ ...PC, activeIp: '127.0.0.1', tls: TLS, ponte: PONTE })).toEqual(['https://192.168.0.10:4201', 'https://100.64.0.5:4201', 'http://127.0.0.1:4200']);
  });
  it('PC antigo, sem https: como antes', () => {
    expect(enderecosDe({ ...PC, ponte: PONTE })).toEqual(['http://192.168.0.10:4200', 'http://100.64.0.5:4200', 'http://127.0.0.1:4200']);
  });
});

describe('o Kotlin passa pela ligação que confere o certificado', () => {
  it('ninguém abre conexão com o PC por conta própria', () => {
    const quem = (trecho: string) => ['lume', 'notificacoes'].flatMap((m) => {
      const pasta = `${m}/android/src/main/java/expo/modules/${m}`;
      return readdirSync(new URL(`../modules/${pasta}`, import.meta.url)).filter((f) => f.endsWith('.kt') && ler(`${pasta}/${f}`).includes(trecho));
    });
    expect(quem('LigacaoAoPc.abrir(').sort()).toEqual(['Guarda.kt', 'Rede.kt', 'RedePc.kt']);
    // A capa da música, que vem da internet e só em https.
    expect(quem('openConnection(')).toEqual(['MusicaWidget.kt']);
  });
  it('o Lume guarda os endereços em https', () => {
    expect(ler('lume/android/src/main/java/expo/modules/lume/LumeModule.kt')).toContain('enderecos.filter { it.startsWith("https://") || it.startsWith("http://") }');
  });
  it('lume.celular recebe ordens: só por endereço protegido', () => {
    expect(ler('lume/android/src/main/java/expo/modules/lume/TarefaNoCelular.kt')).toContain('.filter(LigacaoAoPc::protegida)');
    expect(ler('confianca/android/src/main/java/expo/modules/confianca/LigacaoAoPc.kt')).toContain('fun protegida(url: String) = url.startsWith("https://") || url.startsWith("http://127.0.0.1:")\n');
  });
  it('127.0.0.1 só com o túnel deste processo escutando: outro app pode abrir a porta antes', () => {
    expect(ler('confianca/android/src/main/java/expo/modules/confianca/LigacaoAoPc.kt')).toMatch(/host == "127\.0\.0\.1" && !TunelDaPonte\.escutaNa\(/);
    expect(ler('ponte/android/src/main/java/expo/modules/ponte/Tunel.kt')).toContain('fun escutaNa(p: Int) = escutando && cfg.porta == p\n');
  });
});
