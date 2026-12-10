import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthError } from '../../lib/api';
import { errMessage } from '../../lib/errors';
import { Pairing } from '../../lib/pairing';
import { deveCapturar, QUALIDADES, Qualidade, qualidadeValida } from '../../lib/previa';
import { callRpc, CapturedFrame } from '../../lib/rpc';

const CHAVE = 'previa.ajustes';

export interface Previa {
  frame: CapturedFrame | null;
  erro: string | null;
  pausada: boolean;
  /** Pausou sozinha (3 min sem toque): o aviso diz "Pausei pra economizar". */
  pausouSozinha: boolean;
  qualidade: Qualidade;
  sourceId: string | undefined;
  pausar: () => void;
  iniciar: () => void;
  mudarQualidade: (q: Qualidade) => void;
  escolherTela: (id: string) => void;
  atualizar: () => void;
  /** Qualquer toque na aba PC (ou no trackpad) adia a pausa sozinha. */
  tocou: () => void;
}

/**
 * 09/12 — UMA prévia para a aba PC inteira: a do topo, a da tela cheia e a faixa do trackpad
 * mostram o mesmo quadro, então nunca há dois laços capturando juntos. Pausar e a qualidade
 * ficam guardados; a pausa sozinha (3 min sem toque) não fica — ao voltar, volta a capturar.
 */
export function usePrevia(pairing: Pairing, aVista: boolean, onErro: (err: unknown, ctx: string) => void): Previa {
  const [frame, setFrame] = useState<CapturedFrame | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pausada, setPausada] = useState(false);
  const [pausouSozinha, setPausouSozinha] = useState(false);
  const [qualidade, setQualidade] = useState<Qualidade>('normal');
  const [sourceId, setSourceId] = useState<string | undefined>(undefined);
  const ultimoToque = useRef(Date.now());
  const emVoo = useRef(false);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    AsyncStorage.getItem(CHAVE).then((s) => {
      if (!s || !vivo.current) return;
      try {
        const a = JSON.parse(s) as { pausada?: boolean; qualidade?: string };
        setPausada(a.pausada === true);
        setQualidade(qualidadeValida(a.qualidade));
      } catch { /* ajuste corrompido: fica o padrão */ }
    }).catch(() => {});
    return () => { vivo.current = false; };
  }, []);

  const guardar = (a: { pausada: boolean; qualidade: Qualidade }) => {
    AsyncStorage.setItem(CHAVE, JSON.stringify(a)).catch(() => {});
  };

  const capturar = useCallback(async () => {
    if (emVoo.current) return;
    emVoo.current = true;
    const q = QUALIDADES[qualidade];
    try {
      const f = await callRpc(pairing, 'screen.capture', { sourceId, maxWidth: q.maxWidth, quality: q.quality }, { timeoutMs: 15000 });
      if (vivo.current) { setFrame(f); setErro(null); }
    } catch (err) {
      if (err instanceof AuthError) { onErro(err, 'Prévia'); return; }
      // Falha de quadro é comum e passageira (PC ocupado): mostra sem parar o laço.
      if (vivo.current) setErro(errMessage(err));
    } finally {
      emVoo.current = false;
    }
  }, [pairing, sourceId, qualidade, onErro]);

  // O laço: só à vista, não pausada; a cada volta confere se passou o tempo parado.
  useEffect(() => {
    if (pausada || !aVista) return;
    const volta = () => {
      if (!deveCapturar({ pausada: false, aVista: true, ultimoToque: ultimoToque.current, agora: Date.now() })) {
        setPausada(true);
        setPausouSozinha(true);
        return;
      }
      void capturar();
    };
    volta();
    const t = setInterval(volta, QUALIDADES[qualidade].cadaMs);
    return () => clearInterval(t);
  }, [pausada, aVista, qualidade, capturar]);

  // Voltou para a aba depois de muito tempo: começa contando de novo.
  useEffect(() => { if (aVista) ultimoToque.current = Date.now(); }, [aVista]);

  const iniciar = useCallback(() => {
    ultimoToque.current = Date.now();
    setPausada(false);
    setPausouSozinha(false);
    guardar({ pausada: false, qualidade });
  }, [qualidade]);

  const pausar = useCallback(() => {
    setPausada(true);
    setPausouSozinha(false);
    guardar({ pausada: true, qualidade });
  }, [qualidade]);

  const mudarQualidade = useCallback((q: Qualidade) => {
    setQualidade(q);
    guardar({ pausada: pausada && !pausouSozinha, qualidade: q });
  }, [pausada, pausouSozinha]);

  const tocou = useCallback(() => { ultimoToque.current = Date.now(); }, []);

  return {
    frame, erro, pausada, pausouSozinha, qualidade, sourceId,
    pausar, iniciar, mudarQualidade,
    escolherTela: setSourceId,
    atualizar: () => { void capturar(); },
    tocou,
  };
}

