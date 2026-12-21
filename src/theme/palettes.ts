/**
 * Temas do ELYSIUM-M — 30/10: três famílias (Dark, Glass, Stark) em três cores cada
 * (Crepúsculo, Maré, Elísio). Vidro Líquido, ELYSIUM, Renascença e Minimal saíram; quem
 * tinha um deles gravado cai no Dark (ver `resolverFamiliaEscolhida`).
 */

export type ThemeName = 'elisio' | 'mare' | 'crepusculo' | 'neon';

export type Familia = 'dark' | 'glass' | 'stark';

/** O que o usuário escolheu. Era maior quando havia `auto` e Minimal; hoje é a família. */
export type FamiliaEscolha = Familia;

/** Nome de cada família na tela. */
export const ROTULO_FAMILIA: Record<Familia, string> = {
  // 13/12: o Dark virou o Básico — a cara do Claude/ChatGPT, chapado, claro ou escuro, sem vidro.
  // O id continua `dark` (é o que está gravado nos aparelhos e nos widgets).
  dark: 'Básico',
  // 07/12: o Glass virou Soft Glass (o vidro fosco quente da HyperOS 4).
  glass: 'Soft Glass',
  stark: 'Stark',
};

/** Claro, escuro ou seguindo o celular. Só vale para o Básico; Soft Glass e Stark são sempre noite. */
export type Aparencia = 'auto' | 'claro' | 'escuro';
export const ROTULO_APARENCIA: Record<Aparencia, string> = { auto: 'Automático', claro: 'Claro', escuro: 'Escuro' };

/** A família fica clara? Só o Básico, no claro ou no automático com o celular claro. Pura. */
export function familiaEscura(f: Familia, aparencia: Aparencia = 'escuro', sistemaClaro = false): boolean {
  if (f !== 'dark') return true;
  return aparencia === 'escuro' || (aparencia === 'auto' && !sistemaClaro);
}

/** O Básico não tem vidro, manchas, aurora nem lente: superfícies chapadas. Pura. */
export function semVidro(f: Familia): boolean {
  return f === 'dark';
}

/**
 * Nomes das fontes carregadas por `useFontes` (ver `fontes.ts`). No Android o peso não
 * escolhe arquivo dentro de uma família, então cada peso é um nome próprio.
 */
export type Fontes = {
  /** Texto corrido, por peso. */
  texto: { 400: string; 500: string; 600: string; 700: string; 800: string };
  /** Títulos (display/heading). */
  titulo: { 600: string; 700: string; 800: string };
  /** Números e rótulos técnicos. */
  mono: { 500: string; 600: string };
};

export type Palette = {
  name: ThemeName;
  label: string;
  familia: Familia;
  /** 13/12: o Básico claro. Tudo o que pinta texto/ícone fixo em branco precisa olhar isto. */
  claro: boolean;
  /** 13/12: o botão de enviar sólido (branco no escuro, preto no claro, como o ChatGPT). */
  botaoForte: string;
  onBotaoForte: string;
  /** O nome desta combinação na tela de Ajustes. */
  rotulo: string;
  primary: string;
  primarySoft: string;
  accent: string;
  background: string;
  surface: string;
  surfaceRaised: string;
  /** 29/10: o terceiro degrau de superfície (`--s3` do Dark). */
  surface3: string;
  border: string;
  text: string;
  textMuted: string;
  /** 29/10: o texto mais apagado (`--tx3` / `--ink3`), para rótulos. */
  textFaint: string;
  onPrimary: string;
  error: string;
  errorSoft: string;
  success: string;
  /**
   * 20/12 (sistema de design): cores com significado. O dourado (`primary`) fica só para a ação
   * principal e o destaque; estado e seleção têm cor própria.
   */
  successSoft: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;
  /** Seleção neutra (chip de filtro ligado, segmento escolhido): não é dourado. */
  selecao: string;
  selecaoBorda: string;
  /** Linha fina entre itens de lista. */
  divisor: string;
  /** 29/10: as bolhas do chat de cada lado. */
  bolhaMinha: string;
  bolhaMinhaBorda: string;
  bolhaEla: string;
  bolhaElaBorda: string;
  // Vidro — translúcidos usados sobre BlurView.
  glassSurface: string;
  glassSurfaceStrong: string;
  glassBorder: string;
  glassBackdrop: string;
  /** Brilho da aresta de cima do vidro, em duas paradas (opaca → transparente). */
  glassSheen: readonly [string, string];
  /** Tinta dos painéis que precisam ser lidos (popover, avisos). Alfa alto. */
  glassPanel: string;
  /** Tinta da gaveta de Ajustes. */
  glassSheet: string;
  blurTint: 'light' | 'dark';
  /** Cores das manchas/orbes do fundo. A Glass usa as quatro do `glass.css`. */
  blobs: readonly [string, string, string];
  /** Fontes da família; `null` fica com a do sistema (Stark). */
  fontes: Fontes | null;
};

