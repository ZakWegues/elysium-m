import { receberTrabalhos } from './trabalhosPc';
import { lerRapidas, type Rapidas } from './respostasRapidas';
import { lerUi, type FrameUi } from './telas';
import { diagTela } from './telaDiag';
import { File as FSFile } from 'expo-file-system';
import { errMessage } from './errors';
import { Pairing } from './pairing';
import { openAuthedWebSocket, streamUrl } from './ws';
import { avisarAbrir, receberEntrega } from './notificacoes';
import { abrirDaResposta } from './abrirNoCelular';
import type { Entrega } from './rpc';
import { receberFrameEstado } from './estadoPc';
import { receberFrameModo } from './modo';
import { receberFrameTema } from './visualMudou';
import { receberFramePomodoro } from './pomodoro';
import { ilhaDoPc } from './ilha';
import { receberMailboxNovo } from './mailboxAviso';
import { receberNotifFrame } from './notifFrame';
import { AuthError } from './http';
import { marcarRecusa, marcarVivo, recusaDoErro } from './conexao/sinais';

import type { Fonte, MusicasDaResposta } from './chatHistoryStore';
import { lerMusicas } from './musicasDaResposta';
import { lerPlano, type PlanoDaBolha } from './planoDaBolha';
import { estadoAgora } from './conhecerOApp';

/** `id`: o do pedido de texto — a tela inteligente (frame `ui`) chega depois com ele. */
type StreamResult = { transcript?: string; reply: string; fontes?: Fonte[]; local?: boolean; semCensura?: boolean; rapidas?: Rapidas; id?: string; /** 31/10: rótulo da ação reversível ("Desfazer"). */ desfazer?: string; /** 31/10: o que da memória do PC a resposta usou. */ memoria?: string[]; /** 23/11: músicas sugeridas nesta resposta. */ musicas?: MusicasDaResposta; /** 15/12: o plano criado ou mudado. */ plano?: PlanoDaBolha };

/**
 * Recebe a resposta ACUMULADA a cada pedaço que o PC manda — o texto inteiro até agora,
 * não só o pedaço. Quem desenha a bolha só substitui o texto; não precisa concatenar.
 */
export type OnChunk = (parcial: string) => void;

/** O estado da conexão, para a tela mostrar "Reconectando…" em vez de erro (21/10). */
export type EstadoConexao = 'conectado' | 'reconectando' | 'caiu';

/** O WebSocket nem abriu: aí, e só aí, vale cair no HTTP (o comando não chegou ao PC). */
export class ConexaoNaoAbriu extends Error {}

/**
 * 27/11: o PC não confirmou que recebeu (ou a mensagem nem saiu) a tempo. "Tentar de novo" pode
 * mandar o MESMO id: o PC que já tinha recebido só reconecta, não roda duas vezes.
 */
export class SemConfirmacao extends Error {
  constructor(msg: string, readonly id: string) { super(msg); }
}

/**
 * 27/11: em que pé está o pedido, para a bolha dizer em vez de só três pontinhos ("parece que tá,
 * mas não tá"). `trabalhando.texto` é o que a Ely está fazendo ("Tocando lo-fi…").
 */
export type Etapa = { fase: 'enviando' | 'recebido' | 'trabalhando' | 'reconectando'; texto?: string };

type Pending = {
  /** Pedido de texto com id (PC 2.14+ guarda a resposta e deixa retomar). Áudio não tem. */
  id?: string;
  texto?: string;
  canal?: 'voz' | 'texto';
  refazer?: boolean;
  /** O comando já saiu para o PC? Se não, sai quando a conexão (re)abrir. */
  enviado: boolean;
  /** A conexão caiu no meio e o pedido espera a retomada. */
  aguardandoRetomada: boolean;
  caiuEm: number;
  /** 23/11: já perguntou ao PC por esta resposta depois do silêncio? */
  cobrado?: boolean;
  resolve: (result: StreamResult) => void;
  reject: (err: Error) => void;
  transcript?: string;
  parcial: string;
  onChunk?: OnChunk;
  onTranscript?: (texto: string) => void;
  timeout: ReturnType<typeof setTimeout>;
  /** 27/11: etapas para a bolha e o prazo do "recebi" do PC. */
  onEtapa?: (e: Etapa) => void;
  confirmado?: boolean;
  prazoConfirmacao?: ReturnType<typeof setTimeout>;
};

