/**
 * 01/12 — ícones de verdade para os widgets (antes eram emojis, tortos e fora do centro). SVGs
 * pequenos em viewBox 24, centrados, na cor pedida. E os "climas" do widget de tempo: cada condição
 * com o seu degradê (gelado, calor, chuva, noite…). Tudo puro.
 */

const svg = (corpo: string, tam = 24) => `<svg xmlns="http://www.w3.org/2000/svg" width="${tam}" height="${tam}" viewBox="0 0 24 24">${corpo}</svg>`;

export function iconeMidia(tipo: 'play' | 'pause' | 'prev' | 'next', cor: string): string {
  switch (tipo) {
    // O triângulo do play desloca 1 px à direita: o centro "visual" de um triângulo fica à esquerda do geométrico.
    case 'play': return svg(`<path d="M8.5 5.6v12.8a1 1 0 0 0 1.53.85l10.1-6.4a1 1 0 0 0 0-1.7l-10.1-6.4A1 1 0 0 0 8.5 5.6z" fill="${cor}"/>`);
    case 'pause': return svg(`<rect x="6.5" y="5" width="4" height="14" rx="1.4" fill="${cor}"/><rect x="13.5" y="5" width="4" height="14" rx="1.4" fill="${cor}"/>`);
    case 'prev': return svg(`<rect x="5" y="5.5" width="2.6" height="13" rx="1.1" fill="${cor}"/><path d="M19 6.6v10.8a1 1 0 0 1-1.55.83L9.4 12.83a1 1 0 0 1 0-1.66l8.05-5.4A1 1 0 0 1 19 6.6z" fill="${cor}"/>`);
    case 'next': return svg(`<rect x="16.4" y="5.5" width="2.6" height="13" rx="1.1" fill="${cor}"/><path d="M5 6.6v10.8a1 1 0 0 0 1.55.83l8.05-5.4a1 1 0 0 0 0-1.66L6.55 5.77A1 1 0 0 0 5 6.6z" fill="${cor}"/>`);
  }
}

export function iconeNota(cor: string): string {
  return svg(`<path d="M9 17.5V6.2l10-2v11.3" fill="none" stroke="${cor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.8" cy="17.6" r="2.4" fill="${cor}"/><circle cx="16.8" cy="15.6" r="2.4" fill="${cor}"/>`);
}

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

/** O visual do widget de tempo: o degradê e a cor do texto pela condição e pela temperatura. Pura. */
export function visualDoTempo(c: CondicaoTempo, temp: number): { de: string; para: string; texto: string; suave: string; rotulo: string } {
  // Frio manda no visual (o widget fica "gelado"), calor forte também.
  if (c !== 'tempestade' && temp <= 14) return { de: '#BFE8FF', para: '#3D7FC4', texto: '#0B2540', suave: '#0B2540B3', rotulo: 'gelado' };
  if ((c === 'sol' || c === 'nublado') && temp >= 31) return { de: '#FFB347', para: '#E2483D', texto: '#FFFFFF', suave: '#FFFFFFCC', rotulo: 'calor' };
  switch (c) {
    case 'sol': return { de: '#5CB8FF', para: '#2D6FE0', texto: '#FFFFFF', suave: '#FFFFFFCC', rotulo: 'sol' };
    case 'noite': return { de: '#1E2A5A', para: '#0B0F26', texto: '#FFFFFF', suave: '#FFFFFFB3', rotulo: 'noite' };
    case 'nublado': return { de: '#8C9BB0', para: '#4B5868', texto: '#FFFFFF', suave: '#FFFFFFCC', rotulo: 'nublado' };
    case 'chuva': return { de: '#4E6A8C', para: '#1F2D44', texto: '#FFFFFF', suave: '#FFFFFFBF', rotulo: 'chuva' };
    case 'tempestade': return { de: '#3B3355', para: '#120F1F', texto: '#FFFFFF', suave: '#FFFFFFBF', rotulo: 'tempestade' };
    case 'neve': return { de: '#E8F4FF', para: '#9DB8D6', texto: '#14263D', suave: '#14263DB3', rotulo: 'neve' };
    case 'neblina': return { de: '#B7BEC7', para: '#6E7782', texto: '#FFFFFF', suave: '#FFFFFFCC', rotulo: 'neblina' };
  }
}

/** A cor da capa "acesa" para o widget de música: satura e ajusta o brilho para o fundo. Pura. */
export function coresDaCapa(hex: string | undefined): { de: string; para: string; acento: string } {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return { de: '#5B3FD6', para: '#1A1240', acento: '#B9A6FF' };
  const n = parseInt(m[1], 16);
  let r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0;
  const d = max - min;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const sat = max ? d / max : 0;
  const hsv = (hh: number, s: number, v: number) => {
    const c = v * s, x = c * (1 - Math.abs(((hh / 60) % 2) - 1)), mm = v - c;
    [r, g, b] = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
    return `#${[r, g, b].map((v2) => Math.round((v2 + mm) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
  };
  // Capa cinza: um toque de cor para não ficar apagado.
  const s = Math.max(0.45, Math.min(0.9, sat * 1.25));
  return { de: hsv(h, s, 0.62), para: hsv((h + 28) % 360, Math.min(1, s + 0.1), 0.2), acento: hsv(h, Math.min(0.55, s), 1) };
}
