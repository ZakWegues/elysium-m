import type { ArtePalco, CenaPalco, OpcaoPalco } from './palco';
import { condicaoDoTempo } from '../widgets/icones';
import { faseDoCeu, minutosDe } from './ceu';

/**
 * 22/12 — os desenhos do palco e do céu da Início, com volume: luz de cima à esquerda, sombra
 * embaixo e degradê em cada peça (o dono não quer nada chapado). SVG simples, sem filtro: o mesmo
 * texto desenha no celular (react-native-svg) e no PC. A sombra é a própria forma, deslocada e escura.
 */
const g = (id: string, x2: number, y2: number, ...cores: string[]) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${cores.map((c, i) => `<stop offset="${i / (cores.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const bola = (id: string, claro: string, meio: string, fundo: string) =>
  `<radialGradient id="${id}" cx="0.35" cy="0.3" r="0.75"><stop offset="0" stop-color="${claro}"/><stop offset="0.55" stop-color="${meio}"/><stop offset="1" stop-color="${fundo}"/></radialGradient>`;
const svg = (defs: string, corpo: string) => `<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>${corpo}</svg>`;

const SOL = bola('paSol', '#FFF6CF', '#FFC94F', '#E8861B');
const LUA = bola('paLua', '#FFFDF2', '#DAD7E8', '#8582AC');
const NUVEM = g('paNu', 0.2, 1, '#FFFFFF', '#AFC2DC');
const NUVEM_CINZA = g('paNc', 0.2, 1, '#F1F5FB', '#8296B5');
const nuvem = (cor: string, dx = 0, dy = 0) => {
  const d = 'M34 122a22 22 0 0 1 3-44 31 31 0 0 1 58-5 25 25 0 0 1 31 25 19 19 0 0 1-3 24z';
  return `<g transform="translate(${dx} ${dy})"><path d="${d}" fill="#000" opacity="0.2" transform="translate(0 8)"/><path d="${d}" fill="url(#${cor})"/><path d="M46 84a26 26 0 0 1 45-7" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.75"/></g>`;
};
const gota = (x: number, y: number) => `<path d="M${x} ${y}c5 8 8 12 8 17a8 8 0 0 1-16 0c0-5 3-9 8-17z" fill="url(#paGo)"/><path d="M${x - 3} ${y + 14}a4 4 0 0 0 2 6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.8"/>`;
const crateras = '<g fill="#7471A0" opacity="0.32"><circle cx="66" cy="60" r="9"/><circle cx="96" cy="88" r="13"/><circle cx="92" cy="48" r="6"/><circle cx="62" cy="98" r="7"/></g>';
const estrelas = '<g fill="#fff"><circle cx="22" cy="36" r="2.4"/><circle cx="34" cy="126" r="1.8"/><circle cx="146" cy="30" r="2.4"/><circle cx="12" cy="84" r="1.5"/><circle cx="140" cy="126" r="1.6"/></g>';

export const ARTES: Record<Exclude<ArtePalco, 'corpo'>, string> = {
  sol: svg(SOL + NUVEM, `<circle cx="96" cy="70" r="43" fill="#000" opacity="0.14"/><circle cx="96" cy="62" r="43" fill="url(#paSol)"/><path d="M70 44a34 34 0 0 1 22-14" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.6"/>${nuvem('paNu')}`),
  chuva: svg(SOL + NUVEM_CINZA + g('paGo', 0.2, 1, '#D9F0FF', '#4E9BE8'), `<circle cx="104" cy="42" r="30" fill="url(#paSol)"/>${nuvem('paNc', 0, -22)}${gota(50, 112)}${gota(80, 122)}${gota(110, 112)}`),
  lua: svg(LUA, `${estrelas}<circle cx="80" cy="84" r="49" fill="#000" opacity="0.22"/><circle cx="80" cy="76" r="49" fill="url(#paLua)"/>${crateras}<path d="M46 54a42 42 0 0 1 24-20" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.65"/>`),
  cartas: svg(g('paC1', 0.4, 1, '#FFFFFF', '#D3CAF5') + g('paC2', 0.4, 1, '#BFAEF5', '#8F79DB') + g('paC3', 0.4, 1, '#927BDE', '#5F49B0'),
    '<rect x="52" y="30" width="84" height="104" rx="15" fill="#000" opacity="0.2" transform="rotate(13 94 82)"/><rect x="52" y="22" width="84" height="104" rx="15" fill="url(#paC3)" transform="rotate(13 94 74)"/><rect x="42" y="25" width="84" height="104" rx="15" fill="url(#paC2)" transform="rotate(4 84 77)"/><g transform="rotate(-6 71 81)"><rect x="28" y="34" width="86" height="106" rx="15" fill="#000" opacity="0.18"/><rect x="28" y="28" width="86" height="106" rx="15" fill="url(#paC1)"/><rect x="44" y="46" width="38" height="7" rx="3.5" fill="#B5A7E6"/><rect x="44" y="60" width="24" height="7" rx="3.5" fill="#D5CBF6"/><path d="M46 100c9-29 17-29 25 0s16 29 25 0" fill="none" stroke="#5B43B4" stroke-width="6" stroke-linecap="round"/></g>'),
  livro: svg(g('paL1', 0.3, 1, '#FFFFFF', '#D9D0F4') + g('paL2', 0.3, 1, '#F6F1FF', '#C3B6EC') + g('paL3', 0.3, 1, '#FFB45E', '#E0702E'),
    '<ellipse cx="80" cy="130" rx="60" ry="8" fill="#000" opacity="0.26"/><path d="M14 46q34-10 66 6 32-16 66-6v76q-34-8-66 8-32-16-66-8z" fill="url(#paL3)"/><path d="M22 38q30-8 58 8v76q-28-14-58-8z" fill="url(#paL1)"/><path d="M138 38q-30-8-58 8v76q28-14 58-8z" fill="url(#paL2)"/>' +
    '<path d="M80 46v76" stroke="#8F79DB" stroke-width="2.5" opacity="0.55"/><path d="M33 56q18-3 36 5M33 71q18-3 36 5M33 86q14-2 26 2" fill="none" stroke="#9A88DD" stroke-width="5" stroke-linecap="round"/><path d="M92 88q10-26 18-6t18-14" fill="none" stroke="#E0702E" stroke-width="5" stroke-linecap="round"/><path d="M110 40v28l8-6 8 7V39q-8-1-16 1z" fill="#FF7A59"/>'),
  pc: svg(g('paMt', 0.3, 1, '#6B748B', '#1D212C') + g('paTl', 1, 1, '#6CBBFF', '#3445C6'),
    '<ellipse cx="80" cy="144" rx="52" ry="7" fill="#000" opacity="0.28"/><path d="M68 106h24l5 26H63z" fill="#343A49"/><rect x="46" y="128" width="68" height="10" rx="5" fill="url(#paMt)"/><rect x="14" y="26" width="132" height="86" rx="13" fill="url(#paMt)"/><path d="M27 28h106" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.35"/><rect x="21" y="33" width="118" height="69" rx="7" fill="url(#paTl)"/><path d="M21 88l31-26 22 19 25-28 40 34v8a7 7 0 0 1-7 7H28a7 7 0 0 1-7-7z" fill="#141C5C" opacity="0.55"/><path d="M27 38h62L55 70 27 70z" fill="#fff" opacity="0.15"/>'),
  calendario: svg(g('paPa', 0.3, 1, '#FFFFFF', '#F0DDBB') + g('paTo', 0.3, 1, '#FF9F62', '#CC4D24') + g('paAr', 0, 1, '#F5F6FA', '#8C93A3'),
    '<g transform="rotate(5 80 82)"><rect x="24" y="38" width="112" height="104" rx="20" fill="#000" opacity="0.22"/><rect x="24" y="30" width="112" height="104" rx="20" fill="url(#paPa)"/><path d="M24 62V50a20 20 0 0 1 20-20h72a20 20 0 0 1 20 20v12z" fill="url(#paTo)"/><path d="M36 40a14 14 0 0 1 10-5h50" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.6"/><rect x="48" y="20" width="11" height="26" rx="5.5" fill="url(#paAr)"/><rect x="101" y="20" width="11" height="26" rx="5.5" fill="url(#paAr)"/><g fill="#D9BE90"><rect x="40" y="76" width="17" height="14" rx="5"/><rect x="66" y="76" width="17" height="14" rx="5"/><rect x="40" y="100" width="17" height="14" rx="5"/></g><circle cx="104" cy="102" r="20" fill="#000" opacity="0.14"/><circle cx="104" cy="98" r="20" fill="url(#paTo)"/><path d="M95 98l7 7 12-14" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/></g>'),
};

/** Tempo na Início, cartunizado: sol, lua, nuvem, chuva e raio com volume. */
const RAIO = '<path d="M84 92L58 126h17l-9 28 33-40H81l12-22z" fill="#000" opacity="0.18" transform="translate(0 4)"/><path d="M84 88L58 122h17l-9 28 33-40H81l12-22z" fill="url(#paRa)"/>';
export const ARTES_DO_TEMPO = {
  sol: svg(SOL, `<g stroke="#FFD76A" stroke-width="5" stroke-linecap="round" opacity="0.6">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M80 20v-5" transform="rotate(${a} 80 80)"/>`).join('')}</g><circle cx="80" cy="86" r="46" fill="#000" opacity="0.13"/><circle cx="80" cy="80" r="46" fill="url(#paSol)"/><path d="M52 62a36 36 0 0 1 22-16" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.6"/>`),
  solNuvem: ARTES.sol,
  lua: ARTES.lua,
  luaNuvem: svg(LUA + NUVEM, `${estrelas}<circle cx="96" cy="60" r="40" fill="url(#paLua)"/><g transform="translate(16 -14)">${crateras}</g>${nuvem('paNu')}`),
  nuvem: svg(NUVEM + NUVEM_CINZA, `<g transform="translate(34 -26) scale(0.8)">${nuvem('paNc')}</g>${nuvem('paNu')}`),
  chuva: ARTES.chuva,
  chuvaNoite: svg(LUA + NUVEM_CINZA + g('paGo', 0.2, 1, '#D9F0FF', '#4E9BE8'), `<circle cx="104" cy="42" r="28" fill="url(#paLua)"/>${nuvem('paNc', 0, -22)}${gota(50, 112)}${gota(80, 122)}${gota(110, 112)}`),
  raio: svg(NUVEM_CINZA + g('paGo', 0.2, 1, '#D9F0FF', '#4E9BE8') + g('paRa', 0.2, 1, '#FFF0A8', '#F5A623'), `${nuvem('paNc', 0, -26)}${RAIO}${gota(46, 110)}${gota(116, 110)}`),
} as const;
export type ArteDoTempo = keyof typeof ARTES_DO_TEMPO;

