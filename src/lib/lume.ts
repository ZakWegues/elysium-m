import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { lerAjusteDoLume, type AjusteDoLume } from './lumeRegras';
import type { Pairing } from './pairing';
import { callRpc, type EstadoDoLume } from './rpc';

/** O Lume no celular (24/12): o botão do topo e o que ele está fazendo no PC. */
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
export type ModoDeAbrir = 'painel' | 'voz' | 'tela';
let abrir: { modo: ModoDeAbrir } | null = null;
/** O botão do topo pede; quem abre é o `LumeDoApp`. */
export function abrirLume(modo: ModoDeAbrir): void { abrir = { modo }; avisar(); }
export const usePedidoDeAbrir = () => useSyncExternalStore(assinar, () => abrir);

/** O andamento no PC. Só pergunta com o painel aberto ou uma tarefa andando (`olhar`): fora disso, nada roda. */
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
/** Manda ao Lume, que entende e responde ou faz. A resposta sai no `fim` do estado. */
export const pedirAoLume = (pairing: Pairing, pedido: string) => callRpc(pairing, 'lume.pedir', { pedido, decidir: true }, SIM);
export const recadoAoLume = (pairing: Pairing, texto: string) => callRpc(pairing, 'lume.recado', { texto }, SIM).finally(() => lerEstadoDoLume(pairing));
export const responderAoLume = (pairing: Pairing, sim: boolean) => callRpc(pairing, 'lume.responder', { sim }, SIM).finally(() => lerEstadoDoLume(pairing));
export const pararLume = (pairing: Pairing) => callRpc(pairing, 'lume.parar', {}, SIM).finally(() => lerEstadoDoLume(pairing));
