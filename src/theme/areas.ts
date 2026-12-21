import { comAlfa, type Palette } from './palettes';

/**
 * 20/12 (sistema de design) — de onde a coisa é. Cada área do app tem um matiz discreto, usado
 * só em ícone, etiqueta e barra de progresso — nunca em botão (botão é o dourado da ação). É o
 * que faz um cartão de Estudo não parecer um cartão de Academia.
 */
export type Area = 'hoje' | 'academia' | 'estudo' | 'musica' | 'pc' | 'ely' | 'planos' | 'clima';

const MATIZ: Record<Area, { escuro: string; claro: string }> = {
  hoje: { escuro: '#E8C26A', claro: '#946A12' },
  academia: { escuro: '#FF8A5B', claro: '#B4471B' },
  estudo: { escuro: '#7AA7FF', claro: '#2F5FBF' },
  musica: { escuro: '#4FD1A1', claro: '#16805A' },
  pc: { escuro: '#9AA8BF', claro: '#4A5872' },
  ely: { escuro: '#C79BFF', claro: '#7A3FC2' },
  planos: { escuro: '#5CC8E8', claro: '#1A7896' },
  clima: { escuro: '#8EC5FF', claro: '#2C6CB0' },
};

export const AREAS = Object.keys(MATIZ) as Area[];

/** A cor da área nesta paleta e a versão suave (fundo de ícone/etiqueta). Pura. */
export function corDaArea(area: Area, palette: Pick<Palette, 'claro'>): { cor: string; suave: string } {
  const cor = palette.claro ? MATIZ[area].claro : MATIZ[area].escuro;
  return { cor, suave: comAlfa(cor, palette.claro ? 0.12 : 0.16) };
}
