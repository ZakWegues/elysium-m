import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { TreinoAtivo } from './treinoAtivo';
import type { CopiaAcademia } from './rpc';

/**
 * 22/12 — som e vibração do treino (o dono: "acabou o descanso, dá uma vibradinha e um sonzinho… som
 * de ringue… trocar a intensidade e o ritmo"). Aqui ficam as escolhas; quem toca é o nativo
 * (modules/notificacoes → Sinal.kt), que vale com o app fechado e com o celular no silencioso.
 */
export type Som = 'ringue' | 'gongo' | 'apito' | 'bipe' | 'marimba' | 'buzina' | 'nenhum';
export type Ritmo = 'simples' | 'duplo' | 'ringue' | 'coracao' | 'crescente' | 'longo';
export type Forca = 'sem' | 'fraca' | 'media' | 'forte';
export type Volume = 'baixo' | 'medio' | 'alto';
export type Sinais = { som: Som; volume: Volume; ritmo: Ritmo; forca: Forca; contagem: boolean; serie: boolean; recorde: boolean };

export const PADRAO: Sinais = { som: 'ringue', volume: 'alto', ritmo: 'duplo', forca: 'media', contagem: true, serie: true, recorde: true };
export const SONS: readonly { id: Som; nome: string }[] = [
  { id: 'ringue', nome: 'Ringue' }, { id: 'gongo', nome: 'Gongo' }, { id: 'apito', nome: 'Apito' }, { id: 'bipe', nome: 'Bipe' },
  { id: 'marimba', nome: 'Marimba' }, { id: 'buzina', nome: 'Buzina' }, { id: 'nenhum', nome: 'Sem som' },
];
/** `barras`: o desenho do ritmo (largura e altura de cada toque, de 0 a 1), igual ao de Sinal.kt. */
export const RITMOS: readonly { id: Ritmo; nome: string; barras: readonly [number, number][] }[] = [
  { id: 'simples', nome: 'Um toque', barras: [[0.4, 1]] },
  { id: 'duplo', nome: 'Dois toques', barras: [[0.2, 1], [0.2, 1]] },
  { id: 'ringue', nome: 'Ringue', barras: [[0.14, 1], [0.14, 1], [0.4, 1]] },
  { id: 'coracao', nome: 'Coração', barras: [[0.08, 0.6], [0.14, 1], [0.08, 0.6], [0.14, 1]] },
  { id: 'crescente', nome: 'Crescente', barras: [[0.14, 0.35], [0.16, 0.55], [0.2, 0.8], [0.28, 1]] },
  { id: 'longo', nome: 'Longo', barras: [[0.9, 1]] },
];
const VOLUMES: Record<Volume, number> = { baixo: 0.3, medio: 0.6, alto: 1 };
const FORCAS: Record<Forca, number> = { sem: 0, fraca: 0.3, media: 0.6, forte: 1 };

/** O que estava guardado, com o que faltar ou não existir mais trocado pelo padrão. Pura. */
export function limparSinais(v: unknown): Sinais {
  const x = (v && typeof v === 'object' ? v : {}) as Partial<Sinais>;
  const bool = (k: 'contagem' | 'serie' | 'recorde') => (typeof x[k] === 'boolean' ? x[k]! : PADRAO[k]);
  return {
    som: SONS.some((s) => s.id === x.som) ? x.som! : PADRAO.som,
    ritmo: RITMOS.some((r) => r.id === x.ritmo) ? x.ritmo! : PADRAO.ritmo,
    volume: x.volume && x.volume in VOLUMES ? x.volume : PADRAO.volume,
    forca: x.forca && x.forca in FORCAS ? x.forca : PADRAO.forca,
    contagem: bool('contagem'), serie: bool('serie'), recorde: bool('recorde'),
  };
}

/** O que o alarme do descanso leva. Sem som e sem vibração, a contagem também se cala. Pura. */
export function dadosDoDescanso(s: Sinais, quando: number, texto: string) {
  return { quando, som: s.som, volume: s.som === 'nenhum' ? 0 : VOLUMES[s.volume], ritmo: s.ritmo, forca: FORCAS[s.forca], contagem: s.contagem, texto };
}

/** Esta série acabou de passar o recorde do exercício (o do histórico e o de hoje)? Pura. */
export function bateuRecorde(a: TreinoAtivo, ex: number, i: number, copia: CopiaAcademia | null): boolean {
  const e = a.exercicios[ex], s = e?.series[i], antes = copia?.exercicios[e?.nome ?? '']?.recorde;
  if (!s?.feita || s.tipo === 'aquecimento' || !s.kg || !antes || s.kg <= antes) return false;
  return !e.series.some((o, j) => j !== i && o.feita && o.tipo !== 'aquecimento' && (o.kg ?? 0) >= s.kg!);
}

type Nativo = {
  sinalSom(nome: string, volume: number): void;
  sinalVibrar(ritmo: string, forca: number): void;
  sinalAgendar(dados: Record<string, unknown>): void;
  sinalCancelar(): void;
  sinalLimparAviso(): void;
};
let modulo: Nativo | null | undefined;
function nativo(): Nativo | null {
  if (modulo === undefined) {
    try { modulo = (require('expo-modules-core') as typeof import('expo-modules-core')).requireOptionalNativeModule<Nativo>('Notificacoes'); } catch { modulo = null; }
  }
  return typeof modulo?.sinalSom === 'function' ? modulo : null;
}
const tentar = (f: (n: Nativo) => void) => { try { const n = nativo(); if (n) f(n); } catch { /* um som que falhou não derruba o treino */ } };

const CHAVE = 'academia-sinais';
let atual: Sinais = PADRAO;
let lido: Promise<void> | null = null;
const ouvintes = new Set<() => void>();
export function carregarSinais(): Promise<void> {
  lido ??= AsyncStorage.getItem(CHAVE).then((t) => { atual = limparSinais(t ? JSON.parse(t) : null); ouvintes.forEach((f) => f()); }).catch(() => {});
  return lido;
}
export function useSinais(): Sinais {
  return useSyncExternalStore((f) => { ouvintes.add(f); void carregarSinais(); return () => ouvintes.delete(f); }, () => atual);
}
export function mudarSinais(p: Partial<Sinais>): void {
  atual = { ...atual, ...p };
  AsyncStorage.setItem(CHAVE, JSON.stringify(atual)).catch(() => {});
  ouvintes.forEach((f) => f());
}

export const ouvirSom = (som: string, volume = atual.volume) => tentar((n) => n.sinalSom(som, VOLUMES[volume]));
export const sentirVibracao = (ritmo: Ritmo, forca = atual.forca) => tentar((n) => n.sinalVibrar(ritmo, FORCAS[forca]));

/** Marcou a série: o som curto, ou o de recorde. */
export function sinalDaSerie(recorde: boolean): void {
  if (recorde && atual.recorde) { ouvirSom('recorde'); sentirVibracao('crescente'); }
  else if (atual.serie) ouvirSom('serie');
}

/** Marca (ou tira) o sinal do fim do descanso. */
export async function agendarDescanso(quando: number | null, texto: string): Promise<void> {
  await carregarSinais();
  tentar((n) => {
    n.sinalCancelar();
    n.sinalLimparAviso();
    if (quando && quando > Date.now()) n.sinalAgendar(dadosDoDescanso(atual, quando, texto));
  });
}
