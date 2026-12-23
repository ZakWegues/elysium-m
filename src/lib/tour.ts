import AsyncStorage from '@react-native-async-storage/async-storage';

/** 23/12 — o tour "Conheça o ELYSIUM": já passou pela primeira abertura? Quais destaques ele viu? */
export const CHAVE_ONBOARDING = 'elysium_onboarding_v1';
const CHAVE_VISTOS = 'elysium_tour_vistos';

export async function lerVistos(): Promise<string[]> {
  try { const v: unknown = JSON.parse((await AsyncStorage.getItem(CHAVE_VISTOS)) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}
export function guardarVistos(ids: string[]): void {
  AsyncStorage.setItem(CHAVE_VISTOS, JSON.stringify(ids)).catch(() => { /* só perde a marca */ });
}
export function marcarPrimeiraAbertura(): void {
  AsyncStorage.setItem(CHAVE_ONBOARDING, '1').catch(() => { /* aparece de novo, nada quebra */ });
}
