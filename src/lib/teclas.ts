import { DESENHOS, type Desenho } from './desenhos';
import { ARTES } from './palcoArte';

/**
 * 23/12 — as teclas coloridas: cada ícone de atalho (o nome Feather que fica guardado no PC) vira um
 * desenho com volume em cima de uma cor cheia. O mesmo mapa serve o Modo Mesa, a aba PC e a Central
 * de controle do PC. O nome fica branco, sempre no pé escuro da tecla.
 */
export const CORES_TECLA = {
  roxo: ['#8A6BEE', '#4B32A3'], azul: ['#4C90F0', '#20489A'], verde: ['#35B47A', '#14603D'], vermelho: ['#EC6358', '#96241F'],
  laranja: ['#F0904A', '#97410F'], rosa: ['#E265A4', '#8C2A62'], petroleo: ['#33AFC2', '#115663'], grafite: ['#6C789A', '#2C3450'],
} as const;
export type CorTecla = keyof typeof CORES_TECLA;
type Arte = Desenho | keyof typeof ARTES;

const TECLAS: Record<string, [Arte, CorTecla]> = {
  camera: ['camera', 'roxo'], mic: ['microfone', 'petroleo'], 'mic-off': ['microfone', 'petroleo'], lock: ['cadeado', 'azul'], monitor: ['pc', 'grafite'],
  copy: ['copiar', 'laranja'], download: ['copiar', 'laranja'], clipboard: ['prancheta', 'rosa'], upload: ['prancheta', 'rosa'], 'rotate-ccw': ['desfazer', 'roxo'], layers: ['janelas', 'verde'],
  youtube: ['video', 'vermelho'], music: ['musica', 'laranja'], 'message-circle': ['mensagem', 'petroleo'], folder: ['pastas', 'azul'],
  target: ['alvo', 'azul'], clock: ['cronometro', 'laranja'], maximize: ['telaCheia', 'rosa'], activity: ['grafico', 'grafite'],
  zap: ['raio', 'roxo'], globe: ['globo', 'grafite'], chrome: ['globo', 'laranja'], terminal: ['terminal', 'verde'], code: ['codigo', 'azul'], film: ['claquete', 'laranja'], mail: ['carta', 'azul'],
  command: ['engrenagem', 'petroleo'], moon: ['lua', 'roxo'], sun: ['sol', 'azul'], coffee: ['cafe', 'laranja'], book: ['livro', 'petroleo'], 'shopping-cart': ['sacola', 'roxo'],
  list: ['prancheta', 'verde'], eye: ['alvo', 'roxo'], repeat: ['engrenagem', 'laranja'], calendar: ['calendario', 'azul'], bookmark: ['caderno', 'roxo'], inbox: ['carta', 'verde'], 'alert-circle': ['sino', 'laranja'],
  star: ['estrela', 'azul'], heart: ['coracao', 'grafite'], headphones: ['fone', 'laranja'], gamepad: ['controle', 'rosa'],
  // Só da Central do PC e da aba PC.
  'volume-x': ['altofalante', 'verde'], power: ['energia', 'grafite'], cpu: ['chip', 'verde'], 'hard-drive': ['disco', 'azul'], 'battery-charging': ['bateria', 'laranja'], grid: ['apps', 'grafite'], bell: ['sino', 'roxo'], send: ['aparelhos', 'petroleo'],
};

/** O desenho (SVG) e as duas cores da tecla. Ícone sem desenho: o raio. Pura. */
export function teclaDe(icone: string): { xml: string; cores: readonly [string, string] } {
  const [arte, cor] = TECLAS[icone] ?? TECLAS.zap;
  return { xml: arte in DESENHOS ? DESENHOS[arte as Desenho] : ARTES[arte as keyof typeof ARTES], cores: CORES_TECLA[cor] };
}

const CURTOS: Record<string, string> = { 'Área de trabalho': 'Desktop', 'Copiar do PC': 'Copiar', 'Colar no PC': 'Colar', 'Foco 25 min': 'Foco', 'Timer 5 min': 'Timer' };
/** Os nomes de fábrica compridos não cabem na tecla: ganham um curto. O nome que ele deu fica. Pura. */
export const nomeNaTecla = (rotulo: string): string => CURTOS[rotulo] ?? rotulo;
