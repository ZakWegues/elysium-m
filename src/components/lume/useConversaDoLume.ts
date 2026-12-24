import { useEffect, useRef, useState } from 'react';
import { AppState, ToastAndroid } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from 'expo-audio';
import { falar } from '../../lib/falar';
import { prepararGravador } from '../../lib/gravador';
import { haptica } from '../../lib/haptica';
import { lerEstadoDoLume, pararLume, pedirAoLume, recadoAoLume, responderAoLume, useEstadoDoLume } from '../../lib/lume';
import { lerAcesso, pedirNoCelular } from '../../lib/lumeFlutuante';
import { ehMarcaNoPc, ehNoCelular, limparResposta, linhaDoLume } from '../../lib/lumeRegras';
import { liberarMicrofone, ocuparMicrofone } from '../../lib/microfone';
import type { Pairing } from '../../lib/pairing';
import { callRpc } from '../../lib/rpc';
import { openVoiceConnection, type VoiceConnection } from '../../lib/stream';

export type Fala = { de: 'eu' | 'lume'; texto: string };
export type ConversaDoLume = ReturnType<typeof useConversaDoLume>;

/** A conversa do Lume, a mesma na cápsula e na tela cheia: fala, escreve, corrige no meio e para. */
export function useConversaDoLume(pairing: Pairing | null, aberto: boolean) {
  const estado = useEstadoDoLume(pairing, aberto);
  const [falas, setFalas] = useState<Fala[]>([]);
  const [fase, setFase] = useState<'parada' | 'ouvindo' | 'pensando'>('parada');
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const conexao = useRef<VoiceConnection | null>(null);
  const geracao = useRef(0);
  const ouvindo = useRef(false);
  ouvindo.current = fase === 'ouvindo';
  const trabalhando = !!estado?.trabalhando;

  const dizer = (de: Fala['de'], texto: string) => setFalas((l) => {
    const t = texto.trim();
    if (!t) return l;
    const u = l[l.length - 1];
    if (u?.de === de && de === 'lume' && t.startsWith(u.texto.slice(0, 12))) return [...l.slice(0, -1), { de, texto: t }];
    return u?.de === de && u.texto === t ? l : [...l, { de, texto: t }].slice(-30);
  });

  // Terminou no PC: o resultado entra na conversa. A tarefa que já tinha acabado antes de abrir, não.
  const antes = useRef(false);
  useEffect(() => {
    if (antes.current && !trabalhando && estado?.fim) dizer('lume', estado.fim.texto);
    antes.current = trabalhando;
  }, [trabalhando, estado?.fim]);

  const largarMicrofone = () => {
    geracao.current++;
    if (!ouvindo.current) return;
    setFase('parada');
    recorder.stop().catch(() => {}).finally(() => liberarMicrofone('lume'));
  };
  useEffect(() => { if (!aberto) largarMicrofone(); }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'background') conexao.current?.descansar(); });
    return () => { sub.remove(); geracao.current++; if (ouvindo.current) liberarMicrofone('lume'); conexao.current?.close(); };
  }, []);

  function ligar(): VoiceConnection | null {
    if (!pairing) return null;
    if (!conexao.current?.viva()) { conexao.current?.close(); conexao.current = openVoiceConnection(pairing, () => { conexao.current = null; }); }
    return conexao.current;
  }
  const semPc = () => dizer('lume', 'Não consegui falar com o PC agora.');

  async function mandar(texto: string) {
    const t = texto.trim();
    if (!t) return;
    if (!pairing) { dizer('lume', 'Pareie o celular com o PC primeiro.'); return; }
    dizer('eu', t);
    try {
      if ((await lerEstadoDoLume(pairing))?.trabalhando) { await recadoAoLume(pairing, t); return; }
      setFase('pensando');
      if (ehMarcaNoPc(t)) { dizer('lume', (await callRpc(pairing, 'bolota.marcar', { texto: t }, { timeoutMs: 20000 })).fala || 'Marquei na tela do PC.'); return; }
      const acesso = lerAcesso();
      if (ehNoCelular(t, acesso.noCelular, acesso.ligado)) {
        const r = await pedirNoCelular(t);
        // Daqui em diante quem mostra é a pílula, por cima dos apps.
        if (r === 'ok') { void lerEstadoDoLume(pairing); return; }
        if (r !== 'conversa') { dizer('lume', r); return; }
      } else if (await pedirAoLume(pairing, t)) return;
      const c = ligar()!;
      await c.ready;
      const final = limparResposta((await c.sendText(t, (parcial) => dizer('lume', limparResposta(parcial)), { canal: 'voz' })).reply);
      dizer('lume', final);
      void falar(final, pairing).catch(() => {});
    } catch { semPc(); } finally { setFase((f) => (f === 'pensando' ? 'parada' : f)); }
  }

  async function ouvir() {
    if (!pairing) { ToastAndroid.show('Pareie o celular com o PC primeiro.', ToastAndroid.SHORT); return; }
    const minha = ++geracao.current;
    if (!(await requestRecordingPermissionsAsync().catch(() => null))?.granted) { ToastAndroid.show('Preciso do microfone para ouvir.', ToastAndroid.SHORT); return; }
    ocuparMicrofone('lume');
    try {
      await prepararGravador(recorder);
      // Fechou enquanto o microfone abria: não grava.
      if (geracao.current !== minha) { recorder.stop().catch(() => {}); liberarMicrofone('lume'); return; }
      recorder.record();
      void haptica.medio();
      setFase('ouvindo');
    } catch { liberarMicrofone('lume'); setFase('parada'); ToastAndroid.show('Não consegui abrir o microfone.', ToastAndroid.SHORT); }
  }

  async function terminarDeOuvir() {
    void haptica.leve();
    setFase('pensando');
    try { await recorder.stop(); } catch { /* nada gravado */ } finally { liberarMicrofone('lume'); }
    try {
      const c = recorder.uri ? ligar() : null;
      if (!c || !recorder.uri) return;
      await c.ready;
      const r = await c.sendAudio(recorder.uri, (parcial) => dizer('lume', limparResposta(parcial)), (dito) => dizer('eu', dito));
      const final = limparResposta(r.reply);
      dizer('lume', final);
      void falar(final, pairing).catch(() => {});
    } catch { semPc(); } finally { setFase('parada'); }
  }

  return {
    estado, trabalhando, falas, fase, mandar,
    linha: linhaDoLume(estado) || (fase === 'ouvindo' ? 'Ouvindo. Toque para mandar' : fase === 'pensando' ? 'Pensando' : ''),
    microfone: () => { if (fase === 'ouvindo') void terminarDeOuvir(); else if (fase === 'parada') void ouvir(); },
    responder: (sim: boolean) => { if (pairing) responderAoLume(pairing, sim).catch(semPc); },
    parar: () => { void haptica.medio(); largarMicrofone(); if (pairing) pararLume(pairing).catch(semPc); },
    limpar: () => setFalas([]),
  };
}