/**
 * 🔴 Timeout de INATIVIDADE, não total. O `llama3.1:8b` recarrega em ~18 s a frio e
 * depois escreve por vários segundos; um teto fixo de 20 s matava respostas boas no meio.
 * Cada pedaço que chega rearma o relógio — só um PC que parou de responder estoura.
 */
const INATIVIDADE_MS = 45000;
/** 21/10: batimento. Sem nenhum sinal do PC por 35 s (com o PC que responde `pong`), a conexão é refeita. */
const BATIDA_MS = 15000;
const SILENCIO_MAXIMO_MS = 35000;
/** Quanto tempo um pedido espera a conexão voltar antes de desistir. */
const ESPERA_RETOMADA_MS = 90000;
/**
 * 27/11: sem nenhum sinal do PC sobre o pedido (nem o "recebi"), desiste cedo com "Tentar de novo"
 * — antes eram até 90 s de três pontinhos. O PC 2.66+ confirma na hora; o antigo só manda o
 * primeiro `andamento` aos 12 s, então com ele o prazo é maior.
 */
const CONFIRMACAO_MS = 10000;
const CONFIRMACAO_PC_ANTIGO_MS = 16000;
let pcConfirma = false;

/** Id do pedido: o PC aceita `[A-Za-z0-9-]{8,64}`. */
export function novoIdDePedido(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Recuo da reconexão: 1, 2, 4, 8 e no máximo 15 s. Pura. */
export function recuo(tentativa: number): number {
  return Math.min(15000, 1000 * 2 ** Math.max(0, tentativa));
}

export type OpcoesDeTexto = { canal?: 'voz' | 'texto'; refazer?: boolean; onEtapa?: (e: Etapa) => void; id?: string };

export type VoiceConnection = {
  ready: Promise<void>;
  /** Manda o áudio gravado; o PC transcreve (`onTranscript`, antes dos pedaços) e responde. */
  /** `soOuvir`: só quer o texto do que foi dito; o PC não responde. */
  sendAudio(audioUri: string, onChunk?: OnChunk, onTranscript?: (texto: string) => void, onEtapa?: (e: Etapa) => void, soOuvir?: boolean): Promise<StreamResult>;
  /** Manda texto pelo mesmo WebSocket — é o caminho que recebe a resposta em pedaços. */
  /** `canal: 'texto'` = digitado (resposta de chat); sem ele, o curto da voz (bloco 130). */
  sendText(text: string, onChunk?: OnChunk, opcoes?: OpcoesDeTexto): Promise<StreamResult>;
  /** O "Parar" e a saída da tela: avisa o PC (que descarta a resposta) e encerra de vez. */
  close(): void;
  /** A conexão está aberta e o PC deu sinal de vida há pouco? */
  viva(): boolean;
  /** O app foi para o fundo: sem pedido em curso, solta a conexão (25/11, bateria). `reconectar` volta. */
  descansar(): void;
  /** Refaz a conexão agora (app voltou para a frente, o endereço do PC mudou). */
  reconectar(): void;
  /**
   * 23/10: "Ver como tela" / "Tentar de novo" — o PC gera a tela desta resposta e manda os frames
   * `ui` com `id`. false = sem conexão agora.
   */
  pedirTela(id: string, pergunta: string, resposta: string): boolean;
  /** 23/10: o "Cancelar" do esqueleto. */
  cancelarTela(id: string): void;
  /**
   * 24/10: o app reabriu com uma tela "gerando" na conversa (foi fechado no meio): pede ao PC a
   * tela daquele pedido (ele guarda 10 min) — agora, ou assim que a conexão abrir.
   */
  retomarTela(id: string): void;
  /** 31/10: o que foi marcado/respondido numa tela — a Ely usa no próximo pedido. PC antigo ignora. */
  enviarEstadoTela(programa: string, vars: Record<string, unknown>): void;
};

/**
 * A conexão do chat com o PC (21/10, reescrita). Antes um socket morto ficava guardado e o
 * erro só aparecia 45 s depois ("a conexão parou no meio"). Agora:
 *  - batimento a cada 15 s (`ping`/`pong`); sem sinal, refaz a conexão;
 *  - caiu: reconecta sozinha (1 s, 2 s, 4 s… até 15 s), sempre no endereço ATUAL do PC;
 *  - pedido de texto com id: ao voltar, pede `retomar` e a resposta continua de onde parou;
 *  - nunca reenvia um comando que já saiu (o PC rodaria duas vezes).
 * PC antigo (sem `pong`/retomada): o batimento não derruba nada, e uma queda vira erro como antes.
 */
export function openVoiceConnection(
  origem: Pairing | (() => Pairing),
  onClosed?: () => void,
  /** Sugestões de próxima pergunta (bloco 132): chegam DEPOIS do reply, fora de pedido. */
  onSugestoes?: (sugestoes: string[]) => void,
  onEstado?: (e: EstadoConexao) => void,
  /** 22/10: a tela inteligente de um pedido (gerando, pronta ou falhou) — chega depois do reply. */
  onUi?: (f: FrameUi) => void,
): VoiceConnection {
  const pegarPairing = typeof origem === 'function' ? origem : () => origem;

  let ws: WebSocket | null = null;
  let pending: Pending | null = null;
  let encerrada = false;
  let abriuUmaVez = false;
  let suportaPong = false;
  let ultimoSinal = Date.now();
  let tentativas = 0;
  let timerReconexao: ReturnType<typeof setTimeout> | null = null;
  let timerRetomada: ReturnType<typeof setTimeout> | null = null;
  /** O pedido cuja tela ainda está sendo gerada: se a conexão cair, pede `retomar` ao voltar. */
  let telaEsperada: string | null = null;

  let resolverReady: () => void = () => {};
  let rejeitarReady: ((e: Error) => void) | null = null;
  const ready = new Promise<void>((resolve, reject) => { resolverReady = resolve; rejeitarReady = reject; });
  ready.catch(() => { /* quem espera trata */ });

  function settlePending(fn: (p: Pending) => void) {
    if (!pending) return;
    const p = pending;
    pending = null;
    clearTimeout(p.timeout);
    clearTimeout(p.prazoConfirmacao);
    if (timerRetomada) { clearTimeout(timerRetomada); timerRetomada = null; }
    fn(p);
  }

  function rearmar(p: Pending) {
    clearTimeout(p.timeout);
    p.timeout = setTimeout(() => {
      // Com a conexão caída, quem decide é a espera da retomada, não a inatividade.
      if (p.aguardandoRetomada) return;
      // 23/11: antes de desistir, pergunta ao PC por esta resposta — ele pode ainda estar nela.
      if (p.id && !p.cobrado && ws?.readyState === WebSocket.OPEN) {
        p.cobrado = true;
        try { ws.send(JSON.stringify({ type: 'retomar', id: p.id })); rearmar(p); return; } catch { /* desiste */ }
      }
      console.error('[voice-ws] PC parou de responder');
      settlePending((x) => x.reject(new Error('O PC parou de responder no meio.')));
    }, INATIVIDADE_MS);
  }

  /** O PC deu sinal sobre este pedido: acabou o prazo do "recebi". */
  function confirmar(p: Pending) {
    if (p.confirmado) return;
    p.confirmado = true;
    clearTimeout(p.prazoConfirmacao);
  }

  /** 27/11: sem sinal do PC a tempo, a conexão está morta (ou o PC não recebeu): desiste e refaz a conexão. */
  function armarConfirmacao(p: Pending) {
    clearTimeout(p.prazoConfirmacao);
    p.prazoConfirmacao = setTimeout(() => {
      if (pending !== p || p.confirmado || !p.id) return;
      const id = p.id;
      diagTela(`ws: sem confirmação do PC (${p.enviado ? 'enviado' : 'nem saiu'})`);
      settlePending((x) => x.reject(new SemConfirmacao(x.enviado ? 'O PC não confirmou que recebeu a mensagem.' : 'Não consegui mandar a mensagem ao PC.', id)));
      // Socket que aceita envio e não devolve nada é zumbi: troca por outro.
      const velho = ws;
      ws = null;
      try { velho?.close(); } catch { /* */ }
      onEstado?.('reconectando');
      agendarReconexao();
    }, pcConfirma ? CONFIRMACAO_MS : CONFIRMACAO_PC_ANTIGO_MS);
  }

  function enviarComando(p: Pending) {
    if (!ws || ws.readyState !== WebSocket.OPEN || !p.texto) return;
    try {
      // PC antigo ignora os campos novos: o comando roda igual, só que no curto de sempre.
      // `telas`: este app desenha telas inteligentes (Fase 4) — PC antigo ignora.
      ws.send(JSON.stringify({ type: 'command', text: p.texto, id: p.id, canal: p.canal, refazer: p.refazer, telas: p.canal === 'texto', abre: true, estadoApp: estadoAgora() || undefined }));
      p.enviado = true;
      if (!p.confirmado) { p.onEtapa?.({ fase: 'enviando' }); armarConfirmacao(p); }
    } catch (err) {
      console.warn('[voice-ws] envio falhou, tenta ao reconectar', errMessage(err));
    }
  }

  function pedirRetomada(p: Pending) {
    if (!ws || ws.readyState !== WebSocket.OPEN || !p.id) return;
    try { ws.send(JSON.stringify({ type: 'retomar', id: p.id })); } catch { return; }
    // PC antigo não conhece "retomar": sem resposta em 10 s, a resposta se perdeu.
    if (timerRetomada) clearTimeout(timerRetomada);
    timerRetomada = setTimeout(() => {
      if (pending === p && p.aguardandoRetomada) {
        settlePending((x) => x.reject(new Error('A conexão caiu e a resposta se perdeu.')));
      }
    }, 10000);
  }

  function aoAbrir() {
    tentativas = 0;
    ultimoSinal = Date.now();
    if (!abriuUmaVez) { abriuUmaVez = true; resolverReady(); }
    console.log('[voice-ws] conectado', ws ? streamUrl(pegarPairing()) : '');
    onEstado?.('conectado');
    try { ws?.send(JSON.stringify({ type: 'ping' })); ws?.send(JSON.stringify({ type: 'semTelemetria' })); } catch { /* */ }
    const p = pending;
    if (!p) {
      // Caiu enquanto a tela era gerada: o PC guarda e manda de novo (reply + ui).
      if (telaEsperada) { try { ws?.send(JSON.stringify({ type: 'retomar', id: telaEsperada })); } catch { /* */ } }
      return;
    }
    if (!p.enviado) enviarComando(p);
    else if (p.aguardandoRetomada) pedirRetomada(p);
  }

  function aoCair() {
    if (encerrada) return;
    diagTela(`ws: caiu${pending ? ' com pedido pendente' : ''}${telaEsperada ? ' esperando tela' : ''}`);
    if (!abriuUmaVez) {
      // Nem abriu: quem chamou cai no HTTP (o comando não chegou ao PC).
      rejeitarReady?.(new ConexaoNaoAbriu('Não consegui abrir a conexão com o PC'));
    }
    const p = pending;
    if (p && p.id && (p.enviado ? true : !!p.texto)) {
      // Pedido de texto: espera a conexão voltar e retoma (ou envia, se nem tinha saído).
      if (p.enviado) { p.aguardandoRetomada = true; if (!p.caiuEm) p.caiuEm = Date.now(); }
      onEstado?.('reconectando');
      p.onEtapa?.({ fase: 'reconectando' });
    } else if (p) {
      settlePending((x) => x.reject(new Error('A conexão com o PC caiu antes da resposta.')));
      onEstado?.('caiu');
    } else {
      onEstado?.(abriuUmaVez ? 'reconectando' : 'caiu');
    }
    if (p && p.caiuEm && Date.now() - p.caiuEm > ESPERA_RETOMADA_MS) {
      settlePending((x) => x.reject(new Error('Sem conexão com o PC agora. A resposta fica no PC por 10 minutos.')));
    }
    agendarReconexao();
  }

  function agendarReconexao() {
    if (encerrada || timerReconexao) return;
    timerReconexao = setTimeout(() => { timerReconexao = null; conectar(); }, recuo(tentativas++));
  }

  function tratarMensagem(event: MessageEvent) {
    let data: { recebido?: unknown; estado?: unknown; abrir?: unknown; desfazer?: unknown; memoria?: unknown; musicas?: unknown; plano?: unknown; rapidas?: unknown; type?: string; text?: string; reply?: string; error?: string; fontes?: Fonte[]; sugestoes?: string[]; local?: boolean; semCensura?: boolean; id?: string; direction?: string } & Partial<Entrega>;
    try {
      data = JSON.parse(event.data);
    } catch (err) {
      console.error('[voice-ws] resposta ilegível do servidor', String(event.data).length, 'caracteres', err);
      return;
    }
    // Frame de outro pedido (um antigo que terminou depois): não é desta bolha.
    const doPedido = (id?: string) => !id || !pending?.id || id === pending.id;

    if (data.type === 'pong') {
      suportaPong = true;
    } else if (data.type === 'andamento') {
      // 23/11: o PC ainda está trabalhando nesta resposta (pesquisa longa, modelo lento).
      // 27/11: `recebido` = o "recebi" na hora; `estado` = o que a Ely está fazendo.
      if (data.recebido === true) pcConfirma = true;
      if (pending && data.id === pending.id) {
        confirmar(pending);
        rearmar(pending);
        const estado = typeof data.estado === 'string' ? data.estado.trim().slice(0, 80) : '';
        if (estado) pending.onEtapa?.({ fase: 'trabalhando', texto: estado });
        else if (data.recebido === true && !pending.parcial) pending.onEtapa?.({ fase: 'recebido' });
      }
    } else if (data.type === 'transcript') {
      if (pending) {
        pending.transcript = data.text;
        confirmar(pending);
        rearmar(pending);
        if (data.text) pending.onTranscript?.(data.text);
      }
    } else if (data.type === 'retomada') {
      if (pending && pending.id === data.id) {
        if (timerRetomada) { clearTimeout(timerRetomada); timerRetomada = null; }
        pending.aguardandoRetomada = false;
        pending.caiuEm = 0;
        pending.parcial = data.text ?? pending.parcial;
        confirmar(pending);
        rearmar(pending);
        if (!pending.parcial) pending.onEtapa?.({ fase: 'recebido' });
        if (pending.parcial) pending.onChunk?.(pending.parcial);
      }
    } else if (data.type === 'retomada_falhou') {
      if (telaEsperada && data.id === telaEsperada && !(pending && pending.id === data.id)) {
        onUi?.({ id: telaEsperada, falhou: true });
        telaEsperada = null;
      } else if (pending && (!data.id || pending.id === data.id)) {
        settlePending((p) => p.reject(new Error('A conexão caiu e a resposta se perdeu.')));
      }
    } else if (data.type === 'chunk') {
      if (pending && doPedido(data.id)) {
        pending.parcial += data.text ?? '';
        confirmar(pending);
        rearmar(pending);
        pending.onChunk?.(pending.parcial);
      }
    } else if (data.type === 'reply') {
      // 23/11: "abre o YouTube" pedido daqui — abre uma vez, com o pedido ainda pendente.
      if (data.abrir && pending && doPedido(data.id)) abrirDaResposta(data.abrir, avisarAbrir);
      if (doPedido(data.id)) settlePending((p) => p.resolve({ transcript: p.transcript, reply: data.reply ?? p.parcial, fontes: Array.isArray(data.fontes) ? data.fontes : undefined, local: data.local === true, ...(data.semCensura === true ? { semCensura: true } : {}), rapidas: lerRapidas(data.rapidas), id: p.id, ...(typeof data.desfazer === 'string' && data.desfazer ? { desfazer: data.desfazer.slice(0, 200) } : {}), ...lerMemoria(data.memoria), ...lerMusicas(data.musicas), ...lerPlano(data.plano) }));
    } else if (data.type === 'ui') {
      const f = lerUi(data);
      if (f) {
        if (f.gerando) telaEsperada = f.id;
        else if (telaEsperada === f.id) telaEsperada = null;
        onUi?.(f);
      }
    } else if (data.type === 'sugestoes') {
      if (Array.isArray(data.sugestoes)) onSugestoes?.(data.sugestoes.filter((s): s is string => typeof s === 'string').slice(0, 3));
    } else if (data.type === 'notify') {
      // Uma entrega na hora (rotina executada, lembrete): vira notificação local e é
      // confirmada ao PC. Bloco 72.
      if (data.id && data.titulo) {
        receberEntrega({ id: data.id, tipo: data.tipo ?? 'aviso', titulo: data.titulo, corpo: data.corpo ?? '', em: data.em ?? Date.now(), ref: data.ref }, pegarPairing()).catch(() => {});
      }
    } else if (data.type === 'mailbox_new') {
      // 21/10: recado/arquivo novo do PC — a Caixa recarrega na hora, sem esperar o polling.
      if (data.direction === 'toMobile' && data.id) receberMailboxNovo(data.id);
    } else if (data.type === 'pc.estado') {
      receberFrameEstado(data as Record<string, unknown>);
    } else if (data.type === 'notif.responder') {
      receberNotifFrame(data as Record<string, unknown>, pegarPairing());
    } else if (data.type === 'modo') {
      receberFrameModo(data as Record<string, unknown>);
    } else if (data.type === 'tema') {
      receberFrameTema(data as Record<string, unknown>);
    } else if (data.type === 'pc.trabalhando') {
      // 08/12: o que a Ely faz NO PC agora ("Escrevendo…") — a Hyper Island mostra; null = acabou.
      const texto = (data as { texto?: unknown }).texto;
      ilhaDoPc(typeof texto === 'string' ? texto : null);
    } else if (data.type === 'tarefas') {
      receberTrabalhos((data as { tarefas?: unknown }).tarefas);
    } else if (data.type === 'pomodoro') {
      receberFramePomodoro(data as Record<string, unknown>);
    } else if (data.type === 'error') {
      if (doPedido(data.id)) {
        console.error('[voice-ws] servidor retornou erro', data.error);
        settlePending((p) => p.reject(new Error(`O PC respondeu com erro: ${data.error ?? 'sem mensagem'}`)));
      }
    }
  }

  function conectar() {
    if (encerrada) return;
    let sock: WebSocket;
    try { sock = openAuthedWebSocket(pegarPairing()); }
    catch { aoCair(); return; }
    ws = sock;
    sock.onopen = () => { if (ws === sock) aoAbrir(); };
    sock.onmessage = (e) => { if (ws !== sock) return; ultimoSinal = Date.now(); marcarVivo(); tratarMensagem(e); };
    sock.onerror = (e) => {
      // Token recusado (401): tentar de novo não resolve e o PC bloquearia o IP. Encerra.
      // 26/10: e 429 (o PC pausou este IP) também para, avisando o estado da conexão.
      const recusa = recusaDoErro(String((e as { message?: string })?.message ?? ''));
      if (recusa) marcarRecusa(recusa);
      if (recusa) {
        settlePending((x) => x.reject(new AuthError('token inválido ou expirado')));
        rejeitarReady?.(new AuthError('token inválido ou expirado'));
        encerrada = true;
        clearInterval(batida);
      }
    };
    sock.onclose = () => { if (ws !== sock) return; ws = null; aoCair(); };
  }

  // Batimento: só derruba a conexão se o PC já mostrou que responde `pong` (PC 2.14+).
  const batida = setInterval(() => {
    if (encerrada || !ws || ws.readyState !== WebSocket.OPEN) return;
    if (suportaPong && Date.now() - ultimoSinal > SILENCIO_MAXIMO_MS) {
      console.warn('[voice-ws] sem sinal do PC; refazendo a conexão');
      const velho = ws;
      ws = null;
      try { velho.close(); } catch { /* */ }
      aoCair();
      return;
    }
    try { ws.send(JSON.stringify({ type: 'ping' })); } catch { /* o onclose cuida */ }
  }, BATIDA_MS);

  conectar();

  function abrirPedido(
    resolve: Pending['resolve'], reject: Pending['reject'],
    onChunk?: OnChunk, onTranscript?: (texto: string) => void,
  ): Pending | null {
    if (pending) {
      reject(new Error('Ainda estou esperando a resposta anterior.'));
      return null;
    }
    const p: Pending = { resolve, reject, parcial: '', onChunk, onTranscript, enviado: false, aguardandoRetomada: false, caiuEm: 0, timeout: setTimeout(() => {}, 0) };
    pending = p;
    rearmar(p);
    return p;
  }

  function sendAudio(audioUri: string, onChunk?: OnChunk, onTranscript?: (texto: string) => void, onEtapa?: (e: Etapa) => void, soOuvir?: boolean): Promise<StreamResult> {
    return new Promise((resolve, reject) => {
      const p = abrirPedido(resolve, reject, onChunk, onTranscript);
      if (!p) return;
      p.enviado = true;
      // 27/11: as etapas também na voz ("Mandando…", "O PC recebeu", o que a Ely está fazendo). Sem o
      // "Tentar de novo" de 10 s: o áudio não fica guardado para reenviar com o mesmo id.
      p.onEtapa = onEtapa;
      onEtapa?.({ fase: 'enviando' });
      // 31/10: com id, o áudio vira pedido como o texto (retomada e telas) — PC antigo ignora o anúncio.
      p.id = novoIdDePedido();

      (async () => {
        let bytes: Uint8Array;
        try {
          // A API v2 do expo-file-system devolve Uint8Array diretamente, sem
          // o roundtrip base64 que a legacy exigia. O URI do expo-audio recorder
          // é um file:// padrão, compatível com o construtor de File.
          bytes = await new FSFile(audioUri).bytes();
        } catch (err) {
          console.error('[voice-ws] falha lendo o áudio gravado', err);
          settlePending((x) => x.reject(new Error(`Não consegui ler o áudio gravado: ${errMessage(err)}`)));
          return;
        }

        try {
          if (!ws || ws.readyState !== WebSocket.OPEN) throw new Error('sem conexão');
          ws.send(JSON.stringify({ type: 'audio', id: p.id, telas: true, abre: true, ...(soOuvir ? { soOuvir } : {}) }));
          ws.send(bytes);
          console.log('[voice-ws] áudio enviado', bytes.byteLength, 'bytes');
        } catch (err) {
          console.error('[voice-ws] falha enviando áudio pro servidor', err);
          settlePending((x) => x.reject(new Error('Sem conexão com o PC para mandar o áudio.')));
        }
      })();
    });
  }

  function sendText(text: string, onChunk?: OnChunk, opcoes: OpcoesDeTexto = {}): Promise<StreamResult> {
    return new Promise((resolve, reject) => {
      const p = abrirPedido(resolve, reject, onChunk);
      if (!p) return;
      // 27/11: "Tentar de novo" manda o mesmo id — o PC que já tinha recebido não roda duas vezes.
      p.id = opcoes.id && /^[A-Za-z0-9-]{8,64}$/.test(opcoes.id) ? opcoes.id : novoIdDePedido();
      p.texto = text;
      p.canal = opcoes.canal;
      p.refazer = opcoes.refazer;
      p.onEtapa = opcoes.onEtapa;
      // Aberta: sai agora. Reconectando: sai assim que abrir (aoAbrir) — e o prazo já corre.
      armarConfirmacao(p);
      enviarComando(p);
    });
  }

  function close() {
    if (encerrada) return;
    encerrada = true;
    clearInterval(batida);
    if (timerReconexao) { clearTimeout(timerReconexao); timerReconexao = null; }
    // O "Parar": o PC descarta a resposta e tira o turno do histórico.
    if (pending?.id && pending.enviado && ws?.readyState === WebSocket.OPEN) {
      try { ws.send(JSON.stringify({ type: 'parar', id: pending.id })); } catch { /* */ }
    }
    settlePending((p) => p.reject(new Error('Conexão encerrada antes da resposta.')));
    rejeitarReady?.(new ConexaoNaoAbriu('Conexão encerrada antes de abrir'));
    const velho = ws;
    ws = null;
    try { velho?.close(); } catch { /* */ }
    onClosed?.();
  }

  function viva(): boolean {
    return !encerrada && !!ws && ws.readyState === WebSocket.OPEN && (!suportaPong || Date.now() - ultimoSinal < SILENCIO_MAXIMO_MS);
  }

  function descansar() {
    if (encerrada || pending || telaEsperada || !abriuUmaVez) return;
    if (timerReconexao) { clearTimeout(timerReconexao); timerReconexao = null; }
    const velho = ws;
    ws = null;
    try { velho?.close(); } catch { /* */ }
  }

  function reconectar() {
    if (encerrada) return;
    if (timerReconexao) { clearTimeout(timerReconexao); timerReconexao = null; }
    tentativas = 0;
    const velho = ws;
    ws = null;
    try { velho?.close(); } catch { /* */ }
    if (pending?.enviado && pending.id) { pending.aguardandoRetomada = true; if (!pending.caiuEm) pending.caiuEm = Date.now(); onEstado?.('reconectando'); }
    conectar();
  }

  function pedirTela(id: string, pergunta: string, resposta: string): boolean {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try { ws.send(JSON.stringify({ type: 'ui.ver', id, pergunta: pergunta.slice(0, 2000), resposta: resposta.slice(0, 6000) })); } catch { return false; }
    telaEsperada = id;
    return true;
  }

  function enviarEstadoTela(programa: string, vars: Record<string, unknown>) {
    if (!ws || ws.readyState !== WebSocket.OPEN || programa.length > 60_000) return;
    try { ws.send(JSON.stringify({ type: 'tela.estado', programa, vars })); } catch { /* sem conexão: fica para a próxima mudança */ }
  }

  function retomarTela(id: string) {
    telaEsperada = id;
    if (ws && ws.readyState === WebSocket.OPEN && !pending) {
      try { ws.send(JSON.stringify({ type: 'retomar', id })); } catch { /* aoAbrir tenta de novo */ }
    }
  }

  function cancelarTela(id: string) {
    if (telaEsperada === id) telaEsperada = null;
    try { ws?.send(JSON.stringify({ type: 'ui.cancelar', id })); } catch { /* */ }
  }

  return { ready, sendAudio, sendText, close, viva, descansar, reconectar, pedirTela, cancelarTela, retomarTela, enviarEstadoTela };
}

/** 31/10: `memoria` do reply ([{id, text}]) → só os textos, no máximo 3. */
export function lerMemoria(v: unknown): { memoria?: string[] } {
  if (!Array.isArray(v)) return {};
  const textos = v.map((f) => (f && typeof f === 'object' && typeof (f as { text?: unknown }).text === 'string' ? (f as { text: string }).text.slice(0, 200) : null)).filter((t): t is string => !!t).slice(0, 3);
  return textos.length ? { memoria: textos } : {};
}
