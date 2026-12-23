import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** 22/12: "Widgets coloridos" (Ajustes, Aparência, Efeitos). Desligada, a Início fica como sempre foi; os arranjos são separados. */
const CHAVE = 'elysium.widgetsColoridos';
let ligada = false;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

AsyncStorage.getItem(CHAVE).then((v) => { if (v === '1') { ligada = true; avisar(); } }).catch(() => {});

export function ligarWidgetsColoridos(v: boolean): void {
  ligada = v;
  avisar();
  AsyncStorage.setItem(CHAVE, v ? '1' : '0').catch(() => {});
}
export function useWidgetsColoridos(): boolean {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => ligada);
}
