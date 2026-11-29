import { cabecalhoAssinado } from './assinatura';
import type { Pairing } from './pairing';
import { IP_DA_PONTE, segredosDaPonte } from './ponte';

/**
 * 29/11: "Abrir ELYSIUM no PC" — mesmo com o ELYSIUM 100% fechado. No PC fica um despertador
 * (`ELYSIUM.exe --despertador`) ligado na ponte e na rede de casa; o celular pede pelos dois ao
 * mesmo tempo e vale o primeiro que responder.
 */

export type ResultadoAcordar = 'ja-ligado' | 'acordando' | 'sem-despertador' | 'sem-rede';

/** Junta as respostas: alguém abrindo (ou já ligado) vence; depois "despertador fora"; senão, sem rede. Pura. */
export function juntarRespostas(r: (ResultadoAcordar | null)[]): ResultadoAcordar {
  if (r.includes('acordando')) return 'acordando';
  if (r.includes('ja-ligado')) return 'ja-ligado';
  if (r.includes('sem-despertador')) return 'sem-despertador';
  return 'sem-rede';
}

/** A frase do cartão para cada resultado. Pura. */
export function fraseDoAcordar(r: ResultadoAcordar): string {
  switch (r) {
    case 'acordando': return 'Abrindo o ELYSIUM no PC… conecto sozinho quando ele abrir.';
    case 'ja-ligado': return 'O ELYSIUM já está aberto no PC. Reconectando…';
    case 'sem-despertador': return 'O PC não respondeu: deve estar desligado, dormindo ou sem internet.';
    default: return 'Não consegui falar com o PC nem com a ponte. Confira a internet do celular.';
  }
}

async function comPrazo(url: string, init: RequestInit, ms: number): Promise<Response | null> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal }); } catch { return null; } finally { clearTimeout(t); }
}

async function pelaPonte(p: Pairing): Promise<ResultadoAcordar | null> {
  if (!p.ponte) return null;
  const { credencial } = segredosDaPonte(p.token);
  const r = await comPrazo(`${p.ponte.url.replace(/\/+$/, '')}/acordar/${p.ponte.sala}`, { method: 'POST', headers: { Authorization: `Bearer ${credencial}` } }, 8000);
  if (!r) return null;
  if (r.status === 200) return 'ja-ligado';
  if (r.status === 202) return 'acordando';
  if (r.status === 503) return 'sem-despertador';
  return null;
}

async function pelaRedeDeCasa(p: Pairing, ip: string): Promise<ResultadoAcordar | null> {
  const url = `http://${ip.includes(':') ? `[${ip}]` : ip}:4199/acordar`;
  const r = await comPrazo(url, { method: 'POST', headers: cabecalhoAssinado(p.token, 'POST', url) }, 3500);
  if (!r || r.status !== 200) return null;
  const j = (await r.json().catch(() => ({}))) as { estado?: string };
  return j.estado === 'ja-ligado' ? 'ja-ligado' : 'acordando';
}

export async function acordarPc(p: Pairing): Promise<ResultadoAcordar> {
  const ips = [...new Set(p.endpoints)].filter((ip) => ip && ip !== IP_DA_PONTE).slice(0, 4);
  const respostas = await Promise.all([pelaPonte(p), ...ips.map((ip) => pelaRedeDeCasa(p, ip))]);
  return juntarRespostas(respostas);
}