const MANROPE: Fontes = {
  texto: { 400: 'Manrope_500Medium', 500: 'Manrope_500Medium', 600: 'Manrope_600SemiBold', 700: 'Manrope_700Bold', 800: 'Manrope_800ExtraBold' },
  titulo: { 600: 'Manrope_700Bold', 700: 'Manrope_800ExtraBold', 800: 'Manrope_800ExtraBold' },
  mono: { 500: 'JetBrainsMono_500Medium', 600: 'JetBrainsMono_600SemiBold' },
};

const OUTFIT_FIGTREE: Fontes = {
  texto: { 400: 'Figtree_400Regular', 500: 'Figtree_500Medium', 600: 'Figtree_600SemiBold', 700: 'Figtree_700Bold', 800: 'Figtree_700Bold' },
  titulo: { 600: 'Outfit_600SemiBold', 700: 'Outfit_700Bold', 800: 'Outfit_700Bold' },
  mono: { 500: 'JetBrainsMono_500Medium', 600: 'JetBrainsMono_600SemiBold' },
};

/** Uma cor de uma família: acento, detalhe, fundo, superfícies e as manchas do fundo. */
type Face = {
  primary: string;
  accent: string;
  background: string;
  surface: string;
  surfaceRaised: string;
  primarySoft: string;
  blobs: readonly [string, string, string];
};

type Cor = { label: string; rotulo: string; face: Face };

/**
 * 30/10: as três cores voltam em todas as famílias — o dono não quis as cores do exemplo.
 *
 * · Dark: a noite do ELYSIUM de antes (Campos Elísios, Éter, Crepúsculo), com aurora,
 *   manchas, feixes, traços e poeira no fundo.
 * · Glass: cena escura bem colorida (manchas fortes) para o vidro ter o que mostrar; o
 *   vidro é tinta ESCURA da cor do tema, nunca branca — o branco era o "leitoso".
 * · Stark: o HUD de sempre.
 */
