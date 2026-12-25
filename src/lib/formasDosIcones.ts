/**
 * 24/12 — a família de ícones do ELYSIUM, desenhada aqui (o ícone do app é outro). Uma silhueta só,
 * em camadas, com duas peles:
 *   Básico: corpo translúcido na cor do tema, contorno firme e luz caindo de cima.
 *   Colorido: a mesma forma cheia, na cor do assunto, com detalhe branco.
 * O PC recebe a mesma lista por `scripts/copiar-do-celular.mjs`. Grade de 24, traço redondo.
 */
export const CORES_DO_ICONE = {
  azul: ['#8CC4FF', '#2C6BDB'], roxo: ['#C2A8FF', '#6B43D8'], verde: ['#7CE8AE', '#1B965C'], vermelho: ['#FF9F92', '#D63A33'], laranja: ['#FFC583', '#E56C22'],
  rosa: ['#FFA6D1', '#D03F88'], ciano: ['#86E8F2', '#188FA6'], grafite: ['#BCC7E2', '#616E97'], dourado: ['#FFE391', '#E2931A'],
} as const;
export type CorDoIcone = keyof typeof CORES_DO_ICONE;
/** A cor de cada área do app (theme/areas.ts) nesta família: ícone, quadradinho e barra falam a mesma cor. */
export const COR_DA_AREA = { hoje: 'dourado', academia: 'verde', musculo: 'laranja', estudo: 'azul', musica: 'laranja', pc: 'grafite', ely: 'roxo', planos: 'ciano', clima: 'azul', jogos: 'rosa' } as const satisfies Record<string, CorDoIcone>;
/** A cor cheia do Colorido: quadradinho, cartão e aba aberta. Branco se lê nas duas pontas. */
export const CHEIAS: Record<CorDoIcone, readonly [string, string]> = {
  azul: ['#2F6BDD', '#1B3F91'], roxo: ['#7B4BE0', '#47289A'], verde: ['#17804D', '#0D4F30'], vermelho: ['#CE3F39', '#84201B'], laranja: ['#C24E14', '#7C2E08'],
  rosa: ['#C93B80', '#7E1F4E'], ciano: ['#0F7A89', '#094B55'], grafite: ['#5D6A92', '#343D5E'], dourado: ['#AE6400', '#743F00'],
};
export interface Forma {
  /** A cor do assunto no Colorido. Sem cor: é controle (setas, fechar, tocar), sempre na cor do texto. */
  cor?: CorDoIcone;
  /** O corpo. */
  c?: string;
  /** A peça de trás ou de baixo, um tom mais fundo. */
  t?: string;
  /** Traço por cima do corpo. */
  d?: string;
  /** Miolo cheio por cima do corpo. */
  p?: string;
  /** Traço solto, fora do corpo. */
  h?: string;
  /** Riscado: desligado. */
  r?: true;
}

