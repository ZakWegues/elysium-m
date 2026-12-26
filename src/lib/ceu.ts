import type { CondicaoTempo } from '../widgets/icones';
import { luminancia } from '../widgets/icones';

/**
 * 09/12 — o céu pela hora real (o dono: "o clima tá vazio demais; queria um certo realismo a
 * mais"). O degradê segue o sol de verdade — madrugada, aurora, manhã, meio-dia, tarde dourada,
 * pôr do sol, crepúsculo e noite, pelo nascer e pôr do sol do dia — e depois a condição pinta por
 * cima: nublado tira a cor, chuva escurece, neve clareia, frio esfria, calor esquenta. Puras.
 */

export type FaseDoCeu = 'madrugada' | 'aurora' | 'manha' | 'meiodia' | 'tarde' | 'por' | 'crepusculo' | 'noite';

type Quatro = [string, string, string, string];

const CEUS: Record<FaseDoCeu, Quatro> = {
  madrugada: ['#0A0F24', '#121A3B', '#1B2550', '#272350'],
  aurora: ['#2B2F6B', '#5E4A8E', '#C9707A', '#E9A97C'],
  manha: ['#2F6DBF', '#4C8FD6', '#79B4E6', '#A9D3F0'],
  meiodia: ['#1A63C4', '#2F7FDB', '#4E9BE8', '#7DBBF2'],
  tarde: ['#2A63A8', '#557FB8', '#C99355', '#E2B06C'],
  por: ['#33285F', '#7A4275', '#C9654F', '#E08E4A'],
  crepusculo: ['#171A44', '#2F2860', '#5A4080', '#9A5A72'],
  noite: ['#0C1230', '#141D45', '#1B2655', '#232E5C'],
};

/** "06:12" → minutos do dia. */
export function minutosDe(hhmm: string | undefined, padrao: number): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : padrao;
}

export function faseDoCeu(agora: number, nascer: number, por: number): FaseDoCeu {
  if (agora >= nascer - 90 && agora < nascer + 30) return 'aurora';
  if (agora >= nascer + 30 && agora < 11 * 60) return 'manha';
  if (agora >= 11 * 60 && agora < 15 * 60) return 'meiodia';
  if (agora >= 15 * 60 && agora < por - 50) return 'tarde';
  if (agora >= por - 50 && agora < por + 20) return 'por';
  if (agora >= por + 20 && agora < por + 60) return 'crepusculo';
  return agora < nascer ? 'madrugada' : 'noite';
}

const hexRgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbHex = (r: number, g: number, b: number) => `#${[r, g, b].map((k) => Math.round(Math.max(0, Math.min(255, k))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

/** Mistura `a` com `b` (t = 0 → a, 1 → b). */
export function mistura(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexRgb(a), [r2, g2, b2] = hexRgb(b);
  return rgbHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}
const cinza = (h: string) => { const [r, g, b] = hexRgb(h); const y = 0.3 * r + 0.59 * g + 0.11 * b; return rgbHex(y, y, y); };
const tirarCor = (h: string, t: number) => mistura(h, cinza(h), t);
const escurecer = (h: string, t: number) => mistura(h, '#000000', t);

export type Ceu = {
  fase: FaseDoCeu;
  fundo: Quatro;
  brilho: [string, string];
  texto: string;
  suave: string;
};

export function ceuDaHora(agoraMin: number, nascer: string | undefined, porDoSol: string | undefined, cond: CondicaoTempo, temp: number): Ceu {
  const n = minutosDe(nascer, 6 * 60), p = minutosDe(porDoSol, 18 * 60);
  const fase = faseDoCeu(agoraMin, n, p);
  const dia = fase === 'manha' || fase === 'meiodia' || fase === 'tarde';
  let fundo = CEUS[fase].map((c) => {
    let x = c;
    if (cond === 'nublado') x = tirarCor(x, 0.5);
    if (cond === 'neblina') x = mistura(tirarCor(x, 0.6), '#9AA3AE', 0.35);
    if (cond === 'chuva') x = escurecer(tirarCor(x, 0.55), 0.25);
    if (cond === 'tempestade') x = mistura(escurecer(tirarCor(x, 0.5), 0.45), '#2A1F4A', 0.25);
    if (cond === 'neve') x = mistura(x, '#DCE8F4', dia ? 0.45 : 0.2);
    if (cond !== 'tempestade' && temp <= 14) x = mistura(x, '#8FC0EA', dia ? 0.18 : 0.08);
    if (dia && temp >= 31 && (cond === 'sol' || cond === 'nublado')) x = mistura(x, '#F08A3C', 0.22);
    return x;
  }) as Quatro;
  // Texto: branco, a não ser que o céu fique claro demais (neve de dia) — aí azul-marinho.
  const media = fundo.reduce((s, c) => s + luminancia(c), 0) / 4;
  const claro = media > 0.42;
  if (!claro) fundo = fundo.map((c) => { let x = c; while (luminancia(x) > 0.22) x = escurecer(x, 0.08); return x; }) as Quatro;
  return {
    fase,
    fundo,
    brilho: [mistura(fundo[3], '#FFFFFF', 0.35), mistura(fundo[1], '#FFFFFF', 0.3)],
    texto: claro ? '#0B2540' : '#FFFFFF',
    suave: claro ? '#0B2540B3' : '#FFFFFFDE',
  };
}

/** Onde o sol está no arco do dia: 0 (nasceu) a 1 (se pôs); null de noite. */
export function posicaoDoSol(agoraMin: number, nascer: string | undefined, porDoSol: string | undefined): number | null {
  const n = minutosDe(nascer, 6 * 60), p = minutosDe(porDoSol, 18 * 60);
  if (agoraMin < n || agoraMin > p || p <= n) return null;
  return (agoraMin - n) / (p - n);
}

/** Índice UV em palavras (OMS). */
export function nivelUv(uv: number): string {
  if (uv < 3) return 'baixo';
  if (uv < 6) return 'moderado';
  if (uv < 8) return 'alto';
  if (uv < 11) return 'muito alto';
  return 'extremo';
}

/** 135° → "SE" (de onde o vento vem). */
export function pontoCardeal(graus: number): string {
  const nomes = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  return nomes[Math.round((((graus % 360) + 360) % 360) / 45) % 8];
}