const CORES: Record<Familia, Record<ThemeName, Cor>> = {
  dark: {
    elisio: { label: 'Elísio', rotulo: 'Dark — Campos Elísios', face: {
      blobs: ['#8a6a2e', '#2f5d57', '#4a3f6b'],
      primary: '#d9b168', accent: '#9fd8cf', primarySoft: 'rgba(217,177,104,0.20)',
      background: '#0a0c14', surface: '#131726', surfaceRaised: '#0e1220' } },
    mare: { label: 'Maré', rotulo: 'Dark — Éter', face: {
      blobs: ['#33506b', '#2b5f59', '#3a4560'],
      primary: '#a8c4d8', accent: '#7fd4c8', primarySoft: 'rgba(168,196,216,0.20)',
      background: '#080b12', surface: '#111624', surfaceRaised: '#0c101c' } },
    crepusculo: { label: 'Crepúsculo', rotulo: 'Dark — Crepúsculo', face: {
      blobs: ['#7a4520', '#6b2f47', '#3b2a6b'],
      primary: '#f0a850', accent: '#e07a9b', primarySoft: 'rgba(240,168,80,0.20)',
      background: '#0b0818', surface: '#171232', surfaceRaised: '#110d26' } },
    // 25/11: Neon — pôr do sol de praia à noite: rosa-choque, roxo e azul-piscina.
    neon: { label: 'Neon', rotulo: 'Dark — Neon', face: {
      blobs: ['#6b1f5c', '#3a2580', '#14507a'],
      primary: '#ff6fb5', accent: '#5fd4ff', primarySoft: 'rgba(255,111,181,0.20)',
      background: '#0a0618', surface: '#17102e', surfaceRaised: '#110b24' } },
  },
  glass: {
    elisio: { label: 'Elísio', rotulo: 'Soft Glass — Âmbar', face: {
      blobs: ['#d2692e', '#c9971f', '#a8326e'],
      primary: '#f0a060', accent: '#f2c14e', primarySoft: 'rgba(240,160,96,0.22)',
      background: '#120905', surface: '#22140c', surfaceRaised: '#1a0f09' } },
    mare: { label: 'Maré', rotulo: 'Soft Glass — Maré', face: {
      blobs: ['#1e7fd4', '#17b8a6', '#4b4bd8'],
      primary: '#6cb6ff', accent: '#3fe0c8', primarySoft: 'rgba(108,182,255,0.22)',
      background: '#040d1a', surface: '#0c1a2e', surfaceRaised: '#081424' } },
    crepusculo: { label: 'Crepúsculo', rotulo: 'Soft Glass — Crepúsculo', face: {
      blobs: ['#6d4aff', '#22b8cf', '#c04bd8'],
      primary: '#a58cff', accent: '#4fd6e8', primarySoft: 'rgba(165,140,255,0.22)',
      background: '#0a0720', surface: '#171236', surfaceRaised: '#110d2a' } },
    neon: { label: 'Neon', rotulo: 'Soft Glass — Neon', face: {
      blobs: ['#ff3d8b', '#7a3dff', '#1aa8ff'],
      primary: '#ff4fa8', accent: '#3fd2ff', primarySoft: 'rgba(255,79,168,0.22)',
      background: '#0c051c', surface: '#1a0d34', surfaceRaised: '#13092a' } },
  },
  stark: {
    elisio: { label: 'Elísio', rotulo: 'Stark — Mark', face: {
      blobs: ['#5a1414', '#5a4214', '#2a1010'],
      primary: '#ff5a4e', accent: '#ffc857', primarySoft: 'rgba(255,90,78,0.18)',
      background: '#0b0607', surface: '#170c0e', surfaceRaised: '#120909' } },
    mare: { label: 'Maré', rotulo: 'Stark — Reator', face: {
      blobs: ['#0f3a52', '#123047', '#3a2a12'],
      primary: '#3cc8f0', accent: '#ffb547', primarySoft: 'rgba(60,200,240,0.18)',
      background: '#05080f', surface: '#0b1220', surfaceRaised: '#08101b' } },
    crepusculo: { label: 'Crepúsculo', rotulo: 'Stark — Noite', face: {
      blobs: ['#1a2a3a', '#123a35', '#20283a'],
      primary: '#7fb8d8', accent: '#64ffda', primarySoft: 'rgba(127,184,216,0.18)',
      background: '#03050a', surface: '#0a0f18', surfaceRaised: '#070b12' } },
    neon: { label: 'Neon', rotulo: 'Stark — Neon', face: {
      blobs: ['#4a1240', '#24145a', '#0f3a52'],
      primary: '#ff4fa8', accent: '#36e0ff', primarySoft: 'rgba(255,79,168,0.18)',
      background: '#07040e', surface: '#120a1f', surfaceRaised: '#0d0718' } },
  },
};

/**
 * 🔴 Temas antigos, ainda gravados no `AsyncStorage` de quem já escolheu um.
 *
 * Sem esta tabela, um `elysium_theme` valendo `ocean` faria `palettes[name]` devolver
 * `undefined` e o app abrir sem paleta — tela quebrada, sem erro que explique.
 */
export const TEMAS_APOSENTADOS: Record<string, ThemeName> = {
  default: 'crepusculo',
  ocean: 'mare',
  ember: 'elisio',
  forest: 'mare',
};

/** Traduz o que veio do disco. Devolve `null` quando o valor não serve para nada. */
export function resolverNomeDeTema(bruto: string | null | undefined): ThemeName | null {
  if (!bruto) return null;
  if (bruto in CORES.dark) return bruto as ThemeName;
  return TEMAS_APOSENTADOS[bruto] ?? null;
}