/** O desenho e as cores do card do tempo. `icone` e `descricao` são os da leitura. Pura. */
export function tempoDaInicio(icone: string, descricao: string, minuto: number, nascer?: string, porDoSol?: string): { arte: ArteDoTempo; cores: [string, string, string] } {
  const cond = condicaoDoTempo(icone, descricao, Math.floor(minuto / 60)), fase = faseDoCeu(minuto, minutosDe(nascer, 360), minutosDe(porDoSol, 1080));
  const noite = fase === 'noite' || fase === 'madrugada' || fase === 'crepusculo', parcial = /parcial|poucas|entre nuvens/i.test(descricao);
  if (cond === 'tempestade') return { arte: 'raio', cores: ['#5D5C9C', '#37386E', '#1C1D42'] };
  if (cond === 'chuva') return noite ? { arte: 'chuvaNoite', cores: ['#3F5A8C', '#263862', '#141E3C'] } : { arte: 'chuva', cores: ['#5F93C8', '#3A6299', '#223F6B'] };
  const arte: ArteDoTempo = cond === 'nublado' || cond === 'neblina' || cond === 'neve' ? (parcial ? (noite ? 'luaNuvem' : 'solNuvem') : noite ? 'luaNuvem' : 'nuvem') : noite ? 'lua' : 'sol';
  if (noite) return { arte, cores: ['#4A4C9E', '#2B2C68', '#15163A'] };
  if (fase === 'aurora' || fase === 'por') return { arte, cores: ['#F2935C', '#B4527A', '#57337C'] };
  return { arte, cores: arte === 'nuvem' ? ['#7FA6D2', '#5079AB', '#30527F'] : ['#4EA6F2', '#2877D4', '#174C9C'] };
}

