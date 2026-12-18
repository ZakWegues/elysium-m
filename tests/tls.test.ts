import { describe, expect, it } from 'vitest';
import * as crypto from 'node:crypto';
import { assinaturaEsperada, desligarTlsNestaSessao, fixarSeValido, ouvirCadeado, quedaDoHttps, semCadeado, tlsUtil } from '../src/lib/tls';
import { TimeoutError } from '../src/lib/http';

// 31/10: a impressão do certificado do PC só é fixada com a assinatura certa (HMAC com o token).

describe('TLS com o PC', () => {
  it('a assinatura esperada é a mesma conta do PC (assinarImpressao)', () => {
    const sha = 'ab'.repeat(32);
    expect(assinaturaEsperada('token-x', sha, 4201)).toBe(crypto.createHmac('sha256', 'token-x').update(`tls:4201:${sha}`).digest('hex'));
  });

  it('sem o módulo nativo (prévia, APK antigo): não fixa e segue em http', () => {
    const sha = 'cd'.repeat(32);
    expect(fixarSeValido('t', { porta: 4201, sha256: sha, assinatura: assinaturaEsperada('t', sha, 4201) })).toBeNull();
    expect(tlsUtil({ porta: 4201, sha256: sha })).toBe(false);
  });

  it('17/12: a queda para http avisa quem ouve, uma vez; sem o módulo nativo não vira "sem https"', () => {
    let avisos = 0;
    const parar = ouvirCadeado(() => { avisos++; });
    desligarTlsNestaSessao('Network request failed');
    desligarTlsNestaSessao('de novo');
    expect(avisos).toBe(1);
    expect(semCadeado()).toBe(false); // prévia/APK sem o módulo: nunca teve https para perder
    parar();
  });

  it('18/12: pedido cancelado ou PC demorando não derrubam o https; conexão recusada sim', () => {
    expect(quedaDoHttps(new TypeError('Fetch request has been canceled'))).toBe(false);
    expect(quedaDoHttps(new TimeoutError('o PC não respondeu em 8s'))).toBe(false);
    expect(quedaDoHttps(new TypeError('Network request failed'))).toBe(true);
    expect(quedaDoHttps(new Error('java.security.cert.CertificateException'))).toBe(true);
  });
});
