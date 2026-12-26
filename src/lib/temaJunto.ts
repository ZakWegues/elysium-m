import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useTheme } from '../theme/ThemeContext';
import { designsAtuais, LUGARES, trocarDesigns, type Design, type Designs } from './designs';
import { marcarVisual, ouvirTemaDoPc, ouvirVisual, semMarcar } from './visualMudou';
import { callRpc } from './rpc';
import type { Pairing } from './pairing';

/**
 * 26/12: o mesmo visual no PC e no celular. Vale a última troca, de qualquer um dos dois: cada lado
 * guarda a hora em que mudou (`em`; 0 = nunca mudou desde que isto existe) e a mais nova ganha. A chave
 * mora no PC. Fundo de tela e os widgets do Android ficam de fora. Com PC antigo, nada acontece.
 */
const FAMILIAS = ['dark', 'glass', 'stark'] as const, CORES = ['elisio', 'mare', 'crepusculo', 'neon'] as const, MODOS = ['auto', 'claro', 'escuro'] as const;
const IGUAIS = ['inicio', 'mesa', 'icones', 'lume'] as const;
export interface Visual { familia: (typeof FAMILIAS)[number]; cor: (typeof CORES)[number]; modo: (typeof MODOS)[number]; designs: Partial<Pick<Designs, (typeof IGUAIS)[number]>> }
export interface TemaDoPc extends Visual { junto: boolean; em: number }

/** Só o formato esperado; design que o lugar não tem fica de fora. Pura. */
export function lerTemaDoPc(x: unknown): TemaDoPc | null {
  const o = (x ?? {}) as Record<string, unknown>, um = <T,>(v: unknown, l: readonly T[]) => l.find((y) => y === v);
  const familia = um(o.familia, FAMILIAS), cor = um(o.cor, CORES), modo = um(o.modo, MODOS), em = Number(o.em);
  if (!familia || !cor || !modo || typeof o.junto !== 'boolean' || !Number.isFinite(em)) return null;
  const d = (o.designs ?? {}) as Record<string, unknown>;
  return { junto: o.junto, em, familia, cor, modo, designs: Object.fromEntries(IGUAIS.flatMap((l) => { const v = um(d[l] as Design, LUGARES[l].designs); return v ? [[l, v]] : []; })) };
}
/** O que fazer com o que o PC respondeu. Pura. */
export const quemGanha = (daqui: number, pc: TemaDoPc): 'adotar' | 'mandar' | 'nada' => (!pc.junto || pc.em === daqui ? 'nada' : pc.em > daqui ? 'adotar' : 'mandar');

const CHAVE = 'elysium.visualEm';
let em = 0, junto: boolean | null = null;
const lido = AsyncStorage.getItem(CHAVE).then((v) => { em = Math.max(em, Number(v) || 0); }).catch(() => {});
const ouvintes = new Set<() => void>();
const guardarEm = (n: number) => { em = n; AsyncStorage.setItem(CHAVE, String(n)).catch(() => {}); };
const mudarJunto = (v: boolean) => { if (v !== junto) { junto = v; ouvintes.forEach((f) => f()); } };

/** A chave, como está no PC; null = ainda não sei, ou PC antigo. */
export const useJunto = (): boolean | null => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => junto);
export async function ligarJunto(pairing: Pairing, v: boolean): Promise<void> {
  // Ligou aqui: vale o visual daqui.
  if (v) { mudarJunto(true); marcarVisual(); return; }
  const t = lerTemaDoPc(await callRpc(pairing, 'tema.junto.set', { junto: false })); if (t) mudarJunto(t.junto);
}

/** Uma vez, no topo do app: conversa com o PC ao conectar, quando ele muda e quando muda aqui. */
export function useTemaJunto(pairing: Pairing | null, online: boolean): void {
  const t = useTheme(), agora = useRef(t); agora.current = t;
  useEffect(() => {
    if (!pairing) return;
    let vivo = true, espera: ReturnType<typeof setTimeout> | undefined;
    const receber = async (pc: TemaDoPc) => {
      await lido; if (!vivo) return;
      mudarJunto(pc.junto);
      const o = quemGanha(em, pc);
      if (o === 'mandar') return mandar();
      if (o === 'nada') return;
      guardarEm(pc.em);
      semMarcar(() => { const x = agora.current; if (x.familia !== pc.familia) x.setFamilia(pc.familia); if (x.name !== pc.cor) x.setTheme(pc.cor); if (x.aparencia !== pc.modo) x.setAparencia(pc.modo); trocarDesigns(pc.designs); });
    };
    const mandar = async () => {
      const x = agora.current, d = designsAtuais();
      try {
        const r = lerTemaDoPc(await callRpc(pairing, 'tema.junto.set', { junto: true, em, familia: x.familia, cor: x.name, modo: x.aparencia, designs: { inicio: d.inicio, mesa: d.mesa, icones: d.icones, lume: d.lume } }, { timeoutMs: 8000 }));
        if (r && r.em < em) guardarEm(r.em);
      } catch { /* PC antigo ou fora do ar: vai na próxima conexão */ }
    };
    const chega = (x: unknown) => { const pc = lerTemaDoPc(x); if (pc) void receber(pc); };
    const pararPc = ouvirTemaDoPc(chega);
    // Junta a família, a cor e o modo trocados em seguida num recado só.
    const parar = ouvirVisual(() => { void lido.then(() => { guardarEm(Math.max(Date.now(), em + 1)); clearTimeout(espera); if (junto) espera = setTimeout(() => { void mandar(); }, 600); }); });
    if (online) callRpc(pairing, 'tema.junto', {}, { timeoutMs: 6000 }).then(chega).catch(() => { /* PC antigo */ });
    return () => { vivo = false; clearTimeout(espera); pararPc(); parar(); };
  }, [pairing, online]);
}
