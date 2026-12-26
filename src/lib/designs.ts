import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { marcarVisual } from './visualMudou';

/**
 * 24/12: o design de cada lugar. Muda só a aparência: as funções são as mesmas em qualquer um.
 * O Galático existe só no Lume. A escolha fica neste aparelho.
 */
export type Design = 'basico' | 'colorido' | 'galatico';
export type Lugar = 'inicio' | 'mesa' | 'widgets' | 'icones' | 'lume';
export const NOME_DO_DESIGN: Record<Design, string> = { basico: 'Básico', colorido: 'Colorido', galatico: 'Galático' };
export const LUGARES: Record<Lugar, { nome: string; designs: readonly Design[]; fabrica: Design }> = {
  inicio: { nome: 'Início', designs: ['basico', 'colorido'], fabrica: 'basico' },
  mesa: { nome: 'Modo Mesa e aba PC', designs: ['basico', 'colorido'], fabrica: 'colorido' },
  widgets: { nome: 'Widgets do Android', designs: ['basico', 'colorido'], fabrica: 'colorido' },
  icones: { nome: 'Resto do app', designs: ['basico', 'colorido'], fabrica: 'basico' },
  lume: { nome: 'Lume', designs: ['galatico', 'basico', 'colorido'], fabrica: 'galatico' },
};
export type Designs = Record<Lugar, Design>;
export const CHAVE_DESIGNS = 'elysium.designs';
/** A chave de antes ("Widgets coloridos"): vale uma vez, para a Início continuar como ele deixou. */
export const CHAVE_COLORIDOS = 'elysium.widgetsColoridos';

/** O que está guardado, conferido lugar por lugar; o que faltar é o de fábrica. Pura. */
export function lerDesigns(bruto: string | null, coloridos: string | null = null): Designs {
  let salvo: Partial<Record<Lugar, unknown>> = {};
  try { salvo = (bruto ? JSON.parse(bruto) : null) ?? {}; } catch { /* estragado: fábrica */ }
  return Object.fromEntries((Object.keys(LUGARES) as Lugar[]).map((l) => {
    // Sem escolha para os ícones, eles seguem a Início.
    const quer = salvo[l] ?? (l === 'icones' ? salvo.inicio : undefined) ?? ((l === 'inicio' || l === 'icones') && coloridos === '1' ? 'colorido' : undefined);
    return [l, LUGARES[l].designs.includes(quer as Design) ? quer : LUGARES[l].fabrica];
  })) as Designs;
}
/** "Usar em todos": o lugar que não tem esse design fica como está. Pura. */
export const emTodos = (atual: Designs, d: Design): Designs =>
  Object.fromEntries((Object.keys(LUGARES) as Lugar[]).map((l) => [l, LUGARES[l].designs.includes(d) ? d : atual[l]])) as Designs;

let atual = lerDesigns(null);
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
Promise.all([AsyncStorage.getItem(CHAVE_DESIGNS), AsyncStorage.getItem(CHAVE_COLORIDOS)]).then(([b, c]) => { atual = lerDesigns(b, c); avisar(); }).catch(() => {});

function guardar(novo: Designs): void {
  atual = novo;
  avisar();
  AsyncStorage.setItem(CHAVE_DESIGNS, JSON.stringify(novo)).catch(() => {});
  marcarVisual();
}
export const designsAtuais = (): Designs => atual;
export const trocarDesigns = (d: Partial<Designs>): void => guardar({ ...atual, ...d });
export const escolherDesign = (lugar: Lugar, d: Design): void => guardar({ ...atual, [lugar]: d });
export const usarEmTodos = (d: Design): void => guardar(emTodos(atual, d));
export function useDesign(lugar: Lugar): Design {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => atual[lugar]);
}
/** Fora do React (o widget do Android desenha em segundo plano). */
export const designGuardado = async (lugar: Lugar): Promise<Design> =>
  lerDesigns(await AsyncStorage.getItem(CHAVE_DESIGNS).catch(() => null), await AsyncStorage.getItem(CHAVE_COLORIDOS).catch(() => null))[lugar];
