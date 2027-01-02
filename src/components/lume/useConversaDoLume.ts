import { useEffect, useRef, useState } from 'react';
import { AppState, ToastAndroid } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder } from 'expo-audio';
import { falarSozinha, pararDeFalar } from '../../lib/falar';
import { prepararGravador } from '../../lib/gravador';
import { haptica } from '../../lib/haptica';
import { lerEstadoDoLume, pararLume, pedirAoLume, recadoAoLume, responderAoLume, useEstadoDoLume } from '../../lib/lume';
import { cuidarDoCelular, lerAcesso, pedirNoCelular, virarChaves } from '../../lib/lumeFlutuante';
import { desligarLumeAoVivo, escreverNoAoVivo, ligarLumeAoVivo, lumeAoVivoLigado, mostrarAoLume, useLumeAoVivo, type Olho } from '../../lib/lumeAoVivo';
import { ehMarcaNoPc, ehNoCelular, limparResposta, linhaDoLume, paraFalar } from '../../lib/lumeRegras';
import { liberarMicrofone, ocuparMicrofone } from '../../lib/microfone';
import type { Pairing } from '../../lib/pairing';
import { callRpc } from '../../lib/rpc';
import { openVoiceConnection, type VoiceConnection } from '../../lib/stream';

export type Fala = { de: 'eu' | 'lume'; texto: string };
export type ConversaDoLume = ReturnType<typeof useConversaDoLume>;

/** A conversa do Lume, a mesma na cápsula e na tela cheia: fala, escreve, corrige no meio e para. */
export function useConversaDoLume(pairing: Pairing | null, aberto: boolean) {
  const [andando, setAndando] = useState(false);
  const estado = useEstadoDoLume(pairing, aberto || andando);
  const [falas, setFalas] = useState<Fala[]>([]);
  const [fase, setFase] = useState<'parada' | 'ouvindo' | 'pensando'>('parada');
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const conexao = useRef<VoiceConnection | null>(null);
  const geracao = useRef(0);
  const ouvindo = useRef(false);
  ouvindo.current = fase === 'ouvindo';
  const trabalhando = !!estado?.trabalhando;
  // Ao vivo, quem fala e conta o que aconteceu é a conversa.
  const vivo = useLumeAoVivo();
  // Fechado, ele segue acompanhando até a tarefa acabar.
  useEffect(() => setAndando(trabalhando), [trabalhando]);

  // As explicações dos jogos pedidos daqui, uma por vez: atrasou, fala só a mais nova.
  const dita = useRef(0), narrando = useRef(false), atual = useRef(estado);
  atual.current = estado;
  const narrar = async () => {
    if (narrando.current || lumeAoVivoLigado()) return;
    narrando.current = true;
    for (let p = paraFalar(atual.current, dita.current); p && !ouvindo.current; p = paraFalar(atual.current, dita.current)) { dita.current = p.em; await falarSozinha(p.texto, pairing).catch(() => {}); }
    narrando.current = false;
  };
  useEffect(() => { void narrar(); }, [estado?.passos]); // eslint-disable-line react-hooks/exhaustive-deps

  const dizer = (de: Fala['de'], texto: string) => setFalas((l) => {
    const t = texto.trim();
    if (!t) return l;
    const u = l[l.length - 1];
    if (u?.de === de && de === 'lume' && t.startsWith(u.texto.slice(0, 12))) return [...l.slice(0, -1), { de, texto: t }];
    return u?.de === de && u.texto === t ? l : [...l, { de, texto: t }].slice(-30);
  });

  // Terminou no PC: o resultado entra na conversa. A tarefa que já tinha acabado antes de abrir, não.
  const antes = useRef(false), porVoz = useRef(false), esperando = useRef(false);
  useEffect(() => {
    if ((antes.current || esperando.current) && !trabalhando && estado?.fim && !vivo.estado) {
      dizer('lume', estado.fim.texto);
      if (porVoz.current) void falarSozinha(estado.fim.texto, pairing).catch(() => {});
      porVoz.current = esperando.current = false;
    }
    antes.current = trabalhando;
  }, [trabalhando, estado?.fim]); // eslint-disable-line react-hooks/exhaustive-deps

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

  /** A conversa é com o Lume: ele entende, responde ou faz. Nada disso entra no Chat. */
  async function mandar(texto: string, falado = false) {
    const t = texto.trim();
    if (!t) return;
    if (pairing && vivo.estado) { escreverNoAoVivo(t); return; }
    // Bateria e calor são daqui: valem até sem o PC.
    const cuidado = (await cuidarDoCelular(t)) || (await virarChaves(t));
    if (cuidado) { dizer('eu', t); dizer('lume', cuidado); return; }
    if (!pairing) { dizer('lume', 'Pareie o celular com o PC primeiro.'); return; }
    dizer('eu', t);
    porVoz.current = falado;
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
      }
      await pedirAoLume(pairing, t);
      // Só agora: o `fim` lido antes disto é o da tarefa passada.
      esperando.current = true;
      await lerEstadoDoLume(pairing);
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
      const { transcript } = await c.sendAudio(recorder.uri, undefined, undefined, undefined, true);
      if (transcript) await mandar(transcript, true); else dizer('lume', 'Não ouvi nada. Tente de novo.');
    } catch { semPc(); } finally { setFase('parada'); }
  }

  const doVivo = !vivo.estado ? '' : vivo.estado === 'ouvindo' ? (vivo.olho ? `Vendo a tela do ${vivo.olho === 'pc' ? 'PC' : 'celular'}` : 'Ao vivo, pode falar') : vivo.estado === 'falando' ? 'Falando' : vivo.estado === 'pausado' ? 'Pausado' : 'Ligando a conversa';
  // Desligou: o que foi dito fica à vista.
  useEffect(() => { if (!vivo.estado && (vivo.falas.length || vivo.erro)) setFalas((l) => [...l, ...vivo.falas, ...(vivo.erro ? [{ de: 'lume' as const, texto: vivo.erro }] : [])].slice(-30)); }, [vivo.estado]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    estado, trabalhando, falas: vivo.estado ? [...falas, ...vivo.falas] : falas, fase, mandar,
    aoVivo: !!vivo.estado, olho: vivo.olho,
    /** Só com a conversa já aberta. */
    podeOlhar: vivo.estado === 'ouvindo' || vivo.estado === 'falando',
    mostrar: (olho: Olho) => { void haptica.tique(); if (pairing) void mostrarAoLume(pairing, olho); },
    alternarAoVivo: () => { void haptica.medio(); if (vivo.estado) desligarLumeAoVivo(); else if (pairing) { largarMicrofone(); pararDeFalar(); void ligarLumeAoVivo(pairing); } },
    linha: linhaDoLume(estado) || doVivo || (fase === 'ouvindo' ? 'Ouvindo. Toque para mandar' : fase === 'pensando' ? 'Pensando' : ''),
    microfone: () => { if (fase === 'ouvindo') void terminarDeOuvir(); else if (fase === 'parada') void ouvir(); },
    responder: (sim: boolean) => { if (pairing) responderAoLume(pairing, sim).catch(semPc); },
    parar: () => { void haptica.medio(); largarMicrofone(); if (narrando.current) pararDeFalar(); if (pairing) pararLume(pairing).catch(semPc); },
    limpar: () => setFalas([]),
  };
}