/** `#rrggbb` → [r, g, b]. Só aceita hex de 6 dígitos, que é o que as faces usam. */
function canais(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mistura dois hex. `t` é quanto do segundo entra. */
function misturar(a: string, b: string, t: number): string {
  const [ar, ag, ab] = canais(a);
  const [br, bg, bb] = canais(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `#${[c(ar, br), c(ag, bg), c(ab, bb)].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

export function comAlfa(hex: string, alfa: number): string {
  const [r, g, b] = canais(hex);
  return `rgba(${r},${g},${b},${alfa})`;
}

/** As cores de estado no escuro (as mesmas em todas as famílias escuras). */
const SEMANTICAS_ESCURO = {
  successSoft: 'rgba(74,222,128,0.14)',
  warning: '#F5B942', warningSoft: 'rgba(245,185,66,0.15)',
  info: '#6CB6FF', infoSoft: 'rgba(108,182,255,0.15)',
  divisor: 'rgba(255,255,255,0.07)',
} as const;

function build(name: ThemeName, familia: Familia): Palette {
  const { label, rotulo, face } = CORES[familia][name];
  const vidro = familia === 'glass';
  const stark = familia === 'stark';
  // Painel: a superfície do tema com um pouco da primária. Na Glass a tinta é translúcida e
  // ESCURA (é o desfoque da cena colorida que dá o vidro); nas outras, quase sólida.
  // 07/12 (Soft Glass, HyperOS 4): na Glass a tinta puxa um âmbar suave — o vidro fica "quente".
  const base = vidro ? misturar(misturar(face.surface, face.primary, 0.1), '#3a2614', 0.14) : misturar(face.surface, face.primary, 0.04);
  return {
    name, label, rotulo, familia, ...face, claro: false,
    botaoForte: face.primary, onBotaoForte: '#0b0d14',
    surface3: misturar(face.surface, '#ffffff', 0.06),
    border: stark ? comAlfa(face.primary, 0.18) : 'rgba(255,255,255,0.10)',
    text: '#EEF1F6', textMuted: '#9AA3B2', textFaint: '#6f7889',
    // 09/11: branco sobre as primárias claras do Stark dava 2:1; o escuro passa de 6:1 nas três.
    onPrimary: '#0b0d14',
    error: '#FF6B6B', errorSoft: 'rgba(255,107,107,0.16)', success: '#4ADE80',
    ...SEMANTICAS_ESCURO, selecao: 'rgba(255,255,255,0.10)', selecaoBorda: 'rgba(255,255,255,0.28)',
    bolhaMinha: comAlfa(face.primary, vidro ? 0.24 : 0.18), bolhaMinhaBorda: comAlfa(face.primary, 0.35),
    bolhaEla: vidro ? comAlfa(base, 0.44) : 'rgba(255,255,255,0.05)',
    bolhaElaBorda: stark ? comAlfa(face.primary, 0.18) : 'rgba(255,255,255,0.10)',
    glassSurface: comAlfa(base, vidro ? 0.34 : 0.9),
    glassSurfaceStrong: comAlfa(base, vidro ? 0.5 : 0.9),
    glassBorder: stark ? comAlfa(face.primary, 0.22) : vidro ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.10)',
    glassBackdrop: 'rgba(0,0,0,0.55)',
    glassSheen: ['rgba(255,255,255,0)', 'rgba(255,255,255,0)'] as const,
    glassSheet: comAlfa(base, 0.94), glassPanel: comAlfa(base, 0.96),
    blurTint: 'dark',
    fontes: familia === 'dark' ? MANROPE : vidro ? OUTFIT_FIGTREE : null,
  };
}

/** A ordem em que as cores aparecem na tela — a mesma do `THEMES` do desktop. */
// 13/12: o Elísio (o dourado da logo) vem primeiro — é a cor do ELYSIUM.
const names: ThemeName[] = ['elisio', 'crepusculo', 'mare', 'neon'];

/**
 * 13/12 — o Básico (o Dark de antes): cinzas neutros do Claude/ChatGPT, superfícies chapadas, sem
 * vidro. A cor escolhida vira só o acento; o padrão é o dourado do planeta.
 */
const ACENTO_BASICO: Record<ThemeName, { escuro: string; claro: string }> = {
  elisio: { escuro: '#c9a25b', claro: '#8a671d' },
  mare: { escuro: '#7fb0d8', claro: '#2f6f9f' },
  crepusculo: { escuro: '#e0a060', claro: '#b0601c' },
  neon: { escuro: '#ff6fb5', claro: '#c2307a' },
};

function basico(name: ThemeName, claro: boolean): Palette {
  const { label } = CORES.dark[name];
  const primary = claro ? ACENTO_BASICO[name].claro : ACENTO_BASICO[name].escuro;
  const comum = { name, label, rotulo: `Básico — ${label}`, familia: 'dark' as const, claro, primary, accent: primary, fontes: null };
  if (claro) {
    return {
      ...comum,
      primarySoft: comAlfa(primary, 0.12),
      background: '#faf9f7', surface: '#ffffff', surfaceRaised: '#f4f3ef', surface3: '#eeece7',
      border: 'rgba(0,0,0,0.08)',
      text: '#1f1e1d', textMuted: '#6b6a66', textFaint: '#9a9893',
      onPrimary: '#ffffff', botaoForte: '#1f1e1d', onBotaoForte: '#ffffff',
      error: '#c93c3c', errorSoft: 'rgba(201,60,60,0.10)', success: '#2f8f50',
      successSoft: 'rgba(47,143,80,0.12)', warning: '#a86500', warningSoft: 'rgba(168,101,0,0.12)', info: '#2f6f9f', infoSoft: 'rgba(47,111,159,0.12)',
      selecao: 'rgba(0,0,0,0.06)', selecaoBorda: 'rgba(0,0,0,0.30)', divisor: 'rgba(0,0,0,0.07)',
      bolhaMinha: '#efede8', bolhaMinhaBorda: 'rgba(0,0,0,0)',
      bolhaEla: 'rgba(0,0,0,0)', bolhaElaBorda: 'rgba(0,0,0,0)',
      glassSurface: '#ffffff', glassSurfaceStrong: '#ffffff', glassBorder: 'rgba(0,0,0,0.08)',
      glassBackdrop: 'rgba(0,0,0,0.32)', glassSheen: ['rgba(255,255,255,0)', 'rgba(255,255,255,0)'] as const,
      glassPanel: '#ffffff', glassSheet: '#faf9f7',
      blurTint: 'light',
      blobs: ['#eeece7', '#eeece7', '#eeece7'],
    };
  }
  return {
    ...comum,
    primarySoft: comAlfa(primary, 0.16),
    background: '#171717', surface: '#212121', surfaceRaised: '#1c1c1c', surface3: '#2b2b2b',
    border: 'rgba(255,255,255,0.08)',
    text: '#ececec', textMuted: '#a3a3a3', textFaint: '#737373',
    onPrimary: '#141414', botaoForte: '#f2f2f2', onBotaoForte: '#141414',
    error: '#ff6b6b', errorSoft: 'rgba(255,107,107,0.14)', success: '#4ade80',
    ...SEMANTICAS_ESCURO, selecao: 'rgba(255,255,255,0.09)', selecaoBorda: 'rgba(255,255,255,0.30)',
    bolhaMinha: '#2f2f2f', bolhaMinhaBorda: 'rgba(0,0,0,0)',
    bolhaEla: 'rgba(0,0,0,0)', bolhaElaBorda: 'rgba(0,0,0,0)',
    glassSurface: '#212121', glassSurfaceStrong: '#262626', glassBorder: 'rgba(255,255,255,0.08)',
    glassBackdrop: 'rgba(0,0,0,0.55)', glassSheen: ['rgba(255,255,255,0)', 'rgba(255,255,255,0)'] as const,
    glassPanel: '#232323', glassSheet: '#1c1c1c',
    blurTint: 'dark',
    blobs: ['#262626', '#262626', '#262626'],
  };
}

const BASICO_CLARO = Object.fromEntries(['crepusculo', 'mare', 'elisio', 'neon'].map(n => [n, basico(n as ThemeName, true)])) as Record<ThemeName, Palette>;

const TODAS: Record<Familia, Record<ThemeName, Palette>> = {
  dark: Object.fromEntries(names.map(n => [n, basico(n, false)])) as Record<ThemeName, Palette>,
  glass: Object.fromEntries(names.map(n => [n, build(n, 'glass')])) as Record<ThemeName, Palette>,
  stark: Object.fromEntries(names.map(n => [n, build(n, 'stark')])) as Record<ThemeName, Palette>,
};

/** As três cores (do Dark), para quem só precisa da lista. */
export const palettes: Record<ThemeName, Palette> = TODAS.dark;

export function getPalette(name: ThemeName, familia: Familia, claro = false): Palette {
  return familia === 'dark' && claro ? BASICO_CLARO[name] : TODAS[familia][name];
}

/** "auto"/"claro"/"escuro" guardado no disco; lixo = automático. Pura. */
export function resolverAparencia(bruto: string | null | undefined): Aparencia {
  return bruto === 'claro' || bruto === 'escuro' ? bruto : 'auto';
}

/**
 * Traduz a família guardada no disco (chave `elysium_color_scheme`).
 *
 * Os valores das famílias que saíram (`lg`/`light`, `ely`, `renascenca`, `minimal`,
 * `auto`/`system`) caem no Dark. `dark` sempre quis dizer "a noite", e continua.
 */
export function resolverFamiliaEscolhida(bruto: string | null | undefined): FamiliaEscolha | null {
  switch (bruto) {
    case 'dark':
    case 'glass':
    case 'stark':
      return bruto;
    case 'lg':
    case 'light':
    case 'ely':
    case 'renascenca':
    case 'minimal':
    case 'auto':
    case 'system':
      return 'dark';
    default:
      return null;
  }
}
