import { useCallback, useEffect, useState } from 'react';
import { requireOptionalNativeModule } from 'expo';

/**
 * O que toca NO CELULAR (modules/notificacoes → Midia.kt, APK 2.18+; precisa do acesso às
 * notificações). Usado pelo player do ELYSIUM (02/12: o widget de música abre ele, e a música do
 * celular aparece ali também) e pela Hoje.
 */
export type MidiaCel = { titulo: string; artista: string; app: string; pacote?: string; tocando: boolean; arte?: string | null; cor?: string | null; cores?: string[] | null };

const nativo = requireOptionalNativeModule<{ tocandoAgora(): MidiaCel | null; controlarMidia(op: string): boolean }>('Notificacoes');

export function lerMidiaDoCelular(): MidiaCel | null {
  try { const m = nativo?.tocandoAgora() ?? null; return m?.titulo ? m : null; } catch { return null; }
}

export function controlarMidiaDoCelular(op: 'play' | 'skip' | 'previous'): boolean {
  try { return !!nativo?.controlarMidia(op); } catch { return false; }
}

/** A música do celular, relida a cada 2 s só enquanto `ativo` (tela aberta). */
export function useMidiaDoCelular(ativo: boolean): { cel: MidiaCel | null; controlar: (op: 'play' | 'skip' | 'previous') => void } {
  const [cel, setCel] = useState<MidiaCel | null>(() => (ativo ? lerMidiaDoCelular() : null));
  useEffect(() => {
    if (!ativo || !nativo) return;
    setCel(lerMidiaDoCelular());
    const t = setInterval(() => setCel(lerMidiaDoCelular()), 2000);
    return () => clearInterval(t);
  }, [ativo]);
  const controlar = useCallback((op: 'play' | 'skip' | 'previous') => {
    if (op === 'play') setCel((c) => (c ? { ...c, tocando: !c.tocando } : c));
    controlarMidiaDoCelular(op);
    setTimeout(() => setCel(lerMidiaDoCelular()), 700);
  }, []);
  return { cel, controlar };
}