/** O relógio do compromisso: mostra a hora marcada de verdade. */
export function relogioArte(ms: number): string {
  const d = new Date(ms), m = d.getMinutes(), h = (d.getHours() % 12) + m / 60;
  const marcas = [0, 90, 180, 270].map((a) => `<circle cx="80" cy="38" r="3.4" transform="rotate(${a} 80 80)" fill="#C9B68F"/>`).join('');
  const ponteiro = (ang: number, y: number, l: number, cor: string) => `<path d="M80 84V${y}" transform="rotate(${ang.toFixed(1)} 80 80)" stroke="${cor}" stroke-width="${l}" stroke-linecap="round"/>`;
  return svg(g('paAro', 0.7, 1, '#FFD98C', '#F08B45', '#B9481F') + bola('paMo', '#FFFFFF', '#FFF6E3', '#E9D3AC') + bola('paPi', '#FFD98C', '#F0904A', '#B9481F'),
    `<g stroke="#8E3517" stroke-width="10" stroke-linecap="round"><path d="M38 134l-10 14M122 134l10 14"/></g><g fill="url(#paPi)"><path d="M20 47a22 22 0 0 1 34-26z"/><path d="M140 47a22 22 0 0 0-34-26z"/></g><circle cx="80" cy="87" r="64" fill="#000" opacity="0.2"/><circle cx="80" cy="80" r="64" fill="url(#paAro)"/><circle cx="80" cy="80" r="53" fill="#8E3517" opacity="0.35"/><circle cx="80" cy="81" r="52" fill="url(#paMo)"/>${marcas}<g opacity="0.16" transform="translate(2 4)">${ponteiro(h * 30, 54, 8, '#000')}${ponteiro(m * 6, 42, 6, '#000')}</g>${ponteiro(h * 30, 54, 8, '#3A3042')}${ponteiro(m * 6, 42, 5.5, '#D65A2C')}<circle cx="80" cy="80" r="6.5" fill="#3A3042"/><circle cx="78.500" cy="78" r="2.200" fill="#fff" opacity="0.7"/><path d="M30 60a54 54 0 0 1 26-28" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.55"/>`);
}