/** Retângulo de canto redondo. */
const R = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1-${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1-${r}-${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r}-${r}z`;
/** Bola. */
const B = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0z`;

const RODA = B(12, 12, 9), CAIXA = R(3.5, 3.5, 17, 17, 5), FOLHA = 'M7 2.8h6.6L19 8.2V19a2.2 2.2 0 0 1-2.2 2.2H7A2.2 2.2 0 0 1 4.8 19V5A2.2 2.2 0 0 1 7 2.8z', DOBRA = 'M13.4 3v3.6a1.8 1.8 0 0 0 1.8 1.8h3.6';
const BALAO = 'M12 3.3c5 0 9 3.5 9 8s-4 8-9 8c-1.1 0-2.2-.2-3.2-.5L4.3 20.7l1-3.8C3.9 15.5 3 13.5 3 11.3c0-4.5 4-8 9-8z';
const NUVEM = 'M7.2 18.5a4.4 4.4 0 0 1-.6-8.75 5.8 5.8 0 0 1 11.2 1.05 3.9 3.9 0 0 1-.5 7.7z', NUVEM_ALTA = 'M7.2 15.5a4.2 4.2 0 0 1-.6-8.35 5.8 5.8 0 0 1 11.2 1.05 3.7 3.7 0 0 1-.5 7.3z';
const ESTRELA = 'M12 2.9l2.7 5.6 6.1.85-4.45 4.25 1.1 6.05L12 16.75 6.55 19.65l1.1-6.05L3.2 9.35l6.1-.85z';
const CORACAO = 'M12 20.3C6 16.3 3 12.9 3 9.2A4.7 4.7 0 0 1 7.7 4.4c1.8 0 3.3.9 4.3 2.4 1-1.5 2.5-2.4 4.3-2.4A4.7 4.7 0 0 1 21 9.2c0 3.7-3 7.1-9 11.1z';
const SINO = 'M12 3a6 6 0 0 1 6 6c0 4.2 1.2 5.8 2.1 6.7.6.6.2 1.7-.7 1.7H4.6c-.9 0-1.3-1.1-.7-1.7C4.8 14.8 6 13.2 6 9a6 6 0 0 1 6-6z';
const CAMERA = 'M5 6.8h2.4l1.25-1.9A1.9 1.9 0 0 1 10.25 4h3.5a1.9 1.9 0 0 1 1.6.9l1.25 1.9H19a2.3 2.3 0 0 1 2.3 2.3v8.6A2.3 2.3 0 0 1 19 20H5a2.3 2.3 0 0 1-2.3-2.3V9.1A2.3 2.3 0 0 1 5 6.8z';
const CAIXA_DE_SOM = 'M11.5 4.9v14.2c0 .85-1 1.3-1.65.75L6.3 16.7H4.3A1.8 1.8 0 0 1 2.5 14.9V9.1a1.8 1.8 0 0 1 1.8-1.8h2l3.55-3.15c.65-.55 1.65-.1 1.65.75z';
const MIC = R(8.5, 2.5, 7, 12.5, 3.5), PE_DO_MIC = 'M5.2 11.5a6.8 6.8 0 0 0 13.6 0M12 18.3v3.2';
const PILHA = R(2.5, 6.5, 16.5, 11, 3), PASTA = 'M5 4.5h4.2c.6 0 1.2.3 1.6.8L12.2 7H19a2.5 2.5 0 0 1 2.5 2.5V17a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 17V7A2.5 2.5 0 0 1 5 4.5z';
const PINO = 'M12 2.5a7.3 7.3 0 0 1 7.3 7.3c0 4.6-4 8.5-6.3 11-.55.6-1.45.6-2 0-2.3-2.5-6.3-6.4-6.3-11A7.3 7.3 0 0 1 12 2.5z', GOTA = 'M12 2.5c3.5 4 6.5 7.3 6.5 11.2a6.5 6.5 0 0 1-13 0C5.5 9.8 8.5 6.5 12 2.5z';
const LAPIS = 'M15.3 4.2a2.5 2.5 0 0 1 3.5 0l1 1a2.5 2.5 0 0 1 0 3.5L9.3 19.2l-5.3 1.3c-.3.1-.6-.2-.5-.5L4.8 14.7z', CADEADO = R(4.5, 10.3, 15, 11, 3.5), OLHO = 'M12 5c4.6 0 8 3.1 9.7 6.3a1.5 1.5 0 0 1 0 1.4C20 15.9 16.6 19 12 19s-8-3.1-9.7-6.3a1.5 1.5 0 0 1 0-1.4C4 8.1 7.4 5 12 5z';
const TELA = R(2.5, 3.5, 19, 13, 3), LUA = 'M20.6 14.3A8.7 8.7 0 1 1 9.7 3.4c.6-.2 1.1.45.8 1a6.9 6.9 0 0 0 9.1 9.1c.55-.3 1.2.2 1 .8z', RAIO = 'M13.7 2.7 4.7 13.2c-.4.5-.05 1.3.6 1.3h5.5l-.8 6.3c-.1.8.9 1.2 1.4.6l8.2-10.6c.4-.5 0-1.3-.6-1.3h-5.2l1.3-6.2c.15-.8-.9-1.3-1.4-.6z';
const RAIOS = 'M12 2v1.8M12 20.2V22M2 12h1.8M20.2 12H22M4.9 4.9l1.3 1.3M17.8 17.8l1.3 1.3M4.9 19.1l1.3-1.3M17.8 6.2l1.3-1.3', RISCO = 'M3.5 3.5l17 17', JOINHA = 'M8.3 10.5l3.4-7c.2-.4.6-.7 1.1-.6 1.4.2 2.3 1.5 2 2.9l-.7 3.2h4.7a2.3 2.3 0 0 1 2.2 2.9l-1.7 6.5a2.3 2.3 0 0 1-2.2 1.7H8.3z';
const PLAY = 'M7.5 4.7v14.6c0 .9 1 1.45 1.75.95l11-7.3a1.15 1.15 0 0 0 0-1.9l-11-7.3A1.15 1.15 0 0 0 7.5 4.7z', PULO = 'M5 5.7v12.6c0 .9 1 1.4 1.7.9l9-6.3a1.1 1.1 0 0 0 0-1.8l-9-6.3C6 4.3 5 4.8 5 5.7z', VOLTA_PULO = 'M19 5.7v12.6c0 .9-1 1.4-1.7.9l-9-6.3a1.1 1.1 0 0 1 0-1.8l9-6.3c.7-.5 1.7 0 1.7.9z';
const ENGRENAGEM = 'M10.3 3.3a1.75 1.75 0 0 1 3.4 0l.3 1.3 1.6.7 1.2-.7a1.75 1.75 0 0 1 2.4 2.4l-.7 1.2.7 1.6 1.3.3a1.75 1.75 0 0 1 0 3.4l-1.3.3-.7 1.6.7 1.2a1.75 1.75 0 0 1-2.4 2.4l-1.2-.7-1.6.7-.3 1.3a1.75 1.75 0 0 1-3.4 0L10 19l-1.6-.7-1.2.7a1.75 1.75 0 0 1-2.4-2.4l.7-1.2-.7-1.6-1.3-.3a1.75 1.75 0 0 1 0-3.4l1.3-.3.7-1.6-.7-1.2a1.75 1.75 0 0 1 2.4-2.4l1.2.7 1.6-.7z';

export const FORMAS = {
  // Controles: sempre na cor do texto.
  x: { h: 'M6 6l12 12M18 6L6 18' }, check: { h: 'M4.5 12.8l5 5L19.5 7' }, plus: { h: 'M12 4.5v15M4.5 12h15' }, minus: { h: 'M4.5 12h15' },
  'chevron-down': { h: 'M6 9.3l6 6 6-6' }, 'chevron-up': { h: 'M6 14.7l6-6 6 6' }, 'chevron-left': { h: 'M14.7 6l-6 6 6 6' }, 'chevron-right': { h: 'M9.3 6l6 6-6 6' },
  'chevrons-down': { h: 'M6.5 6.5l5.5 5 5.5-5M6.5 12.8l5.5 5 5.5-5' }, 'chevrons-up': { h: 'M6.5 17.5l5.5-5 5.5 5M6.5 11.2l5.5-5 5.5 5' },
  'arrow-up': { h: 'M12 19.5v-15M5.5 11L12 4.5 18.5 11' }, 'arrow-down': { h: 'M12 4.5v15M5.5 13l6.5 6.5 6.5-6.5' }, 'arrow-left': { h: 'M19.5 12h-15M11 5.5L4.5 12l6.5 6.5' }, 'arrow-right': { h: 'M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5' }, 'arrow-up-right': { h: 'M6.5 17.5l11-11M8.5 6.5h9v9' },
  'corner-down-left': { h: 'M19.5 4.5v6a4 4 0 0 1-4 4h-11M9 9.5l-5 5 5 5' }, 'corner-up-left': { h: 'M19.5 19.5v-6a4 4 0 0 0-4-4h-11M9 14.5l-5-5 5-5' },
  menu: { h: 'M4 6.5h16M4 12h16M4 17.5h10' }, 'more-horizontal': { p: B(5, 12, 2) + B(12, 12, 2) + B(19, 12, 2) }, 'more-vertical': { p: B(12, 5, 2) + B(12, 12, 2) + B(12, 19, 2) }, grip: { p: [5, 12, 19].map((y) => B(9, y, 1.6) + B(15, y, 1.6)).join('') },
  'maximize-2': { h: 'M14.5 4H20v5.5M9.5 20H4v-5.5M20 4l-6.5 6.5M4 20l6.5-6.5' }, 'minimize-2': { h: 'M19.5 10H14V4.5M4.5 14H10v5.5M14 10l6.5-6.5M10 14l-6.5 6.5' }, move: { h: 'M12 3v18M3 12h18M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5' },
  'refresh-cw': { h: 'M20 4.5v5h-5M4 19.5v-5h5M5 9.5a7.5 7.5 0 0 1 12.5-2.8L20 9.5M19 14.5a7.5 7.5 0 0 1-12.5 2.8L4 14.5' }, 'rotate-cw': { h: 'M20 4v5.5h-5.5M19.3 9.5a8 8 0 1 0 .5 4.5' }, 'rotate-ccw': { h: 'M4 4v5.5h5.5M4.7 9.5a8 8 0 1 1-.5 4.5' },
  repeat: { h: 'M16.5 2.5l3.5 3.5-3.5 3.5M4 11.5V10a4 4 0 0 1 4-4h12M7.5 21.5L4 18l3.5-3.5M20 12.5V14a4 4 0 0 1-4 4H4' }, 'repeat-1': { h: 'M16.5 2.5l3.5 3.5-3.5 3.5M4 11.5V10a4 4 0 0 1 4-4h12M7.5 21.5L4 18l3.5-3.5M20 12.5V14a4 4 0 0 1-4 4H4M11 10.5l1.3-.8v4.8' },
  shuffle: { h: 'M16.5 3.5H20.5v4M20.5 3.5L4 20M16.5 20.5h4v-4M14.8 14.8l5.7 5.7M4 4l5 5' }, 'external-link': { h: 'M14.5 3.5h6v6M20.5 3.5l-9 9M18.5 14v4a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V8A2.5 2.5 0 0 1 6 5.5h4' },
  play: { p: PLAY }, pause: { p: R(5.5, 4, 4.7, 16, 1.8) + R(13.8, 4, 4.7, 16, 1.8) }, 'skip-forward': { p: PULO + R(17.3, 4.8, 2.7, 14.4, 1.3) }, 'skip-back': { p: VOLTA_PULO + R(4, 4.8, 2.7, 14.4, 1.3) }, 'fast-forward': { p: 'M3 6.6v10.8c0 .8.9 1.25 1.55.8l7.5-5.4a1 1 0 0 0 0-1.6l-7.5-5.4C3.9 5.35 3 5.8 3 6.6zM12.7 6.6v10.8c0 .8.9 1.25 1.55.8l7.5-5.4a1 1 0 0 0 0-1.6l-7.5-5.4c-.65-.45-1.55 0-1.55.8z' },
  bold: { h: 'M7 4.5h6a3.7 3.7 0 0 1 0 7.5H7zM7 12h7a3.8 3.8 0 0 1 0 7.5H7z' }, italic: { h: 'M10 4.5h8M6 19.5h8M14.5 4.5l-5 15' }, underline: { h: 'M6.5 4v7a5.5 5.5 0 0 0 11 0V4M5 20.5h14' }, type: { h: 'M4.5 7.5V4.5h15v3M12 4.5v15M8.5 19.5h7' },
  loader: { h: 'M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M5.3 18.7l2.8-2.8M15.9 8.1l2.8-2.8' }, percent: { h: `M18.5 5.5l-13 13${B(7, 7, 2.5)}${B(17, 17, 2.5)}` },

  // Lugares do app e aparelhos.
  home: { cor: 'laranja', c: 'M10.5 3.3a2.4 2.4 0 0 1 3 0l6 4.9a2.6 2.6 0 0 1 1 2v8.3a2.5 2.5 0 0 1-2.5 2.5H6a2.5 2.5 0 0 1-2.5-2.5v-8.3c0-.8.4-1.5 1-2z', d: 'M9.3 21v-5a2.7 2.7 0 0 1 5.4 0v5' },
  'message-circle': { cor: 'roxo', c: BALAO, p: B(8, 11.4, 1.2) + B(12, 11.4, 1.2) + B(16, 11.4, 1.2) }, 'message-square': { cor: 'roxo', c: 'M6 3.5h12A3.5 3.5 0 0 1 21.5 7v7a3.5 3.5 0 0 1-3.5 3.5h-6.5L7 21v-3.5H6A3.5 3.5 0 0 1 2.5 14V7A3.5 3.5 0 0 1 6 3.5z', d: 'M7.5 8.5h9M7.5 12.5h5.5' },
  monitor: { cor: 'azul', c: TELA, h: 'M8 20.7h8M12 16.5v4', d: 'M6.3 7.2h4.5' }, tv: { cor: 'azul', c: R(2.5, 7, 19, 13.5, 3.5), h: 'M7.5 2.5L12 7l4.5-4.5', d: 'M6.3 11h4.5' }, smartphone: { cor: 'roxo', c: R(6, 2.2, 12, 19.6, 3.2), d: 'M10.3 18.5h3.4' },
  settings: { cor: 'grafite', c: ENGRENAGEM, p: B(12, 12, 2.7) }, sliders: { cor: 'grafite', h: 'M5 3.5v8M5 17.5v3M12 3.5v2M12 11.5v9M19 3.5v7M19 16.5v4', c: B(5, 14.5, 2.7) + B(12, 8.5, 2.7) + B(19, 13.5, 2.7) },
  inbox: { cor: 'azul', c: 'M7.3 4h9.4c1 0 1.8.6 2.2 1.4l2.4 5.8c.1.3.2.6.2 1V17.5a2.5 2.5 0 0 1-2.5 2.5H5a2.5 2.5 0 0 1-2.5-2.5v-5.3c0-.4.1-.7.2-1l2.4-5.8C5.5 4.6 6.3 4 7.3 4z', d: 'M3 12.5h4.7l1.6 2.7h5.4l1.6-2.7H21' },
  grid: { cor: 'azul', c: R(3, 3, 8, 8, 2.5) + R(13, 13, 8, 8, 2.5), t: R(13, 3, 8, 8, 2.5) + R(3, 13, 8, 8, 2.5) }, layout: { cor: 'azul', c: CAIXA, d: 'M3.8 9h16.4M9.5 9.3v11' }, layers: { cor: 'verde', c: 'M10.9 2.9a2.4 2.4 0 0 1 2.2 0l7.3 3.8c.8.4.8 1.6 0 2l-7.3 3.8a2.4 2.4 0 0 1-2.2 0L3.6 8.7c-.8-.4-.8-1.6 0-2z', h: 'M3.5 12.5l7.5 3.8c.6.3 1.4.3 2 0l7.5-3.8M3.5 16.7l7.5 3.8c.6.3 1.4.3 2 0l7.5-3.8' },
  search: { cor: 'azul', c: B(10.5, 10.5, 7), h: 'M15.8 15.8l5 5', d: 'M7 10a3.6 3.6 0 0 1 3-3' }, bell: { cor: 'dourado', c: SINO, h: 'M9.8 20.5a2.5 2.5 0 0 0 4.4 0' }, 'bell-off': { cor: 'grafite', c: SINO, h: 'M9.8 20.5a2.5 2.5 0 0 0 4.4 0', r: true },
  user: { cor: 'roxo', c: B(12, 7.5, 4.5), t: 'M12 14c4.6 0 8 2.3 8.5 5.3.2 1-.6 1.9-1.7 1.9H5.2c-1.1 0-1.9-.9-1.7-1.9C4 16.3 7.4 14 12 14z' }, users: { cor: 'roxo', c: B(9, 8, 4) + 'M9 14.2c3.9 0 6.7 2 7 4.9.1.9-.6 1.6-1.5 1.6h-11c-.9 0-1.6-.7-1.5-1.6.3-2.9 3.1-4.9 7-4.9z', h: 'M15.8 4.5a3.7 3.7 0 0 1 0 7M18 14.7c2.2.7 3.7 2.2 4 4.4' },
  calendar: { cor: 'vermelho', c: R(3, 4.5, 18, 16.5, 4), h: 'M8 2.5V6M16 2.5V6', d: 'M3.5 10h17', p: B(8, 14, 1.2) + B(12, 14, 1.2) + B(16, 14, 1.2) + B(8, 17.5, 1.2) }, clock: { cor: 'laranja', c: RODA, d: 'M12 7v5.3l3.4 2' },
  book: { cor: 'azul', c: 'M7.5 2.8h10.5A1.5 1.5 0 0 1 19.5 4.3v15.4a1.5 1.5 0 0 1-1.5 1.5H7.5a3 3 0 0 1-3-3V5.8a3 3 0 0 1 3-3z', d: 'M4.8 18a2.8 2.8 0 0 1 2.7-2h11.8M9 7h6' }, 'book-open': { cor: 'azul', c: 'M12 6.3C10.3 5 8 4.3 4.3 4.2A1.7 1.7 0 0 0 2.5 6v11.3c0 1 .8 1.7 1.7 1.7 3.5.1 6 .7 7.8 2 1.8-1.3 4.3-1.9 7.8-2 .9 0 1.7-.7 1.7-1.7V6a1.7 1.7 0 0 0-1.8-1.8C16 4.3 13.7 5 12 6.3z', d: 'M12 6.8v13.7' }, graduation: { cor: 'azul', c: 'M11 4.1a2.4 2.4 0 0 1 2 0l8.2 3.7c.9.4.9 1.6 0 2L13 13.5a2.4 2.4 0 0 1-2 0L2.8 9.8c-.9-.4-.9-1.6 0-2z', t: 'M6.3 13l4.2 1.9c1 .4 2 .4 3 0l4.2-1.9v3.6c0 1.8-2.7 3.2-5.7 3.2s-5.7-1.4-5.7-3.2z', h: 'M21.3 10v5.5' },
  activity: { cor: 'verde', c: CAIXA, d: 'M6.3 12.3h2.4l2-5 2.8 9.4 2-4.4h2.2' }, 'bar-chart-2': { cor: 'verde', c: R(3, 12, 5, 9, 1.8) + R(9.5, 3, 5, 18, 1.8), t: R(16, 8, 5, 13, 1.8) }, 'trending-up': { cor: 'verde', h: 'M15 6.5h6v6M21 6.5l-7.5 7.5-4-4L3 16.5' }, award: { cor: 'dourado', c: B(12, 8.7, 6.2), t: 'M8.3 15.3L7 21c-.1.5.4.9.9.6l4.1-2.3 4.1 2.3c.5.3 1-.1.9-.6l-1.3-5.7a7.7 7.7 0 0 1-7.4 0z', d: 'M9.6 8.9l1.7 1.7 3.2-3.5' },
  target: { cor: 'vermelho', c: RODA, d: B(12, 12, 4.7), p: B(12, 12, 1.7) }, flag: { cor: 'vermelho', c: 'M5 4.5c3-1.7 5.5-1.2 8 0 2 1 3.9 1.2 6 .4.5-.2 1 .1 1 .7v7.9c0 .4-.2.7-.6.9-2.6 1-4.7.8-7-.3-2.3-1.1-4.7-1.3-7.4-.1z', h: 'M5 3v18.5' }, compass: { cor: 'vermelho', c: RODA, p: 'M15.9 7.3l-5.2 2.2a2.2 2.2 0 0 0-1.2 1.2l-2.2 5.2c-.2.5.3 1 .8.8l5.2-2.2a2.2 2.2 0 0 0 1.2-1.2l2.2-5.2c.2-.5-.3-1-.8-.8z' },

  // Som, música e vídeo.
  music: { cor: 'laranja', c: B(6.5, 17.5, 3.5) + B(17.5, 15.5, 3.5), h: 'M10 17.5V6.2c0-.7.5-1.3 1.2-1.5l8.3-1.9c.8-.2 1.5.4 1.5 1.2v11.5M10 9.5l11-2.6' }, headphones: { cor: 'laranja', c: R(2.5, 13, 5.5, 8, 2.5) + R(16, 13, 5.5, 8, 2.5), h: 'M4 13.5V12a8 8 0 0 1 16 0v1.5' }, disc: { cor: 'laranja', c: RODA, p: B(12, 12, 2.2), d: 'M6.5 11.5A5.7 5.7 0 0 1 11.5 6.5' }, radio: { cor: 'laranja', c: B(12, 12, 3), h: 'M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.8 19.2a10.2 10.2 0 0 1 0-14.4M19.2 4.8a10.2 10.2 0 0 1 0 14.4' },
  speaker: { cor: 'laranja', c: R(5, 2.5, 14, 19, 3.5), d: B(12, 14.5, 3.7), p: B(12, 6.5, 1.3) }, 'volume-1': { cor: 'verde', c: CAIXA_DE_SOM, h: 'M15.3 9a4.3 4.3 0 0 1 0 6' }, 'volume-2': { cor: 'verde', c: CAIXA_DE_SOM, h: 'M15.3 9a4.3 4.3 0 0 1 0 6M18.2 6.2a8.3 8.3 0 0 1 0 11.6' }, 'volume-x': { cor: 'grafite', c: CAIXA_DE_SOM, h: 'M15.5 9.5l5 5M20.5 9.5l-5 5' },
  mic: { cor: 'vermelho', c: MIC, h: PE_DO_MIC }, 'mic-off': { cor: 'grafite', c: MIC, h: PE_DO_MIC, r: true }, video: { cor: 'vermelho', c: R(2, 5.5, 13.5, 13, 3.5), t: 'M17 10.2l3.7-2.5c.55-.35 1.3 0 1.3.65v7.3c0 .65-.75 1-1.3.65L17 13.8z' }, youtube: { cor: 'vermelho', c: R(2, 5, 20, 14, 4.5), p: 'M10 9.2v5.6c0 .4.4.6.7.4l4.6-2.8a.5.5 0 0 0 0-.8l-4.6-2.8c-.3-.2-.7 0-.7.4z' }, film: { cor: 'laranja', c: CAIXA, d: 'M8 3.8v16.4M16 3.8v16.4M3.8 12h16.4M4 8h4M4 16h4M16 8h4M16 16h4' },
  camera: { cor: 'roxo', c: CAMERA, d: B(12, 13, 3.8) }, 'camera-off': { cor: 'grafite', c: CAMERA, d: B(12, 13, 3.8), r: true }, image: { cor: 'roxo', c: CAIXA, d: 'M4 16.5l4-4a1.8 1.8 0 0 1 2.5 0L18 20M14.5 16l1.7-1.7a1.8 1.8 0 0 1 2.5 0l1.5 1.5', p: B(15, 8.5, 1.7) },
  'pause-circle': { cor: 'verde', c: RODA, d: 'M9.7 8.5v7M14.3 8.5v7' }, square: { c: R(5, 5, 14, 14, 4) }, circle: { c: B(12, 12, 8.5) },

  // Computador.
  cpu: { cor: 'verde', c: R(5, 5, 14, 14, 3.5), d: R(9.3, 9.3, 5.4, 5.4, 1.3), h: 'M9 2v2.5M15 2v2.5M9 19.5V22M15 19.5V22M2 9h2.5M2 15h2.5M19.5 9H22M19.5 15H22' }, 'hard-drive': { cor: 'azul', c: 'M7 4.5h10c1 0 1.9.6 2.3 1.5l2 5c.1.3.2.7.2 1v5A2.5 2.5 0 0 1 19 19.5H5A2.5 2.5 0 0 1 2.5 17v-5c0-.3.1-.7.2-1l2-5C5.1 5.1 6 4.5 7 4.5z', d: 'M3 12.5h18', p: B(6.8, 16, 1.2) + B(10.5, 16, 1.2) }, server: { cor: 'azul', c: R(2.5, 3, 19, 8, 2.5), t: R(2.5, 13, 19, 8, 2.5), p: B(6.5, 7, 1.2) + B(6.5, 17, 1.2), d: 'M12 7h5.5M12 17h5.5' },
  terminal: { cor: 'grafite', c: R(2.5, 3.5, 19, 17, 4), d: 'M7 9l3 3-3 3M12.5 15.5h4.5' }, code: { cor: 'azul', h: 'M8 6.5L2.5 12 8 17.5M16 6.5l5.5 5.5-5.5 5.5M13.7 4.5l-3.4 15' }, command: { cor: 'grafite', c: R(8.7, 8.7, 6.6, 6.6, .5), h: 'M8.7 8.7H6.2a2.7 2.7 0 1 1 2.5-2.5zM15.3 8.7V6.2a2.7 2.7 0 1 1 2.5 2.5zM15.3 15.3h2.5a2.7 2.7 0 1 1-2.5 2.5zM8.7 15.3v2.5a2.7 2.7 0 1 1-2.5-2.5z' }, 'mouse-pointer': { cor: 'azul', c: 'M4.2 3.2l15.3 6.2c.8.3.75 1.5-.1 1.7l-6.3 1.7a1.3 1.3 0 0 0-.9.9l-1.7 6.3c-.2.85-1.4.9-1.7.1L3 4.4c-.3-.75.45-1.5 1.2-1.2z', h: 'M14.5 14.5l6 6' }, mouse: { cor: 'azul', c: R(5.5, 2.5, 13, 19, 6.5), d: 'M12 6.5v3.5' },
  battery: { cor: 'verde', c: PILHA, h: 'M21.8 10.3v3.4', p: R(5, 9, 4, 6, 1.2) }, 'battery-charging': { cor: 'verde', c: PILHA, h: 'M21.8 10.3v3.4', p: 'M11.6 8l-4 4.7c-.2.3 0 .7.35.7h2.4l-.6 2.9c-.05.4.45.6.7.3l3.6-4.6c.2-.3 0-.7-.35-.7h-2.2l.85-3c.1-.4-.45-.7-.75-.3z' }, plug: { cor: 'verde', c: 'M6 8h12v3.5a6 6 0 0 1-12 0z', h: 'M9 2.5V8M15 2.5V8M12 17.5v4' }, power: { cor: 'vermelho', h: 'M12 2.5v8.5M17.7 6.3a8 8 0 1 1-11.4 0' }, zap: { cor: 'dourado', c: RAIO },
  wifi: { cor: 'azul', h: 'M2.5 9a14 14 0 0 1 19 0M5.8 12.8a9.2 9.2 0 0 1 12.4 0M9 16.5a4.5 4.5 0 0 1 6 0', c: B(12, 19.7, 1.3) }, 'wifi-off': { cor: 'grafite', h: 'M2.5 9a14 14 0 0 1 4.5-2.7M11.5 5.2a14 14 0 0 1 10 3.8M5.8 12.8a9.2 9.2 0 0 1 4-2.2M15.5 11.3a9 9 0 0 1 2.7 1.5M9 16.5a4.5 4.5 0 0 1 6 0', r: true, c: B(12, 19.7, 1.3) }, thermometer: { cor: 'vermelho', c: 'M12 2.5a3 3 0 0 1 3 3v8.2a4.7 4.7 0 1 1-6 0V5.5a3 3 0 0 1 3-3z', d: 'M12 8v7', p: B(12, 17.3, 1.9) }, tool: { cor: 'grafite', c: 'M14.5 3.3a5.6 5.6 0 0 1 2.6-.3c.5 0 .7.6.3 1l-2.4 2.4.3 2.3 2.3.3L20 6.6c.4-.4 1-.2 1 .3a5.7 5.7 0 0 1-7.6 6l-6.6 6.7a2.4 2.4 0 0 1-3.4-3.4l6.7-6.6a5.7 5.7 0 0 1 4.4-6.3z' },

  // Arquivos e escrita.
  file: { cor: 'azul', c: FOLHA, d: DOBRA }, 'file-text': { cor: 'azul', c: FOLHA, d: DOBRA + 'M8.5 13h7M8.5 17h4.5' }, folder: { cor: 'dourado', c: PASTA, d: 'M3 11h18' }, archive: { cor: 'laranja', c: 'M4 9h16v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18z', t: R(2.5, 3.5, 19, 5.5, 1.8), d: 'M10 13h4' }, box: { cor: 'laranja', c: 'M10.8 2.8a2.4 2.4 0 0 1 2.4 0l6.6 3.8c.7.4 1.2 1.2 1.2 2v6.8c0 .8-.5 1.6-1.2 2l-6.6 3.8a2.4 2.4 0 0 1-2.4 0l-6.6-3.8a2.4 2.4 0 0 1-1.2-2V8.6c0-.8.5-1.6 1.2-2z', d: 'M3.7 7.7l8.3 4.7 8.3-4.7M12 12.4v8.8' },
  save: { cor: 'azul', c: 'M6 3h9.5c.7 0 1.3.3 1.8.7l3 3c.4.5.7 1.1.7 1.8V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z', d: 'M7.5 21v-6.5h9V21M8 3.3v4.2h6' }, copy: { cor: 'laranja', c: R(8.5, 8.5, 12.5, 12.5, 3.2), h: 'M5.5 15.5A2.5 2.5 0 0 1 3 13V6a3 3 0 0 1 3-3h7a2.5 2.5 0 0 1 2.5 2.5' }, clipboard: { cor: 'rosa', c: 'M8 4.5H7a2.7 2.7 0 0 0-2.7 2.7v11.3A2.7 2.7 0 0 0 7 21.2h10a2.7 2.7 0 0 0 2.7-2.7V7.2A2.7 2.7 0 0 0 17 4.5h-1a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z', t: R(8, 2.3, 8, 4.4, 1.8), d: 'M8.5 12h7M8.5 16h4.5' }, paperclip: { cor: 'grafite', h: 'M20.5 11.5l-8.3 8.3a5.2 5.2 0 0 1-7.4-7.4l8.6-8.6a3.5 3.5 0 0 1 5 5l-8.5 8.4a1.8 1.8 0 0 1-2.5-2.5l7.6-7.6' },
  'edit-2': { cor: 'laranja', c: LAPIS, d: 'M13.7 6l4.3 4.3' }, 'edit-3': { cor: 'laranja', c: LAPIS, d: 'M13.7 6l4.3 4.3', h: 'M13.5 20.8h7' }, feather: { cor: 'ciano', c: 'M19.7 4.3a5.7 5.7 0 0 0-8 0L6 10v8h8l5.7-5.7a5.7 5.7 0 0 0 0-8z', d: 'M15.5 8.5L6.5 17.5M16.5 13.5h-6', h: 'M6 18l-3.5 3.5' }, 'trash-2': { cor: 'vermelho', c: 'M5 7h14l-.9 12a2.5 2.5 0 0 1-2.5 2.3H8.4A2.5 2.5 0 0 1 5.9 19z', h: 'M3.3 6.7h17.4M8.5 6.5l.8-2.3c.2-.7.8-1.2 1.6-1.2h2.2c.8 0 1.4.5 1.6 1.2l.8 2.3', d: 'M10 11v6M14 11v6' }, delete: { cor: 'vermelho', c: 'M9 4.5h9.5A3 3 0 0 1 21.5 7.5v9a3 3 0 0 1-3 3H9c-.8 0-1.5-.3-2-.9l-5-5.8a1.3 1.3 0 0 1 0-1.6l5-5.8c.5-.6 1.2-.9 2-.9z', d: 'M11 9.5l5 5M16 9.5l-5 5' },
  bookmark: { cor: 'vermelho', c: 'M7.5 2.8h9A2.5 2.5 0 0 1 19 5.3v15c0 .8-.9 1.3-1.6.8L12 17.2l-5.4 3.9c-.7.5-1.6 0-1.6-.8v-15a2.5 2.5 0 0 1 2.5-2.5z' }, tag: { cor: 'rosa', c: 'M5.5 3h5.8c.7 0 1.3.3 1.8.7l7.2 7.2a2.5 2.5 0 0 1 0 3.5l-5.9 5.9a2.5 2.5 0 0 1-3.5 0l-7.2-7.2A2.5 2.5 0 0 1 3 11.3V5.5A2.5 2.5 0 0 1 5.5 3z', p: B(8, 8, 1.7) }, list: { cor: 'verde', h: 'M9.5 6h11M9.5 12h11M9.5 18h7.5', c: B(4.5, 6, 1.7) + B(4.5, 12, 1.7) + B(4.5, 18, 1.7) },
  link: { cor: 'azul', h: 'M10 14a4.5 4.5 0 0 0 6.4 0l3.3-3.3a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.3 3.3a4.5 4.5 0 0 0 6.4 6.4l1.3-1.3' }, mail: { cor: 'azul', c: R(2.5, 4.5, 19, 15, 3.5), d: 'M3.5 7.5l7.2 5.2c.8.6 1.8.6 2.6 0l7.2-5.2' }, send: { cor: 'azul', c: 'M20 2.9L3.3 8.7c-.9.3-1 1.6-.1 2l6.9 3.2 3.2 6.9c.4.9 1.7.8 2-.1L21.1 4c.3-.7-.4-1.4-1.1-1.1z', d: 'M10.3 13.7l4.5-4.5' },
  download: { cor: 'verde', c: 'M8 3h8v6.5h2.8c.8 0 1.2 1 .6 1.5l-6.5 6.2a1.3 1.3 0 0 1-1.8 0L4.6 11c-.6-.5-.2-1.5.6-1.5H8z', h: 'M4 21h16' }, upload: { cor: 'azul', c: 'M8 17V10.5H5.2c-.8 0-1.2-1-.6-1.5l6.5-6.2a1.3 1.3 0 0 1 1.8 0L19.4 9c.6.5.2 1.5-.6 1.5H16V17z', h: 'M4 21h16' }, share: { cor: 'azul', c: 'M8 9H6.5A2.5 2.5 0 0 0 4 11.5v7A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-7A2.5 2.5 0 0 0 17.5 9H16z', h: 'M12 14.5v-12M8 6l4-4 4 4' }, 'share-2': { cor: 'azul', c: B(18, 5.5, 3.2) + B(6, 12, 3.2) + B(18, 18.5, 3.2), h: 'M8.9 10.5l6.2-3.4M8.9 13.5l6.2 3.4' }, 'log-out': { cor: 'vermelho', c: 'M6 3h6.5A2.5 2.5 0 0 1 15 5.5v13a2.5 2.5 0 0 1-2.5 2.5H6a2.5 2.5 0 0 1-2.5-2.5v-13A2.5 2.5 0 0 1 6 3z', h: 'M10 12h11.5M18 8.5l3.5 3.5-3.5 3.5' },

  // Avisos e estado.
  info: { cor: 'azul', c: RODA, d: 'M12 11.3v5', p: B(12, 7.8, 1.2) }, 'help-circle': { cor: 'azul', c: RODA, d: 'M9.4 9.3a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.2-2.6 3.8', p: B(12, 16.9, 1.2) }, 'alert-circle': { cor: 'vermelho', c: RODA, d: 'M12 7.3v5.5', p: B(12, 16.3, 1.2) }, 'alert-triangle': { cor: 'dourado', c: 'M10 4.2a2.3 2.3 0 0 1 4 0l7.7 13.5a2.3 2.3 0 0 1-2 3.5H4.3a2.3 2.3 0 0 1-2-3.5z', d: 'M12 9v5', p: B(12, 17.5, 1.2) },
  'check-circle': { cor: 'verde', c: RODA, d: 'M8 12.3l2.8 2.8L16 9.5' }, 'x-circle': { cor: 'vermelho', c: RODA, d: 'M9 9l6 6M15 9l-6 6' }, 'plus-circle': { cor: 'verde', c: RODA, d: 'M12 8v8M8 12h8' }, 'minus-circle': { cor: 'vermelho', c: RODA, d: 'M8 12h8' }, 'check-square': { cor: 'verde', c: CAIXA, d: 'M8 12.3l2.8 2.8L16 9.5' }, 'minus-square': { cor: 'grafite', c: CAIXA, d: 'M8 12h8' },
  lock: { cor: 'azul', c: CADEADO, h: 'M7.8 10V7.2a4.2 4.2 0 0 1 8.4 0V10', d: 'M12 14.5v2.5' }, unlock: { cor: 'verde', c: CADEADO, h: 'M7.8 10V7.2a4.2 4.2 0 0 1 8.2-1.4', d: 'M12 14.5v2.5' }, key: { cor: 'dourado', c: B(7.5, 15.5, 5), h: 'M11.2 11.8L20.5 2.5M16 7l3 3M18.5 4.5l2 2', p: B(7.5, 15.5, 1.5) }, shield: { cor: 'verde', c: 'M11.2 2.6a2.3 2.3 0 0 1 1.6 0l6.2 2.3c.9.3 1.5 1.2 1.5 2.1v4.7c0 4.7-3 8.2-7.6 9.9-.6.2-1.2.2-1.8 0-4.6-1.7-7.6-5.2-7.6-9.9V7c0-.9.6-1.8 1.5-2.1z', d: 'M8.5 11.8l2.5 2.5 4.5-4.8' }, eye: { cor: 'ciano', c: OLHO, p: B(12, 12, 3) }, 'eye-off': { cor: 'grafite', c: OLHO, p: B(12, 12, 3), r: true },
  gamepad: { cor: 'rosa', c: 'M8 5.8h8a6.2 6.2 0 0 1 6.05 4.9l.95 4.7a3.15 3.15 0 0 1-5.55 2.6L15.7 15.9H8.3L6.55 18A3.15 3.15 0 0 1 1 15.4l.95-4.7A6.2 6.2 0 0 1 8 5.8z', d: 'M8 8.7v4.2M5.9 10.8h4.2', p: B(15.2, 12.2, 1.25) + B(17.8, 9.5, 1.25) },
  gift: { cor: 'rosa', c: R(2.8, 7.4, 18.4, 5, 1.9), t: R(4.4, 11.4, 15.2, 9.8, 2.6), h: 'M12 7.2C9.4 7.2 6.9 6.2 6.9 4.4c0-1.1.9-1.8 1.9-1.8 1.9 0 3.2 2.4 3.2 4.6M12 7.2c2.6 0 5.1-1 5.1-2.8 0-1.1-.9-1.8-1.9-1.8-1.9 0-3.2 2.4-3.2 4.6', d: 'M12 7.8v13' },
  star: { cor: 'dourado', c: ESTRELA }, heart: { cor: 'rosa', c: CORACAO }, 'thumbs-up': { cor: 'azul', c: JOINHA, t: R(2.5, 10.5, 4.3, 9.6, 1.5) }, 'thumbs-down': { cor: 'vermelho', c: 'M15.7 13.5l-3.4 7c-.2.4-.6.7-1.1.6-1.4-.2-2.3-1.5-2-2.9l.7-3.2H5.2A2.3 2.3 0 0 1 3 12.1l1.7-6.5a2.3 2.3 0 0 1 2.2-1.7h8.8z', t: R(17.2, 3.9, 4.3, 9.6, 1.5) }, sparkles: { cor: 'roxo', c: 'M10 4.3c.3-.9 1.5-.9 1.8 0l1.3 3.7c.3.9 1 1.6 1.9 1.9l3.7 1.3c.9.3.9 1.5 0 1.8L15 14.3c-.9.3-1.6 1-1.9 1.9l-1.3 3.7c-.3.9-1.5.9-1.8 0l-1.3-3.7c-.3-.9-1-1.6-1.9-1.9L3.1 13c-.9-.3-.9-1.5 0-1.8l3.7-1.3c.9-.3 1.6-1 1.9-1.9z', h: 'M19 2.5v4M17 4.5h4' }, bulb: { cor: 'dourado', c: 'M12 2.5a6.8 6.8 0 0 1 4.2 12.1c-.7.6-1.2 1.4-1.2 2.3v.1H9v-.1c0-.9-.5-1.7-1.2-2.3A6.8 6.8 0 0 1 12 2.5z', h: 'M9.5 20.8h5', d: 'M9 8.7A3.3 3.3 0 0 1 11.7 6' }, 'phone-call': { cor: 'verde', c: 'M7.3 3l1.8 3.7c.3.6.2 1.3-.3 1.8L7.3 10c1.2 2.6 4 5.4 6.7 6.7l1.5-1.5c.5-.5 1.2-.6 1.8-.3l3.7 1.8c.7.3 1 1 .8 1.7-.5 1.7-1.9 3-3.9 2.8C10.3 20.5 3.5 13.7 2.8 6.1c-.2-2 1.1-3.4 2.8-3.9.7-.2 1.4.1 1.7.8z', h: 'M14.5 6a4.5 4.5 0 0 1 3.5 3.5M15 2.5A8.3 8.3 0 0 1 21.5 9' },

  // Tempo, lugar e o resto da vida.
  sun: { cor: 'dourado', c: B(12, 12, 4.7), h: RAIOS }, moon: { cor: 'roxo', c: LUA }, cloud: { cor: 'azul', c: NUVEM }, 'cloud-off': { cor: 'grafite', c: NUVEM, r: true }, 'cloud-rain': { cor: 'azul', c: NUVEM_ALTA, h: 'M8.5 18.5l-1 2.5M12.5 18.5l-1 2.5M16.5 18.5l-1 2.5' }, 'cloud-lightning': { cor: 'dourado', c: NUVEM_ALTA, h: 'M12.7 12l-2.5 4.5h4l-2.5 4.5' }, 'cloud-snow': { cor: 'ciano', c: NUVEM_ALTA, h: 'M8 19h.01M12 21h.01M16 19h.01' }, 'cloud-fog': { cor: 'grafite', c: NUVEM_ALTA, h: 'M4.5 18.5h15M7.5 21.5h9' }, 'download-cloud': { cor: 'verde', c: NUVEM_ALTA, h: 'M12 12v9M8.5 17.7L12 21.2l3.5-3.5' }, 'upload-cloud': { cor: 'azul', c: NUVEM_ALTA, h: 'M12 21.5v-9M8.5 15.8l3.5-3.5 3.5 3.5' }, droplet: { cor: 'azul', c: GOTA, d: 'M8.7 13.5a3.3 3.3 0 0 0 2.3 3.2' }, wind: { cor: 'ciano', h: 'M2.5 8.5h9.7a2.9 2.9 0 1 0-2.7-4M2.5 12.5H18a3 3 0 1 1-2.8 4.2M2.5 16.5h7.2a2.4 2.4 0 1 1-2.2 3.4' },
  sunrise: { cor: 'laranja', c: 'M6 17.5a6 6 0 0 1 12 0z', h: 'M2.5 21h19M12 8.5v-6M9 5l3-3 3 3M4.5 10.5l1.2 1.2M19.5 10.5l-1.2 1.2' }, sunset: { cor: 'laranja', c: 'M6 17.5a6 6 0 0 1 12 0z', h: 'M2.5 21h19M12 2.5v6M9 6l3 3 3-3M4.5 10.5l1.2 1.2M19.5 10.5l-1.2 1.2' }, globe: { cor: 'azul', c: RODA, d: 'M3.3 12h17.4M12 3.3c5 5.2 5 12.2 0 17.4-5-5.2-5-12.2 0-17.4z' }, chrome: { cor: 'laranja', c: RODA, d: B(12, 12, 3.8) + 'M12 8.2h8.2M8.7 14L4.6 7M15.3 14l-4.1 7' }, 'map-pin': { cor: 'vermelho', c: PINO, p: B(12, 9.8, 2.5) }, pin: { cor: 'vermelho', c: 'M8.5 2.5h7c.6 0 1 .6.8 1.2l-.8 2.8.3 3.5 2.4 2.2c.5.5.8 1.1.8 1.8v.3c0 .4-.3.7-.7.7H5.7a.7.7 0 0 1-.7-.7V14c0-.7.3-1.3.8-1.8L8.2 10l.3-3.5-.8-2.8C7.5 3.1 7.9 2.5 8.5 2.5z', h: 'M12 15v6.5' },
  navigation: { cor: 'azul', c: 'M20 2.9L3.5 9.8c-.9.4-.8 1.7.1 2l6.6 2 2 6.6c.3.9 1.6 1 2 .1L21.1 4c.3-.7-.4-1.4-1.1-1.1z' }, 'navigation-2': { cor: 'azul', c: 'M11 3.2a1.1 1.1 0 0 1 2 0l6.8 15.9c.4.9-.5 1.8-1.4 1.4L12 17.3l-6.4 3.2c-.9.4-1.8-.5-1.4-1.4z' }, 'shopping-cart': { cor: 'laranja', c: 'M6 6.5h14.2c.9 0 1.5.8 1.3 1.7l-1.3 5.5a2.3 2.3 0 0 1-2.2 1.8H9.7a2.3 2.3 0 0 1-2.3-1.9z', h: 'M2 3h2c.7 0 1.2.5 1.4 1.2L6 6.5', t: B(9.5, 19.5, 1.8) + B(17.5, 19.5, 1.8) }, coffee: { cor: 'laranja', c: 'M3.5 8.5h13.5V15a5 5 0 0 1-5 5H8.5a5 5 0 0 1-5-5z', h: 'M17 9.5h1.2a3 3 0 0 1 0 6H17M7 2.5v2.7M10.3 2.5v2.7M13.6 2.5v2.7' }, 'dollar-sign': { cor: 'verde', c: RODA, d: 'M12 6.5v11M14.7 9.2c-.5-.9-1.5-1.3-2.7-1.3-1.6 0-2.7.8-2.7 2s1 1.8 2.7 2.1 2.7.9 2.7 2.1-1.1 2-2.7 2c-1.2 0-2.2-.4-2.7-1.3' },
  maximize: { cor: 'rosa', h: 'M8.5 3.5H6A2.5 2.5 0 0 0 3.5 6v2.5M15.5 3.5H18A2.5 2.5 0 0 1 20.5 6v2.5M8.5 20.5H6A2.5 2.5 0 0 1 3.5 18v-2.5M15.5 20.5H18a2.5 2.5 0 0 0 2.5-2.5v-2.5' },
} as const satisfies Record<string, Forma>;
export type NomeDeIcone = keyof typeof FORMAS;
export const temIcone = (n: string): n is NomeDeIcone => Object.prototype.hasOwnProperty.call(FORMAS, n);

/** Uma camada pronta para desenhar. `luz`: o reflexo de cima. `deg`: o degradê da cor. */
export interface Camada { d: string; cheio?: string; traco?: string; largura?: number; opaco?: number; /** O corpo do Básico: fica cheio quando o ícone está aceso. */ corpo?: true }
/** O meio do degradê: os traços soltos, que precisam aparecer no claro e no escuro. */
export const meio = (a: string, b: string): string => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * 0.35 + parseInt(b.slice(i, i + 2), 16) * 0.65).toString(16).padStart(2, '0')).join('');
export const TINTA = 'currentColor';
export type PeleDoIcone = 'basico' | 'colorido';
/** As camadas de um ícone, de baixo para cima. `corDada`: a da área, no lugar da do assunto. `luz` e `deg` viram os degradês de quem desenha. Pura. */
export function camadas(nome: NomeDeIcone, pele: PeleDoIcone, corDada?: CorDoIcone): Camada[] {
  const daForma: Forma = FORMAS[nome], f: Forma = corDada && daForma.cor ? { ...daForma, cor: corDada } : daForma, vivo = pele === 'colorido' && f.cor, sai: Camada[] = [];
  if (vivo) {
    const [claro, fundo] = CORES_DO_ICONE[f.cor!], solto = meio(claro, fundo), corpo = Boolean(f.c);
    if (f.t) sai.push({ d: f.t, cheio: fundo }, { d: f.t, cheio: 'luz', opaco: 0.7 });
    if (f.h) sai.push({ d: f.h, traco: solto, largura: 2.3 });
    if (f.c) sai.push({ d: f.c, cheio: 'deg', traco: fundo, largura: 0.9 }, { d: f.c, cheio: 'luz' });
    if (f.d) sai.push({ d: f.d, traco: corpo ? '#fff' : solto, largura: 2 });
    if (f.p) sai.push({ d: f.p, cheio: corpo ? '#fff' : solto });
    if (f.r) sai.push({ d: RISCO, traco: '#fff', largura: 4.2 }, { d: RISCO, traco: '#D63A33', largura: 2.3 });
    return sai;
  }
  const controle = !f.c && !f.cor;
  if (f.t) sai.push({ d: f.t, cheio: TINTA, opaco: 0.55 }, { d: f.t, traco: TINTA, largura: 1.6 });
  if (f.c) sai.push({ d: f.c, cheio: TINTA, opaco: 0.3, corpo: true }, { d: f.c, cheio: 'luz' }, { d: f.c, traco: TINTA, largura: 1.6 });
  if (f.h) sai.push({ d: f.h, traco: TINTA, largura: controle ? 2 : 1.8 });
  if (f.d) sai.push({ d: f.d, traco: TINTA, largura: 1.6 });
  if (f.p) sai.push({ d: f.p, cheio: TINTA });
  if (f.r) sai.push({ d: RISCO, traco: TINTA, largura: 2 });
  return sai;
}

/** Um ícone como texto SVG, para o widget do Android e para as figuras prontas. Pura. */
export function svgDoIcone(nome: NomeDeIcone, cor: string, tam = 24, pele: PeleDoIcone = 'basico'): string {
  const doTema = (FORMAS[nome] as Forma).cor ?? 'azul', [a, b] = CORES_DO_ICONE[doTema], tinta = (c: string) => (c === TINTA ? cor : c === 'luz' ? 'url(#il)' : c === 'deg' ? `url(#ig${doTema})` : c);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${tam}" height="${tam}" viewBox="0 0 24 24"><defs><linearGradient id="il" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.45"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.16"/></linearGradient><linearGradient id="ig${doTema}" x1="0.15" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>${
    camadas(nome, pele).map((c) => `<path d="${c.d}" fill="${c.cheio ? tinta(c.cheio) : 'none'}"${c.traco ? ` stroke="${tinta(c.traco)}" stroke-width="${c.largura}" stroke-linecap="round" stroke-linejoin="round"` : ''}${c.opaco ? ` opacity="${c.opaco}"` : ''}/>`).join('')}</svg>`;
}
