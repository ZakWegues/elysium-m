import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { lerAjusteDoLume, type AjusteDoLume } from './lumeRegras';
import type { Pairing } from './pairing';
import { callRpc, type EstadoDoLume } from './rpc';

/** O Lume no celular (24/12): o botão flutuante e o que ele está fazendo no PC. */
const CHAVE = 'elysium.lume';

let ajuste: AjusteDoLume = lerAjusteDoLume(null), mudou = false;
let estado: EstadoDoLume | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

AsyncStorage.getItem(CHAVE).then((v) => { if (!mudou) { ajuste = lerAjusteDoLume(v); avisar(); } }).catch(() => {});

export function mudarLume(patch: Partial<AjusteDoLume>): void {
  mudou = true;
  ajuste = { ...ajuste, ...patch };
  avisar();
  AsyncStorage.setItem(CHAVE, JSON.stringify(ajuste)).catch(() => {});
}
export const useAjusteDoLume = (): AjusteDoLume => useSyncExternalStore(assinar, () => ajuste);

export async function lerEstadoDoLume(pairing: Pairing): Promise<EstadoDoLume | null> {
  try { estado = await callRpc(pairing, 'lume.estado', {}, { timeoutMs: 6000 }); avisar(); } catch { /* fica o de antes */ }
  return estado;
}
/** O andamento no PC. Só pergunta com a cápsula ou a tela aberta (`olhar`): fechado, nada roda. */
export function useEstadoDoLume(pairing: Pairing | null, olhar: boolean): EstadoDoLume | null {
  const e = useSyncExternalStore(assinar, () => estado);
  useEffect(() => {
    if (!pairing || !olhar) return;
    let vivo = true, t: ReturnType<typeof setTimeout> | undefined;
    const volta = async () => { const r = await lerEstadoDoLume(pairing); if (vivo) t = setTimeout(volta, r?.trabalhando ? 600 : 1800); };
    void volta();
    return () => { vivo = false; if (t) clearTimeout(t); };
  }, [pairing, olhar]);
  return e;
}

const SIM = { confirmed: true, timeoutMs: 8000 } as const;
/** Manda ao Lume. `false` = não é coisa de mexer na tela: quem responde é a Ely. */
export async function pedirAoLume(pairing: Pairing, pedido: string): Promise<boolean> {
  const r = await callRpc(pairing, 'lume.pedir', { pedido, decidir: true }, SIM);
  if (r.lume === false) return false;
  void lerEstadoDoLume(pairing);
  return true;
}
export const recadoAoLume = (pairing: Pairing, texto: string) => callRpc(pairing, 'lume.recado', { texto }, SIM).finally(() => lerEstadoDoLume(pairing));
export const responderAoLume = (pairing: Pairing, sim: boolean) => callRpc(pairing, 'lume.responder', { sim }, SIM).finally(() => lerEstadoDoLume(pairing));
export const pararLume = (pairing: Pairing) => callRpc(pairing, 'lume.parar', {}, SIM).finally(() => lerEstadoDoLume(pairing));