/** O fundo de cada destaque: poucas formas grandes e suaves, nunca riscos (o dono achou poluído). */
const faixa = (d: string, o: number, cor = '#fff') => `<path d="${d}" fill="${cor}" opacity="${o}"/>`;
const traco = (d: string, o: number, l = 2, cor = '#fff') => `<path d="${d}" fill="none" stroke="${cor}" stroke-width="${l}" stroke-linecap="round" opacity="${o}"/>`;
const ONDAS = faixa('M0 262q150-52 300-12t300-30v140H0z', 0.1) + faixa('M0 312q170-40 330-6t270-24v78H0z', 0.1);
/** Luz larga saindo de um ponto: `n` feixes bem fracos. */
const raios = (x: number, y: number, n: number, de: number, passo: number, abre: number, o: number) => Array.from({ length: n }, (_, i) => {
  const a = Math.PI * (de + i * passo), q = (k: number) => `${(x + Math.cos(a + k) * 780).toFixed(0)} ${(y + Math.sin(a + k) * 780).toFixed(0)}`;
  return faixa(`M${x} ${y}L${q(-abre)}L${q(abre)}z`, o);
}).join('');
const FUNDOS: Record<CenaPalco, string> = {
  // Dois feixes de luz do teto do ginásio.
  treino: faixa('M330 0h90L330 360H130z', 0.06) + faixa('M470 0h80L600 300v60H420z', 0.07),
  // Folhas grandes, uma sobre a outra.
  estudo: faixa('M250 90l330-60 60 330H296z', 0.06) + faixa('M380 160l260-30v230H400z', 0.07),
  // Chuva fina e o chão molhado.
  chuva: Array.from({ length: 16 }, (_, i) => { const x = (i * 97) % 640, y = (i * 83) % 300; return traco(`M${x} ${y}l-${8 + (i % 3) * 4} ${26 + (i % 3) * 9}`, 0.13); }).join('') + faixa('M0 322q80-16 160 0t160 0 160 0 160 0v40H0z', 0.16, '#000'),
  manha: raios(452, 190, 5, 1.02, 0.2, 0.12, 0.045) + faixa('M0 300q150-46 300-14t300-26v100H0z', 0.2, '#3A1E46') + faixa('M0 332q170-34 330-8t270-18v54H0z', 0.24, '#3A1E46'),
  // A luz da tela na mesa.
  pc: faixa('M300 360L420 90h120L640 360z', 0.07) + faixa('M0 306h600v54H0z', 0.18, '#000'),
  // Céu com estrelas e a serra.
  noite: Array.from({ length: 18 }, (_, i) => `<circle cx="${(i * 137) % 600}" cy="${(i * 53) % 210}" r="${1 + (i % 3) * 0.6}" fill="#fff" opacity="${0.3 + (i % 4) * 0.12}"/>`).join('') + faixa('M0 290l70-46 60 34 90-70 84 62 70-40 92 58 60-34 74 44v62H0z', 0.2, '#05061A') + faixa('M0 326l90-34 80 26 110-46 100 42 90-28 130 38v36H0z', 0.34, '#05061A'),
  dia: ONDAS,
};
export const fundoDaCena = (cena: CenaPalco) => `<svg viewBox="0 0 600 360" preserveAspectRatio="xMaxYMid slice" xmlns="http://www.w3.org/2000/svg">${FUNDOS[cena]}</svg>`;
/** O céu desenhado atrás do tempo: raios e nuvens de dia, estrelas e serra à noite, chuva quando chove. */
const NUVENS_DO_FUNDO = faixa('M0 292c40-40 96-36 118-6 34-34 96-26 112 10 40-24 88-10 100 20 46-26 104-18 126 14 44-22 100-14 144 18v12H0z', 0.13) + faixa('M0 330c60-30 120-22 150-2 60-28 130-22 170 4 70-26 150-20 280 6v22H0z', 0.16);
const RAIOS_DO_SOL = raios(500, 96, 5, 0.5, 0.24, 0.075, 0.04);
export function fundoDoTempo(arte: ArteDoTempo): string {
  const d = arte === 'chuvaNoite' || arte === 'chuva' || arte === 'raio' ? FUNDOS.chuva : arte === 'lua' || arte === 'luaNuvem' ? FUNDOS.noite : `${arte === 'nuvem' ? '' : RAIOS_DO_SOL}${NUVENS_DO_FUNDO}`;
  return `<svg viewBox="0 0 600 360" preserveAspectRatio="xMaxYMid slice" xmlns="http://www.w3.org/2000/svg">${d}</svg>`;
}
/** O desenho do destaque: o relógio marca a hora do compromisso; os outros são fixos. */
export const arteDoPalco = (o: Pick<OpcaoPalco, 'arte' | 'ceu'>): string => (o.arte === 'corpo' ? '' : o.arte === 'calendario' ? relogioArte(o.ceu ?? Date.now()) : ARTES[o.arte]);

/** Uma rápida muda de cor com a matéria: claro no escuro, escuro no claro. */
export const COR_DA_MATERIA: Record<string, { escuro: string; claro: string }> = {
  port: { escuro: '#FF9DB0', claro: '#B23A58' }, lit: { escuro: '#E7A6F2', claro: '#8B3F9E' }, mat: { escuro: '#8FB4FF', claro: '#2F5FBF' },
  fis: { escuro: '#B9A2FF', claro: '#6243C4' }, qui: { escuro: '#7FE0C2', claro: '#17795D' }, bio: { escuro: '#A6DD7E', claro: '#4B7A1E' },
  hist: { escuro: '#F2B679', claro: '#A05A12' }, geo: { escuro: '#7DD3EE', claro: '#17708E' }, ing: { escuro: '#FF9F8A', claro: '#B3452C' },
  filo: { escuro: '#E8CD7A', claro: '#856407' },
};
export const corDaMateria = (id: string | undefined) => COR_DA_MATERIA[id ?? ''] ?? { escuro: '#CFC1FF', claro: '#5B43B4' };
