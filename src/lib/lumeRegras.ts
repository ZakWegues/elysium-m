import { comAlfa } from '../theme/palettes';
import type { Design } from './designs';
import type { EstadoDoLume } from './rpc';

/** O Lume no celular (24/12), a parte que dá para testar sem React. */

export type AjusteDoLume = { ligado: boolean; pos: { x: number; y: number } | null };
/** O que está guardado neste aparelho; lixo ou nada = ligado, no lugar de fábrica. Pura. */
export function lerAjusteDoLume(v: string | null): AjusteDoLume {
  try {
    const j = JSON.parse(v ?? '') as { ligado?: unknown; pos?: { x?: unknown; y?: unknown } | null };
    const x = Number(j.pos?.x), y = Number(j.pos?.y);
    return { ligado: j.ligado !== false, pos: j.pos && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null };
  } catch { return { ligado: true, pos: null }; }
}

/** O botão flutuante. */
export const TAM = 54;
/** Solto em qualquer lugar, encosta na borda mais perto e não some (tela girada, teclado, barra). Pura. */
export function naBorda(p: { x: number; y: number }, largura: number, altura: number): { x: number; y: number } {
  return {
    x: p.x + TAM / 2 < largura / 2 ? 10 : Math.max(10, largura - TAM - 10),
    y: Math.max(64, Math.min(Math.max(64, altura - TAM - 120), p.y)),
  };
}
export const lugarPadrao = (largura: number, altura: number) => ({ x: largura - TAM - 10, y: altura - TAM - 170 });
/** O centro e o tamanho do botão, para a abertura pousar nele. Desligado: null. Pura. */
export function alvoDoLume(a: AjusteDoLume, largura: number, altura: number): { x: number; y: number; tam: number } | null {
  if (!a.ligado) return null;
  const p = naBorda(a.pos ?? lugarPadrao(largura, altura), largura, altura);
  return { x: p.x + TAM / 2, y: p.y + TAM / 2, tam: TAM };
}

/** A resposta para a cápsula: sem cercas de código nem marcas de Markdown. Pura. */
export function limparResposta(t: string): string {
  return String(t ?? '')
    .replace(/^\s*```\w*\s*$/gm, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** A linha da cápsula: o que ele faz agora, ou o que espera de você. Pura. */
export function linhaDoLume(e: EstadoDoLume | null): string {
  if (!e?.trabalhando) return '';
  if (e.confirma) return `Posso? ${e.confirma}`;
  if (e.pergunta) return e.pergunta;
  return e.agora || 'Começando';
}

/** A mesma conta do PC (`msDoCursor`, services/lume/regras.ts): quanto o cursor leva num caminho. */
export const nomeDaVelocidade = (v: number): string => (v < 20 ? 'Bem devagar' : v < 40 ? 'Calmo' : v < 60 ? 'Normal' : v < 85 ? 'Rápido' : 'Muito rápido');
export const CORES_DO_CURSOR: readonly [string, string][] = [['#f0b955', 'Dourado'], ['#ff6b8b', 'Rosa'], ['#ff8a3d', 'Laranja'], ['#39d98a', 'Verde'], ['#38bdf8', 'Azul'], ['#a78bfa', 'Violeta'], ['#ffffff', 'Branco']];

export type PeleDoLume = {
  ceu: readonly [string, string, string];
  /** O disco do ícone. */
  selo: readonly [string, string];
  seta: string;
  texto: string; fraco: string; borda: string; campo: string;
  destaque: string; sobreDestaque: string;
  /** Cor das estrelas; vazio = sem céu. */
  estrelas: string;
};
/** As cores do Lume em cada design. O Galático segue o claro e o escuro: amanhecer e noite. Pura. */
export function peleDoLume(design: Design, p: { claro: boolean; surface: string; surfaceRaised: string; text: string; textMuted: string; border: string; primary: string; onPrimary: string }): PeleDoLume {
  if (design === 'basico') {
    return { ceu: [p.surface, p.surface, p.surface], selo: [p.surfaceRaised, p.surfaceRaised], seta: p.primary, texto: p.text, fraco: p.textMuted, borda: p.border, campo: comAlfa(p.text, 0.07), destaque: p.primary, sobreDestaque: p.onPrimary, estrelas: '' };
  }
  if (design === 'colorido') {
    return { ceu: ['#3F6FE0', '#5A4FD8', '#8A3FC4'], selo: ['#FFB84D', '#F0683A'], seta: '#FFFFFF', texto: '#FFFFFF', fraco: '#FFFFFFD1', borda: '#FFFFFF3D', campo: '#FFFFFF2E', destaque: '#FFFFFF', sobreDestaque: '#33208A', estrelas: '' };
  }
  return p.claro
    ? { ceu: ['#EFEAFF', '#E6DBFA', '#FFE6C7'], selo: ['#2A2270', '#5B3AA8'], seta: '#FFD27A', texto: '#1C1640', fraco: '#5A5280', borda: '#CFC2EE', campo: '#FFFFFFB8', destaque: '#2A2270', sobreDestaque: '#FFE3AE', estrelas: '#8C6BD6' }
    : { ceu: ['#0A0F2C', '#19124A', '#34185C'], selo: ['#1B1A5C', '#5B34A6'], seta: '#FFD27A', texto: '#F4F0FF', fraco: '#B7AEDC', borda: '#4A3D8A', campo: '#FFFFFF17', destaque: '#FFCB6B', sobreDestaque: '#241748', estrelas: '#FFFFFF' };
}

/** Onde fazer: "no PC" ou "no celular" dito na frase manda; sem dizer, vale a chave. A mesma conta do nativo (Config.ehNoCelular). Pura. */
export function ehNoCelular(pedido: string, chave: boolean, temAcesso: boolean): boolean {
  if (!temAcesso) return false;
  const t = norm(pedido);
  if (/\b(no|do|pelo) (meu )?(pc|computador|notebook)\b/.test(t)) return false;
  return chave || /\b(no|do|pelo|neste|nesse) (meu )?(celular|telefone|aparelho)\b/.test(t);
}

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** "Circula o YouTube no PC": só marca na tela de lá, sem clicar. Precisa dizer PC ou computador. Pura. */
export function ehMarcaNoPc(texto: string): boolean {
  const t = norm(texto);
  if (!/\b(no|do|na tela do) (pc|computador|notebook)\b/.test(t)) return false;
  return /\b(circula|circule|aponta|aponte|sublinha|sublinhe|destaca|destaque|realca|marca|marque|mostra onde|onde (esta|fica)|cade)\b/.test(t);
}
