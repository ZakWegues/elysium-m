import { useCallback, useState } from 'react';
import { useAVista } from '../components/AbaViva';
import type { MusicaAgora } from '../components/hoje/CartoesAgora';
import { haptica } from './haptica';
import { useMidiaDoCelular } from './midiaCelular';
import type { Pairing } from './pairing';
import { callRpc } from './rpc';

/** O que toca agora, no celular ou no PC (vale o que está tocando de verdade), para a Hoje e a Início. */
export function useMusicaAgora(pairing: Pairing, ligado = true): { musica: MusicaAgora | null; lerDoPc: () => Promise<void>; tocarOuPausar: () => Promise<void>; pular: (op: 'skip' | 'previous') => Promise<void>; irPara: (ms: number) => Promise<void> } {
  const [doPc, setDoPc] = useState<MusicaAgora | null>(null);
  const { cel, controlar } = useMidiaDoCelular(useAVista() && ligado);
  const musica: MusicaAgora | null = cel && (cel.tocando || !doPc?.tocando)
    ? { fonte: 'celular', faixa: cel.titulo, artista: cel.artista, tocando: cel.tocando, arte: cel.arte, cor: cel.cor, cores: cel.cores, posMs: cel.posMs, durMs: cel.durMs, lidoEm: cel.lidoEm }
    : doPc;

  const lerDoPc = useCallback(async () => {
    try {
      const { nowPlaying: n } = await callRpc(pairing, 'spotify.nowPlaying', {}, { timeoutMs: 8000 });
      setDoPc(n?.track ? { fonte: 'pc', faixa: n.track, artista: n.artist, tocando: n.isPlaying, arte: n.albumArt, cor: n.cor, cores: n.cores, posMs: n.progressMs, durMs: n.durationMs, lidoEm: Date.now() } : null);
    } catch { setDoPc(null); }
  }, [pairing]);

  async function tocarOuPausar() {
    if (!musica) return;
    void haptica.leve();
    if (musica.fonte === 'celular') { controlar('play'); return; }
    setDoPc({ ...musica, tocando: !musica.tocando, posMs: musica.posMs === undefined ? undefined : musica.posMs + (musica.tocando ? Date.now() - (musica.lidoEm ?? Date.now()) : 0), lidoEm: Date.now() });
    try { await callRpc(pairing, 'media.control', { operation: 'play' }, { timeoutMs: 8000 }); } catch { /* volta na próxima leitura */ }
    setTimeout(() => void lerDoPc(), 1200);
  }
  async function pular(op: 'skip' | 'previous') {
    if (!musica) return;
    void haptica.leve();
    if (musica.fonte === 'celular') { controlar(op); return; }
    try { await callRpc(pairing, 'media.control', { operation: op }, { timeoutMs: 8000 }); } catch { /* volta na próxima leitura */ }
    setTimeout(() => void lerDoPc(), 1200);
  }
  /** 23/12: a barra arrastada. Sem o pulo no aparelho (APK antigo), a conta Spotify do PC faz. */
  async function irPara(ms: number) {
    if (!musica) return;
    if (musica.fonte === 'celular') { if (controlar(`ir:${ms}`)) return; } else setDoPc({ ...musica, posMs: ms, lidoEm: Date.now() });
    try { await callRpc(pairing, 'spotify.seek', { positionMs: ms }, { timeoutMs: 8000 }); } catch { /* volta na próxima leitura */ }
    if (musica.fonte === 'pc') setTimeout(() => void lerDoPc(), 1200);
  }
  return { musica, lerDoPc, tocarOuPausar, pular, irPara };
}
