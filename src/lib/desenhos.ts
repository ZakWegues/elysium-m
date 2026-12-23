import { ARTES } from './palcoArte';

/**
 * 23/12 — os desenhos com volume que tomam o lugar do emoji nos planos, hábitos e avisos: a mesma
 * família do palco (luz de cima à esquerda, sombra embaixo, degradê em cada peça). SVG simples: o
 * mesmo texto desenha no celular e no PC. O emoji que ele escolher e não estiver aqui continua.
 */
const g = (id: string, x2: number, y2: number, ...cores: string[]) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${cores.map((c, i) => `<stop offset="${i / (cores.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const svg = (defs: string, corpo: string) => `<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>${corpo}</svg>`;
const chao = (rx = 50, y = 140) => `<ellipse cx="80" cy="${y}" rx="${rx}" ry="8" fill="#000" opacity="0.24"/>`;
const brilho = (d: string, w = 4) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" opacity="0.6"/>`;
const ESTRELA = 'M80 20l17 36 39 5-29 27 8 39-35-19-35 19 8-39-29-27 39-5z';

export const DESENHOS = {
  claquete: svg(g('deQ1', 0.3, 1, '#5A6382', '#1F2438') + g('deQ2', 0.3, 1, '#FFFFFF', '#C9D0E4'),
    `${chao(56)}<rect x="20" y="58" width="120" height="78" rx="12" fill="url(#deQ1)"/><path d="M34 92h92M34 114h52" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity="0.28"/><g transform="rotate(-9 26 54)"><rect x="20" y="28" width="122" height="27" rx="7" fill="url(#deQ1)"/><path d="M38 28h20L46 55H26zM78 28h20L86 55H66zM118 28h20l-12 27h-20z" fill="url(#deQ2)"/></g><rect x="20" y="58" width="120" height="16" rx="6" fill="#FF7A59"/>${brilho('M30 63h60', 3)}`),
  tv: svg(g('deT1', 0.3, 1, '#FFA07A', '#C4462B') + g('deT2', 1, 1, '#8FE3FF', '#2C5FC4'),
    `${chao(48)}<path d="M58 14l22 26 24-26" fill="none" stroke="#8D95AA" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M48 128l-8 12M112 128l8 12" stroke="#7A2A1A" stroke-width="9" stroke-linecap="round"/><rect x="16" y="38" width="128" height="94" rx="22" fill="url(#deT1)"/><rect x="28" y="50" width="82" height="70" rx="16" fill="url(#deT2)"/><path d="M61 70v30l25-15z" fill="#fff"/><path d="M36 60h42L54 84 36 88z" fill="#fff" opacity="0.18"/><circle cx="126" cy="66" r="7" fill="#FFE3C8"/><circle cx="126" cy="88" r="7" fill="#7A2A1A" opacity="0.55"/>${brilho('M34 44h52', 4)}`),
  sacola: svg(g('deS1', 0.3, 1, '#7FE3B4', '#1E8A5E') + g('deS2', 0.2, 1, '#1E7F57', '#0F4F36'),
    `${chao(48)}<path d="M54 60V44a26 26 0 0 1 52 0v16" fill="none" stroke="#0F5A3D" stroke-width="8" stroke-linecap="round"/><path d="M34 50h92l10 78a10 10 0 0 1-10 11H34a10 10 0 0 1-10-11z" fill="url(#deS1)"/><path d="M34 50h92l2 14H32z" fill="url(#deS2)" opacity="0.4"/><path d="M54 62V44a26 26 0 0 1 52 0v18" fill="none" stroke="#46C28D" stroke-width="7" stroke-linecap="round"/><path d="M62 98l13 13 25-28" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>${brilho('M42 74l-5 44', 4)}`),
  caderno: svg(g('deN1', 0.3, 1, '#8FB6FF', '#2F55B8') + g('deN2', 0.3, 1, '#FFFFFF', '#D6DFF6') + g('deN3', 1, 0, '#FFD98A', '#F0932B'),
    `${chao(48)}<rect x="26" y="22" width="92" height="116" rx="14" fill="url(#deN1)"/><rect x="40" y="30" width="72" height="100" rx="8" fill="url(#deN2)"/><path d="M52 54h44M52 72h44M52 90h26" stroke="#8FA6DC" stroke-width="6" stroke-linecap="round"/><g fill="#DCE6FF"><rect x="20" y="42" width="22" height="8" rx="4"/><rect x="20" y="76" width="22" height="8" rx="4"/><rect x="20" y="110" width="22" height="8" rx="4"/></g><g transform="rotate(38 116 92)"><rect x="106" y="36" width="21" height="74" fill="url(#deN3)"/><path d="M106 110h21l-10 24z" fill="#FFE9C9"/><path d="M113 126h7l-3 8z" fill="#33384D"/><rect x="106" y="24" width="21" height="16" rx="6" fill="#FF7A8A"/></g>`),
  maleta: svg(g('deM1', 0.3, 1, '#E0A56A', '#7C4520') + g('deM2', 0.3, 1, '#FFE6B0', '#D09A3C'),
    `${chao(56)}<path d="M58 48V36a12 12 0 0 1 12-12h20a12 12 0 0 1 12 12v12" fill="none" stroke="#5B3015" stroke-width="10"/><rect x="16" y="46" width="128" height="90" rx="17" fill="url(#deM1)"/><path d="M16 76c40 20 88 20 128 0v14c-40 20-88 20-128 0z" fill="#4A260F" opacity="0.4"/><rect x="66" y="80" width="28" height="24" rx="7" fill="url(#deM2)"/><path d="M80 88v8" stroke="#7C4520" stroke-width="5" stroke-linecap="round"/>${brilho('M32 56h64', 4)}`),
  estrela: svg(g('deE1', 0.4, 1, '#FFF3B8', '#FFC23D', '#E2801E'),
    `${chao(40)}<path d="${ESTRELA}" fill="url(#deE1)" stroke="url(#deE1)" stroke-width="12" stroke-linejoin="round"/><path d="M80 34l12 27 29 4" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="0.55"/>`),
  pastas: svg(g('deP1', 0.3, 1, '#FFE08A', '#E89A2C') + g('deP2', 0.3, 1, '#C98122', '#8E5510') + g('deP3', 0.3, 1, '#FFFFFF', '#D5DCEE'),
    `${chao(56)}<path d="M18 46a12 12 0 0 1 12-12h32l13 14h55a12 12 0 0 1 12 12v66H18z" fill="url(#deP2)"/><rect x="32" y="50" width="96" height="60" rx="8" fill="url(#deP3)"/><path d="M46 62h48" stroke="#A9B6D6" stroke-width="6" stroke-linecap="round"/><path d="M14 74h132l-8 54a11 11 0 0 1-11 9H33a11 11 0 0 1-11-9z" fill="url(#deP1)"/>${brilho('M26 82h72', 4)}`),
  degraus: svg(g('deD1', 0.2, 1, '#C9B5FF', '#6A47C9') + g('deD2', 0.2, 1, '#FF9E7A', '#D2472B'),
    `${chao(58)}<path d="M18 138v-24a8 8 0 0 1 8-8h108v32z" fill="url(#deD1)" opacity="0.72"/><path d="M56 106V88a8 8 0 0 1 8-8h70v26z" fill="url(#deD1)" opacity="0.88"/><path d="M96 80V62a8 8 0 0 1 8-8h30a8 8 0 0 1 8 8v68a8 8 0 0 1-8 8H96z" fill="url(#deD1)"/><path d="M26 111h42M64 85h26M104 59h26" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.65"/><path d="M116 54V14" stroke="#A9AFC6" stroke-width="6" stroke-linecap="round"/><path d="M116 14h-34l9 12-9 12h34z" fill="url(#deD2)"/>`),
  feito: svg(g('deF1', 0.4, 1, '#A8F5CB', '#35B77A', '#157048'),
    `${chao(44)}<rect x="24" y="22" width="112" height="112" rx="34" fill="url(#deF1)"/><path d="M53 81l20 20 36-42" fill="none" stroke="#0C4A2F" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" opacity="0.32" transform="translate(0 5)"/><path d="M53 79l20 20 36-42" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>${brilho('M38 56a22 22 0 0 1 18-20', 5)}`),
  prancheta: svg(g('deR1', 0.3, 1, '#7FD3F0', '#1F7698') + g('deR2', 0.3, 1, '#FFFFFF', '#D3E4EC') + g('deR3', 0.2, 1, '#F5F6FA', '#8C93A3'),
    `${chao(46)}<rect x="28" y="26" width="104" height="114" rx="16" fill="url(#deR1)"/><rect x="40" y="42" width="80" height="86" rx="8" fill="url(#deR2)"/><rect x="56" y="16" width="48" height="30" rx="10" fill="url(#deR3)"/><path d="M52 66l6 6 10-11M52 94l6 6 10-11" fill="none" stroke="#2FA36B" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M80 68h28M80 96h28" stroke="#8FB4C4" stroke-width="6" stroke-linecap="round"/>`),
  fogo: svg(g('deO1', 0.3, 1, '#FFC25A', '#FF7A2E', '#D13A22') + g('deO2', 0.3, 1, '#FFF7CF', '#FFC43D'),
    `${chao(34, 144)}<path d="M84 12c6 24 40 40 40 78a44 44 0 0 1-88 2c0-20 10-30 18-42 4 10 8 14 14 16 0-20 2-38 16-54z" fill="url(#deO1)"/><path d="M82 72c4 14 20 22 20 40a22 22 0 0 1-44 0c0-12 6-16 10-24 4 6 6 8 9 9 0-10 1-17 5-25z" fill="url(#deO2)"/>${brilho('M46 92c0-10 3-17 7-23', 5)}`),
  sino: svg(g('deB1', 0.3, 1, '#FFE9A6', '#F2AE35', '#B86A14'),
    `${chao(40, 146)}<circle cx="80" cy="128" r="14" fill="#8E4F10"/><path d="M80 16a11 11 0 0 1 11 11c22 6 33 24 33 46 0 26 6 34 14 42a7 7 0 0 1-5 12H27a7 7 0 0 1-5-12c8-8 14-16 14-42 0-22 11-40 33-46a11 11 0 0 1 11-11z" fill="url(#deB1)"/><path d="M26 116h108" stroke="#8E4F10" stroke-width="5" stroke-linecap="round" opacity="0.4"/>${brilho('M49 78c0-17 6-29 18-35', 6)}`),
  taca: svg(g('deA1', 0.4, 1, '#FFF3B8', '#FFC23D', '#D0761A') + g('deA2', 0.2, 1, '#7A6BD0', '#3B2F86'),
    `${chao(42, 144)}<path d="M44 34H20c0 28 12 42 32 44M116 34h24c0 28-12 42-32 44" fill="none" stroke="#D98A22" stroke-width="10" stroke-linecap="round"/><path d="M71 92h18v24H71z" fill="#C06A14"/><rect x="46" y="114" width="68" height="28" rx="9" fill="url(#deA2)"/><path d="M40 20h80v28c0 32-16 52-40 52S40 80 40 48z" fill="url(#deA1)"/>${brilho('M53 32v20c0 12 3 20 8 27', 6)}`),
} as const;
export type Desenho = keyof typeof DESENHOS;

const DO_EMOJI: Record<string, string> = {
  '🎬': DESENHOS.claquete, '📺': DESENHOS.tv, '📚': ARTES.livro, '📖': ARTES.livro, '🛒': DESENHOS.sacola, '🛍': DESENHOS.sacola,
  '📝': DESENHOS.caderno, '✏': DESENHOS.caderno, '💼': DESENHOS.maleta, '✨': DESENHOS.estrela, '⭐': DESENHOS.estrela, '🗂': DESENHOS.pastas,
  '📁': DESENHOS.pastas, '🪜': DESENHOS.degraus, '✅': DESENHOS.feito, '📋': DESENHOS.prancheta, '🔥': DESENHOS.fogo, '🔔': DESENHOS.sino,
  '🎉': DESENHOS.taca, '🏆': DESENHOS.taca, '📅': ARTES.calendario, '🗓': ARTES.calendario, '💻': ARTES.pc, '🖥': ARTES.pc, '🌙': ARTES.lua, '☀': ARTES.sol,
};

/** O desenho no lugar do emoji, ou nulo quando ele escolheu um que não tem desenho. Pura. */
export const desenhoDoEmoji = (emoji: string | null | undefined): string | null => DO_EMOJI[(emoji ?? '').replace(/\uFE0F/g, '').trim()] ?? null;
