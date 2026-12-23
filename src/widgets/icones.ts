/**
 * 01/12 — ícones de verdade para os widgets (antes eram emojis, tortos e fora do centro). SVGs
 * pequenos em viewBox 24, centrados, na cor pedida. E os "climas" do widget de tempo: cada condição
 * com o seu degradê (gelado, calor, chuva, noite…). Tudo puro.
 */

const svg = (corpo: string, tam = 24) => `<svg xmlns="http://www.w3.org/2000/svg" width="${tam}" height="${tam}" viewBox="0 0 24 24">${corpo}</svg>`;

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

export function iconeTempo(c: CondicaoTempo, cor = '#FFFFFF', tam = 24): string {
  const nuvem = `<path d="M7 18.5h10a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7.1 9.6 4.5 4.5 0 0 0 7 18.5z" fill="${cor}"/>`;
  switch (c) {
    case 'sol': return svg(`<circle cx="12" cy="12" r="4.6" fill="${cor}"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="11.1" y="1.6" width="1.8" height="3.4" rx=".9" fill="${cor}" transform="rotate(${a} 12 12)"/>`).join('')}`, tam);
    case 'noite': return svg(`<path d="M20 14.6A8.4 8.4 0 0 1 9.4 4a8.4 8.4 0 1 0 10.6 10.6z" fill="${cor}"/>`, tam);
    case 'nublado': return svg(nuvem, tam);
    case 'chuva': return svg(`<g transform="translate(0 -2.5)">${nuvem}</g>${[8, 12, 16].map((x) => `<rect x="${x - 0.8}" y="18" width="1.6" height="4" rx=".8" fill="${cor}" transform="rotate(15 ${x} 20)"/>`).join('')}`, tam);
    case 'tempestade': return svg(`<g transform="translate(0 -3)">${nuvem}</g><path d="M12.6 14.5 9.6 19h2.6l-1.2 4 4-5.3h-2.6l1.4-3.2z" fill="${cor}"/>`, tam);
    case 'neve': return svg(`<g transform="translate(0 -3)">${nuvem}</g>${[8, 12, 16].map((x, i) => `<circle cx="${x}" cy="${19 + (i % 2) * 2}" r="1.3" fill="${cor}"/>`).join('')}`, tam);
    case 'neblina': return svg([8, 12, 16].map((y, i) => `<rect x="${3 + i}" y="${y}" width="${18 - 2 * i}" height="1.8" rx=".9" fill="${cor}"/>`).join(''), tam);
  }
}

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

/** 23/12: os desenhos dos botões (antes eram emojis, cada celular com a sua cara). */
const DESENHOS = {
  cadeado: '<rect x="4" y="10.5" width="16" height="10.5" rx="3" fill="C"/><path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" fill="none" stroke="C" stroke-width="2.4"/>',
  camera: '<path d="M4 7h3.2L9 4.5h6L16.8 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" fill="C"/><circle cx="12" cy="13" r="3.6" fill="none" stroke="#000000" stroke-opacity="0.5" stroke-width="2"/>',
  tocar: '<path d="M3 5.500v13a1 1 0 0 0 1.5.9l9.5-6.500a1 1 0 0 0 0-1.700L4.5 4.600A1 1 0 0 0 3 5.500z" fill="C"/><rect x="16" y="4.5" width="2.6" height="15" rx="1.3" fill="C"/><rect x="20" y="4.5" width="2.6" height="15" rx="1.3" fill="C"/>',
  mudo: '<path d="M3 9.500v5a1 1 0 0 0 1 1h3l4.5 3.800a1 1 0 0 0 1.5-.8v-13a1 1 0 0 0-1.5-.8L7 8.500H4a1 1 0 0 0-1 1z" fill="C"/><path d="M16.5 9.500l5 5M21.5 9.500l-5 5" stroke="C" stroke-width="2.3" stroke-linecap="round"/>',
  lupa: '<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="C" stroke-width="2.5"/><path d="M15.5 15.500L21 21" stroke="C" stroke-width="2.8" stroke-linecap="round"/>',
  feito: '<path d="M4.5 12.500l5 5 10-11" fill="none" stroke="C" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
} as const;
export type Desenho = keyof typeof DESENHOS;
export const desenho = (d: Desenho, cor: string): string => `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${DESENHOS[d].replace(/"C"/g, `"${cor}"`)}</svg>`;

/** O anel de 0 a 100, começando no alto. Arco desenhado: o Android não lê o traço pontilhado do mesmo jeito. */
export function anelSvg(v: number, trilho: string, cores: readonly [string, string]): string {
  const r = 42, x = Math.min(99.99, Math.max(0, v)) / 100, a = x * 2 * Math.PI;
  const m = /^(#[0-9a-f]{6})([0-9a-f]{2})$/i.exec(trilho);
  const arco = x > 0 ? `<path d="M50 ${50 - r}A${r} ${r} 0 ${x > 0.5 ? 1 : 0} 1 ${(50 + r * Math.sin(a)).toFixed(2)} ${(50 - r * Math.cos(a)).toFixed(2)}" fill="none" stroke="url(#an)" stroke-width="11" stroke-linecap="round"/>` : '';
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="an" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="100"><stop offset="0" stop-color="${cores[0]}"/><stop offset="1" stop-color="${cores[1]}"/></linearGradient></defs><circle cx="50" cy="50" r="${r}" fill="none" stroke="${m ? m[1] : trilho}" stroke-opacity="${m ? (parseInt(m[2]!, 16) / 255).toFixed(2) : 1}" stroke-width="11"/>${arco}</svg>`;
}
