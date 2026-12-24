/**
 * 01/12 — ícones de verdade para os widgets (antes eram emojis, tortos e fora do centro). SVGs
 * pequenos em viewBox 24, centrados, na cor pedida. E os "climas" do widget de tempo: cada condição
 * com o seu degradê (gelado, calor, chuva, noite…). Tudo puro.
 */
import { svgDoIcone, type NomeDeIcone } from '../lib/formasDosIcones';


export type CondicaoTempo = 'sol' | 'noite' | 'nublado' | 'chuva' | 'tempestade' | 'neve' | 'neblina';

/** O ícone do dashboard (sun, cloud, droplet, zap…) + a descrição + a hora viram uma condição. Pura. */
export function condicaoDoTempo(icone: string, descricao: string, hora: number): CondicaoTempo {
  const d = descricao.toLowerCase();
  if (icone === 'zap' || /tempestade|trovoada/.test(d)) return 'tempestade';
  if (/neve|granizo/.test(d)) return 'neve';
  if (icone === 'droplet' || /chuva|garoa|chuvisco/.test(d)) return 'chuva';
  if (/neblina|nevoeiro|bruma/.test(d)) return 'neblina';
  if (icone === 'cloud' || /nublado|nuvens/.test(d)) return 'nublado';
  return hora >= 18 || hora < 6 ? 'noite' : 'sol';
}

const DO_TEMPO: Record<CondicaoTempo, NomeDeIcone> = { sol: 'sun', noite: 'moon', nublado: 'cloud', chuva: 'cloud-rain', tempestade: 'cloud-lightning', neve: 'cloud-snow', neblina: 'cloud-fog' };
export const iconeTempo = (c: CondicaoTempo, cor = '#FFFFFF', tam = 24): string => svgDoIcone(DO_TEMPO[c], cor, tam);

// ── 09/12: o gradiente vivo ──────────────────────────────────────────────────

type Hsv = { h: number; s: number; v: number };

function hexParaHsv(hex: string): Hsv | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}

function hsvParaHex({ h, s, v }: Hsv): string {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), mm = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map((k) => Math.round((k + mm) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Luminância relativa (WCAG) de "#RRGGBB". Pura. */
export function luminancia(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const canal = (c: number) => { const k = c / 255; return k <= 0.03928 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
}

/**
 * 09/12 (o dono: "um gradiente mais agressivo, com mais tons, mais perspectiva, mais personalidade,
 * a depender da música"): as cores da capa (até 4, do PC ou do celular) viram 4 tons fundos para o
 * fundo, 2 claros para o brilho que anda e um acento. Capa com uma cor só ganha vizinhas pela roda
 * de cores. Cada tom do fundo escurece até o texto branco ter contraste ≥ 4,5 — forte, mas
 * maduro e legível. Pura.
 */
export function paletaViva(cores: (string | null | undefined)[] | null | undefined, reserva: string): {
  fundo: [string, string, string, string]; brilho: [string, string]; acento: string;
} {
  const base = (cores ?? []).map((c) => (c ? hexParaHsv(c) : null)).filter((c): c is Hsv => !!c);
  if (!base.length) base.push(hexParaHsv(reserva) ?? { h: 255, s: 0.7, v: 0.6 });
  const p = base[0];
  for (const giro of [28, -32, 58]) {
    if (base.length >= 4) break;
    base.push({ h: (p.h + giro + 360) % 360, s: p.s, v: p.v * 0.9 });
  }
  const funda = (c: Hsv): string => {
    const s = Math.max(0.45, Math.min(0.95, c.s * 1.15));
    let v = Math.max(0.3, Math.min(0.62, c.v));
    let hex = hsvParaHex({ h: c.h, s, v });
    while (luminancia(hex) > 0.18 && v > 0.1) { v -= 0.03; hex = hsvParaHex({ h: c.h, s, v }); }
    return hex;
  };
  const fundo = base.slice(0, 4).map(funda) as [string, string, string, string];
  const clara = (c: Hsv) => hsvParaHex({ h: c.h, s: Math.max(0.4, Math.min(0.85, c.s)), v: 0.88 });
  return {
    fundo,
    brilho: [clara(base[1] ?? p), clara(base[2] ?? p)],
    acento: hsvParaHex({ h: p.h, s: Math.min(0.5, Math.max(0.25, p.s)), v: 1 }),
  };
}

/** Os desenhos dos botões, da família de ícones do app. */
const DESENHOS = { cadeado: 'lock', camera: 'camera', mudo: 'volume-x', lupa: 'search', feito: 'check' } as const;
/** Tocar e pausar no mesmo botão: só existe aqui. */
const TOCAR = '<path d="M3 5.500v13a1 1 0 0 0 1.5.9l9.5-6.500a1 1 0 0 0 0-1.700L4.5 4.600A1 1 0 0 0 3 5.500z" fill="C"/><rect x="16" y="4.5" width="2.6" height="15" rx="1.3" fill="C"/><rect x="20" y="4.5" width="2.6" height="15" rx="1.3" fill="C"/>';
export type Desenho = keyof typeof DESENHOS | 'tocar';
export const desenho = (d: Desenho, cor: string): string => (d === 'tocar' ? `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${TOCAR.replace(/"C"/g, `"${cor}"`)}</svg>` : svgDoIcone(DESENHOS[d], cor));

/** O anel de 0 a 100, começando no alto. Arco desenhado: o Android não lê o traço pontilhado do mesmo jeito. */
export function anelSvg(v: number, trilho: string, cores: readonly [string, string]): string {
  const r = 42, x = Math.min(99.99, Math.max(0, v)) / 100, a = x * 2 * Math.PI;
  const m = /^(#[0-9a-f]{6})([0-9a-f]{2})$/i.exec(trilho);
  const arco = x > 0 ? `<path d="M50 ${50 - r}A${r} ${r} 0 ${x > 0.5 ? 1 : 0} 1 ${(50 + r * Math.sin(a)).toFixed(2)} ${(50 - r * Math.cos(a)).toFixed(2)}" fill="none" stroke="url(#an)" stroke-width="11" stroke-linecap="round"/>` : '';
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="an" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="100"><stop offset="0" stop-color="${cores[0]}"/><stop offset="1" stop-color="${cores[1]}"/></linearGradient></defs><circle cx="50" cy="50" r="${r}" fill="none" stroke="${m ? m[1] : trilho}" stroke-opacity="${m ? (parseInt(m[2]!, 16) / 255).toFixed(2) : 1}" stroke-width="11"/>${arco}</svg>`;
}
