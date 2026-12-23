import { useCallback, useEffect, useState } from 'react';
import { requireOptionalNativeModule } from 'expo';

/**
 * O que toca NO CELULAR (modules/notificacoes → Midia.kt, APK 2.18+; precisa do acesso às
 * notificações). Usado pelo player do ELYSIUM (02/12: o widget de música abre ele, e a música do
 * celular aparece ali também) e pela Hoje.
 */
export type MidiaCel = { titulo: string; artista: string; app: string; pacote?: string; tocando: boolean; arte?: string | null; cor?: string | null; cores?: string[] | null; posMs?: number; durMs?: number; lidoEm?: number };
/** `ir:<ms>` pula para o ponto da faixa (APK 2.34+; antes disso o nativo responde falso). */
export type OpMidia = 'play' | 'skip' | 'previous' | `ir:${number}`;

const nativo = requireOptionalNativeModule<{
  tocandoAgora(): MidiaCel | null; controlarMidia(op: string): boolean;
  tocandoEmQualquerApp(): MidiaCel | null; controlarQualquerApp(op: string): boolean;
}>('Notificacoes');

/** `tudo` (22/12): de qualquer app, não só do Spotify. */
export function lerMidiaDoCelular(tudo = false): MidiaCel | null {
  try { const m = (tudo ? nativo?.tocandoEmQualquerApp() : nativo?.tocandoAgora()) ?? null; return m?.titulo ? { ...m, lidoEm: Date.now() } : null; } catch { return null; }
}

export function controlarMidiaDoCelular(op: OpMidia, tudo = false): boolean {
  try { return !!(tudo ? nativo?.controlarQualquerApp(op) : nativo?.controlarMidia(op)); } catch { return false; }
}

/** A música do celular, relida a cada 2 s só enquanto `ativo` (tela aberta). */
export function useMidiaDoCelular(ativo: boolean, tudo = false): { cel: MidiaCel | null; controlar: (op: OpMidia) => boolean } {
  const [cel, setCel] = useState<MidiaCel | null>(() => (ativo ? lerMidiaDoCelular(tudo) : null));
  useEffect(() => {
    if (!ativo || !nativo) return;
    setCel(lerMidiaDoCelular(tudo));
    const t = setInterval(() => setCel(lerMidiaDoCelular(tudo)), 2000);
    return () => clearInterval(t);
  }, [ativo, tudo]);
  const controlar = useCallback((op: OpMidia) => {
    if (op === 'play') setCel((c) => (c ? { ...c, tocando: !c.tocando } : c));
    if (op.startsWith('ir:')) setCel((c) => (c ? { ...c, posMs: Number(op.slice(3)), lidoEm: Date.now() } : c));
    const foi = controlarMidiaDoCelular(op, tudo);
    setTimeout(() => setCel(lerMidiaDoCelular(tudo)), 700);
    return foi;
  }, [tudo]);
  return { cel, controlar };
}
