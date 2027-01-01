/**
 * Cliente da superfície RPC do desktop (ver elysium/src/services/rpc.ts).
 *
 * Diferença pro /api/command: aqui nada passa pelo LLM. "Matar o processo 4821" é
 * uma chamada com um inteiro, não uma frase que o modelo precisa interpretar certo.
 * Todo botão do app usa RPC; a voz e o campo de texto continuam no /api/command.
 */

import type { Clima, Lugar } from './tempo';
import type { ControleDosAvisos } from './iniciativas';
import type { MeuDia } from './meuDia';
import { baseUrl, Pairing } from './pairing';
import { desligarTlsNestaSessao } from './tls';
import { cabecalhoAssinado } from './assinatura';
import { AuthError, fetchWithTimeout, DEFAULT_TIMEOUT_MS } from './http';
import { quedaDoHttps } from './tls';
import type { EstadoAppPc } from './estadoPc';
import contrato from '../../contracts/rpc-methods.json';
import { marcarRecusa, marcarVivo } from './conexao/sinais';

/** O desktop recusa (403) métodos destrutivos sem este header. */
export class ConfirmationRequiredError extends Error {}
/** 16/12: o PC respondeu com erro (404, 400…) — diferente de não ter conseguido falar com ele. */
export class RpcHttpError extends Error { constructor(readonly status: number, msg: string) { super(msg); } }

export type RpcMethod =
  // 01/12: planos (rotina, lista e lembrete num lugar só) e "o que a Ely notou".
  | 'planos.listar'
  | 'planos.marcar'
  | 'planos.mover'
  | 'planos.removerItem'
  | 'planos.editar'
  | 'planos.editarItem'
  | 'planos.adicionarItem'
  | 'planos.apagar'
  | 'planos.criar'
  | 'iniciativas.get'
  | 'iniciativas.salvar'
  | 'iniciativas.opinar'
  | 'presenca.agora'
  | 'presenca.dispensar'
  | 'system.telemetry'
  | 'system.diagnostico'
  | 'update.status'
  | 'update.install'
  | 'storage.info'
  | 'system.saude'
  | 'bolota.marcar'
  | 'foco.status'
  | 'diag.registrar'
  | 'memory.sugestoes'
  | 'resumo.dia'
  | 'perfil.get'
  | 'listas.list'
  | 'comandos.list'
  | 'comandos.run'
  | 'link.resumir'
  | 'listas.add'
  | 'listas.toggle'
  | 'listas.remove'
  | 'timers.list'
  | 'timers.start'
  | 'timers.cancel'
  | 'perfil.set'
  | 'pc.ajustes'
  | 'pc.ajustes.set'
  | 'groq.modelos'
  | 'celular.chaves'
  | 'cerebro.status'
  | 'system.conexoes'
  | 'system.conexoes.abrir'
  | 'cerebro.bancada'
  | 'cerebro.medir'
  | 'aoVivo.testar'
  | 'aoVivo.instrucoes'
  | 'aoVivo.avisos'
  | 'aoVivo.ferramenta'
  | 'aoVivo.resposta'
  | 'ui.gerar'
  | 'hoje.painel'
  | 'hoje.guardarDia'
  | 'habitos.list'
  | 'habitos.save'
  | 'habitos.marcar'
  | 'habitos.delete'
  | 'habitos.pausar'
  | 'metas.save'
  | 'metas.progresso'
  | 'metas.delete'
  | 'tarefas.list'
  | 'tarefas.criar'
  | 'tarefas.concluir'
  | 'tarefas.reabrir'
  | 'tarefas.delete'
  | 'tarefas.editar'
  | 'tarefas.adiar'
  | 'tarefas.reagendarAtrasadas'
  | 'tarefas.interpretar'
  | 'tarefas.fundo'
  | 'tarefas.fundo.parar'
  | 'tarefas.fundo.arquivo'
  | 'hoje.ideia'
  | 'hoje.ocultar'
  | 'hoje.revisao'
  | 'escola.status'
  | 'escola.atualizar'
  | 'escola.entrarNsa'
  | 'escola.sairNsa'
  | 'escola.enderecoNsa'
  | 'estudo.copia'
  | 'estudo.registrar'
  | 'estudo.outraExplicacao'
  | 'estudo.status'
  | 'estudo.edital'
  | 'estudo.questoes'
  | 'estudo.responder'
  | 'estudo.apostila'
  | 'estudo.videos'
  | 'estudo.marcar'
  | 'academia.estado'
  | 'academia.registrar'
  | 'academia.apagar'
  | 'academia.ficha'
  | 'academia.salvarFicha'
  | 'academia.iniciar'
  | 'academia.terminar'
  | 'academia.cancelar'
  | 'academia.descanso'
  | 'academia.serie'
  | 'academia.editar'
  | 'academia.voltarFicha'
  | 'academia.importar'
  | 'academia.imagem'
  | 'academia.guardarImagem'
  | 'academia.copia'
  | 'academia.andamento'
  | 'academia.salvarTreino'
  | 'academia.apagarTreino'
  | 'academia.preferencias'
  | 'estudo.redacao'
  | 'estudo.leituras'
  | 'estudo.marcarLeitura'
  | 'estudo.datas'
  | 'hoje.testar'
  | 'corpo.painel'
  | 'corpo.dica'
  | 'corpo.perfil'
  | 'corpo.peso'
  | 'treinos.save'
  | 'treinos.importar'
  | 'treinos.delete'
  | 'treinos.marcar'
  | 'corrida.marcar'
  | 'corrida.delete'
  | 'memory.aceitar'
  | 'memory.recusar'
  | 'foco.start'
  | 'foco.stop'
  | 'system.saude.consertar'
  | 'storage.clean'
  | 'storage.open'
  | 'system.processes'
  | 'system.disks'
  | 'system.killProcess'
  | 'apps.list'
  | 'apps.running'
  | 'apps.open'
  | 'apps.close'
  | 'apps.icone'
  | 'clipboard.get'
  | 'clipboard.set'
  | 'power.control'
  | 'media.control'
  | 'volume.set'
  | 'volume.get'
  | 'window.list'
  | 'window.control'
  | 'screen.list'
  | 'screen.capture'
  | 'screen.screenshot'
  | 'input.ping'
  | 'input.move'
  | 'input.click'
  | 'input.doubleClick'
  | 'input.buttonDown'
  | 'input.buttonUp'
  | 'input.scroll'
  | 'input.type'
  | 'input.key'
  | 'input.combo'
  | 'input.hscroll'
  | 'memory.list'
  | 'memory.add'
  | 'memory.remove'
  | 'memory.edit'
  | 'episodios.list'
  | 'acompanhamento.abrir'
  | 'despejo.interpretar'
  | 'despejo.aplicar'
  | 'acompanhamento.dispensar'
  | 'episodios.delete'
  | 'episodios.clear'
  | 'memoria.anonimo.get'
  | 'memoria.anonimo.set'
  | 'reminders.list'
  | 'reminders.create'
  | 'reminders.cancel'
  | 'push.register'
  | 'push.unregister'
  | 'push.getPrefs'
  | 'push.setPrefs'
  | 'vision.ask'
  | 'vision.screen'
  | 'web.search'
  | 'spotify.status'
  | 'spotify.login'
  | 'spotify.logout'
  | 'spotify.nowPlaying'
  | 'spotify.command'
  | 'spotify.volume'
  | 'spotify.seek'
  | 'spotify.playSearch'
  | 'spotify.shuffle'
  | 'spotify.repeat'
  | 'notif.chave'
  | 'notif.respondida'
  | 'notif.resumo'
  | 'notif.apagar'
  | 'gostos.get'
  | 'gostos.artistas'
  | 'gostos.buscar'
  | 'gostos.musicas'
  | 'gostos.marcar'
  | 'gostos.sugestoes'
  | 'gostos.previa'
  | 'musica.tocar'
  | 'musica.passar'
  | 'musica.fila'
  | 'musica.playlist'
  | 'musica.playlists'
  | 'musica.tocarPlaylist'
  | 'chat.list'
  | 'chat.get'
  | 'chat.save'
  | 'chat.favorite'
  | 'chat.delete'
  // 🔴 LÁPIDE NO SENTIDO PC → CELULAR. O `chat.list` passou a devolver também os ids que
  // o PC apagou; o `ackDeleted` é o celular confirmando que apagou a cópia dele, e é só
  // depois dele que o PC solta o registro. Sem esse par, apagar no PC não se propagava:
  // o passo de `chat.save` reempurrava a conversa e ela voltava viva.
  | 'chat.ackDeleted'
  | 'chat.rename'
  // Conversas do lado PC (a Caixa). Entraram junto com as sessoes do mailbox: ate aqui
  // a Caixa era UMA thread infinita, e o §16 registrava a falta do DELETE como C15.
  | 'mailbox.sessions.list'
  | 'mailbox.sessions.create'
  | 'mailbox.sessions.rename'
  | 'mailbox.sessions.favorite'
  | 'mailbox.sessions.open'
  | 'mailbox.sessions.save'
  | 'mailbox.sessions.delete'
  | 'mailbox.sessions.ackDeleted'
  | 'mailbox.messages.delete'
  | 'pairing.endpoints'
  | 'pc.estado'
  // Entraram na fase 3. Os quatro de preset existem porque o `presetsStore` do desktop
  // nunca tinha sido exposto: até aqui a tela de presets montava "executa o preset X" e
  // mandava para o LLM, que é lento e pode errar num comando já conhecido.
  | 'presets.list'
  | 'presets.run'
  | 'presets.save'
  | 'presets.delete'
  | 'suggestions.list'
  | 'inicio.agora'
  | 'weather.now'
  | 'clima.lugares'
  | 'clima.lugares.guardar'
  | 'rotinas.list'
  | 'rotinas.save'
  | 'rotinas.delete'
  | 'rotinas.toggle'
  | 'rotinas.run'
  | 'padroes.listar'
  | 'tls.info'
  | 'ponte.info'
  | 'mesa.estado'
  | 'midia.comando'
  | 'midia.pular'
  | 'saida.listar'
  | 'saida.usar'
  | 'microfone.mudo'
  | 'mesa.atalhos'
  | 'mesa.atalhos.salvar'
  | 'mesa.por'
  | 'mesa.abrir'
  | 'midia.telaCheia'
  | 'aparelho.adotar'
  | 'telas.salvas.listar'
  | 'telas.salvas.obter'
  | 'telas.salvas.salvar'
  | 'telas.salvas.estado'
  | 'telas.salvas.apagar'
  | 'telas.salvas.mandar'
  | 'padroes.aceitar'
  | 'padroes.silenciar'
  | 'notify.pending'
  | 'notify.history'
  | 'notify.ack'
  | 'chat.starters'
  // Fase 20 (contrato): existiam no PC sem tipo aqui. O teste `contrato.test.ts` cobra.
  | 'agenda.status'
  | 'agenda.dia'
  | 'system.avisos'
  // 25/12: Jogos.
  | 'jogos.abrir'
  | 'jogos.abrirPasta'
  | 'mare.estado'
  | 'mare.abrir'
  | 'mare.fechar'
  | 'jogos.buscar'
  | 'jogos.capa'
  | 'jogos.confirmarAchado'
  | 'jogos.desejar'
  | 'jogos.estado'
  | 'jogos.jogarComLume'
  | 'jogos.marcar'
  | 'jogos.ofertas'
  | 'jogos.placarDoLume'
  | 'jogos.tirarDesejo'
  | 'lume.pedir'
  | 'lume.estado'
  | 'lume.ouvir'
  | 'lume.parar'
  | 'lume.recado'
  | 'lume.responder'
  | 'lume.provas'
  | 'voz.medir'
  | 'lume.ajustes'
  | 'lume.caminhos'
  | 'lume.sugestoes'
  | 'lume.dados'
  | 'lume.tarefas'
  | 'lume.celular'
  | 'lume.tela'
  | 'lume.tocar'
  | 'lume.olhar'
  | 'lume.vigia'
  | 'chat.search'
  | 'comandos.save'
  | 'comandos.delete'
  | 'foco.lista'
  | 'listas.clearDone'
  | 'listas.delete'
  // Fase 20: modos da Ely e cartões de revisão.
  | 'modos.list'
  | 'modos.get'
  | 'tema.junto'
  | 'tema.junto.set'
  | 'modos.set'
  | 'modos.save'
  | 'modos.delete'
  | 'cartoes.list'
  | 'cartoes.responder'
  | 'cartoes.criar'
  | 'cartoes.delete'
  | 'pomodoro.get'
  | 'pomodoro.start'
  | 'pomodoro.stop'
  | 'pomodoro.skip'
  | 'estudo.planejar';

export type RepeatState = 'off' | 'track' | 'context';

export type NowPlaying = {
  isPlaying: boolean;
  track: string;
  artist: string;
  album: string;
  albumArt: string | null;
  /** 01/12 (PC 2.71.0+): a cor que manda na capa, #RRGGBB. */
  cor?: string | null;
  /** 09/12 (PC 2.75.0+): até 4 cores da capa, da mais forte para a mais fraca. */
  cores?: string[] | null;
  progressMs: number;
  durationMs: number;
  device: string | null;
  /** Volume do dispositivo, 0-100. Null quando o dispositivo não expõe controle. */
  volumePercent: number | null;
  shuffle: boolean;
  repeat: RepeatState;
};

export type MemoryFact = { id: string; text: string; createdAt: number };
/** Uma conversa que a Ely lembra (bloco 190): resumo curto, assuntos e o que ficou pendente. */
/** Bloco 194: um item do despejo (a prévia que a Ely separou). */
export type ItemDespejo = { id: string; tipo: 'tarefa' | 'lista' | 'nota'; texto: string; lista?: string; quando?: string | null; semHora?: boolean; rotulo?: string | null };
export type Episodio = { id: string; em: number; resumo: string; assuntos: string[]; pendencias: string[]; perguntado?: boolean };

/** Uma rotina do PC (elysium/src/services/rotinas.ts, bloco 68). */
/** Uma janela aberta no PC (`window.list`, bloco 87). */
export type Janela = {
  hwnd: string;
  pid: number;
  processo: string;
  titulo: string;
  minimizada: boolean;
  maximizada: boolean;
  emFoco: boolean;
};

export type Rotina = {
  id: string;
  nome: string;
  texto: string;
  /** "HH:MM" local do PC. */
  hora: string;
  /** 0 = domingo … 6 = sábado; vazio = todos os dias. */
  dias: number[];
  entregar: ('pc' | 'celular')[];
  falar: boolean;
  ativa: boolean;
  criadaEm: number;
  ultimaExecucao?: number;
  ultimoResultado?: string;
  /** Próximo disparo em epoch ms, calculado pelo PC. `null` em rotina por evento. */
  proxima: number | null;
  /** Gatilho por evento (bloco 79). Ausente = por hora. */
  gatilho?: { tipo: 'hora' } | { tipo: 'evento'; evento: string; app?: string; minutos?: number; limite?: number; cada?: number };
  /** Condição em português avaliada pelo cérebro antes de rodar. */
  condicao?: string;
  /** "às 07:30" ou "quando o Chrome abrir" — pronto para a tela. */
  quando?: string;
};

/** Uma entrega da fila do PC para este celular (rotina executada, lembrete disparado). */
/** 23/11: gostos e sugestões de música (a conta é do PC, gostos.ts). */
export type MomentoMusical = 'geral' | 'foco' | 'treino' | 'noite';
export type MusicaSugerida = { id: number; titulo: string; artista: string; capa: string | null; motivo: string };
export type EstadoDosGostos = {
  estilos: { id: string; nome: string; valor: 1 | -1 | 0 | null }[];
  gosta: string[];
  naoGosta: string[];
  respostas: Record<string, 1 | -1 | 0>;
  /** O que a Ely aprendeu pela conversa (PC 2.59+). */
  aprendidos?: { tipo: 'artista' | 'musica'; nome: string; artista?: string; id?: number; valor: 1 | -1 }[];
  pronto: boolean;
};

export type Entrega = {
  id: string;
  tipo: 'rotina' | 'lembrete' | 'aviso';
  titulo: string;
  corpo: string;
  em: number;
  entregueEm?: number;
  ref?: string;
};

export type Reminder = {
  id: string;
  text: string;
  dueAt: number;
  kind: 'once' | 'weekly';
  weekday?: number;
  createdAt: number;
  firedAt?: number;
};

export type PushCategory = 'reminder' | 'anomaly' | 'mailbox' | 'pc';

export type PushPrefs = {
  muted: PushCategory[];
  quietFrom: number;
  quietTo: number;
  deviceCount: number;
};

export type MouseButton = 'left' | 'right' | 'middle';

export type ScreenInfo = {
  id: string;
  name: string;
  width: number;
  height: number;
  isPrimary: boolean;
};

export type CapturedFrame = {
  /** JPEG em base64, sem o prefixo data:. */
  base64: string;
  width: number;
  height: number;
  capturedAt: number;
  sourceId: string;
  sourceName: string;
};

export type PowerOperation = 'shutdown' | 'restart' | 'sleep' | 'lock' | 'cancel';
export type MediaOperation = 'play' | 'pause' | 'skip' | 'previous' | 'volume_up' | 'volume_down';

export type ProcessEntry = {
  name: string;
  pid: number;
  cpu: number;
  ramMB: number;
  isSystem: boolean;
  /** 09/12 (PC 2.75.0+): o nome de gente ("Antivírus do Windows (Defender)") e a descrição do executável. */
  app?: string;
  descricao?: string;
};

export type DiskEntry = {
  name: string;
  freeGB: number;
  totalGB: number;
  usedPct: number;
};

export type AppEntry = { key: string; command: string };
/** 09/12 (PC 2.75.0+): programa instalado de verdade (o que o Menu Iniciar mostra). */
export type AppInstalado = { nome: string; appId: string; exe?: string };
/** Processo com janela principal — o que "aberto" significa para quem olha a tela. */
export type RunningApp = { name: string; pid: number; title: string };

export type PresetEntry = {
  name: string;
  description: string;
  icon?: string;
  /** Quantidade de ações, não as ações em si — a lista não precisa delas. */
  actions: number;
};

/** Uma bolha da tela Início. O desktop sorteia; os dois lados recebem as mesmas. */
export type Sugestao = {
  texto: string;
  /** Nome de ícone do Feather. */
  icone: string;
  detalhe?: string;
  peso: number;
  acao?: {
    metodo?: string;
    params?: Record<string, unknown>;
    aviso?: string;
    /** Em vez de executar, leva para uma tela. */
    aba?: string;
    /** Com `aba: 'chat'`, a conversa a abrir. */
    conversa?: string;
  };
};

export type { Clima } from './tempo';

/** Uma versão publicada como release no GitHub e guardada pelo PC (bloco 95). */
export type PacoteAtualizacao = {
  versao: string;
  notas: string;
  publicadaEm: string;
  tamanho: number;
  pronto: boolean;
  progresso: number;
  /** PC novo manda o versionCode do APK (07/10); o antigo só nas notas. */
  versionCode?: number;
};

/** O que ocupa o disco do PC (fase 12). */
export type Armazenamento = {
  discos: DiskEntry[];
  downloads: number;
  temp: number;
  lixeira: number;
  grandes: { nome: string; bytes: number; em: number }[];
  medidoEm: number;
};

/** Um item do card "Saúde do ELYSIUM" (fase 12). */
/** 23/12: uma linha da tela Conexões. "ajuste" só se resolve no PC. */
export type Conexao = {
  id: string;
  titulo: string;
  estado: 'ok' | 'parado' | 'desligado';
  detalhe: string;
  desde?: number;
  resolver?: { rotulo: string; tipo: 'ajuste' | 'consertar' | 'rpc'; valor: string };
};

export type ItemSaude = {
  id: string;
  titulo: string;
  nivel: 'ok' | 'aviso' | 'erro';
  detalhe: string;
  conserto?: { rotulo: string; tipo: 'consertar' | 'painel' | 'rpc'; valor: string };
};

/** Modo foco do PC (fase 12). */
/** Listas que o PC e o celular dividem (bloco 135). */
export type Lista = { id: string; nome: string; atualizadaEm: number; itens: { id: string; texto: string; feito: boolean; em: number }[] };
/** Timer com nome que roda no PC (bloco 136). */
export type TimerPc = { id: string; nome: string; criadoEm: number; fimEm: number; duracaoMs: number };

/** Jeito de responder (bloco 134), guardado na config do PC. */
export type Perfil = { estiloResposta: 'direto' | 'equilibrado' | 'detalhado'; instrucoesPessoais: string; /** Fase 16: como a Ely chama o dono ("chefe"). PC antigo não manda. */ tratamento?: string;
  /** 22/10: respostas rápidas e telas interativas. PC anterior à 2.15 não manda. */
  respostasRapidas?: boolean; respostasProntas?: string[]; respostasInterativas?: 'nunca' | 'pedir' | 'perguntar' | 'priorizar';
  /** 05/11: modo sem censura (conversa no modelo do PC). PC anterior à 2.41 não manda. */
  semCensura?: boolean;
  /** 05/11: sem censura total — nada vai para o Gemini. */
  semCensuraSoLocal?: boolean };

/** Hábito com as contas do PC (fase 16). `mapa`: 30 dias, true feito, false não, null não vale. */
export type Habito = {
  id: string; nome: string; icone: string; dias: number[]; horaLembrete?: string; marcados: string[];
  feitoHoje: boolean; valeHoje: boolean; sequencia: number; recorde: number; taxa: number; mapa: (boolean | null)[];
  /** Fase 18 (PC 2.3+): força 0–100, folgas por semana e se hoje está congelado. */
  forca?: number; folgasPorSemana?: number; pausadoHoje?: boolean;
};
export type Meta = { id: string; titulo: string; alvo: number; unidade: string; progresso: number; prazo?: string; criadaEm: number; concluidaEm?: number };

/** Tarefa da lista (fase 17): os lembretes viram afazeres, com ressalva ao concluir. */
export type Tarefa = {
  id: string; texto: string; prazo?: number; lembreteIds?: string[]; feita: boolean; feitaEm?: number; ressalva?: string; criadaEm: number; origem: 'manual' | 'lembrete';
  /** Fase 18 (PC 2.3+): compromisso sem hora ("dia todo"), estrela e repetição. */
  semHora?: boolean; prioridade?: 'alta'; repete?: 'diaria' | 'semanal';
};

/** 01/12: um plano (services/planos.ts no PC). */
export type ItemPlano = { id: string; titulo: string; feito: boolean; feitoEm?: number; resumo?: string; campos?: Record<string, string>; link?: string; prazo?: number; /** 14/12: seção (modelo secoes), preço em R$ e a faixa pesquisada. */ secao?: string; preco?: number; precoEstimado?: string };
/** 14/12: como o plano se desenha. */
export type ModeloPlano = 'fichas' | 'secoes' | 'checklist' | 'etapas';
export type Plano = {
  id: string; titulo: string; tipo: 'filmes' | 'series' | 'livros' | 'compras' | 'estudo' | 'trabalho' | 'evento' | 'geral'; emoji: string;
  descricao?: string; itens: ItemPlano[]; prazo?: number; lembrete?: { hora: string; dias: number[] }; criadoEm: number; atualizadoEm: number; arquivado?: boolean;
  /** A pesquisa estava sem cota: as fichas chegam depois. */
  pendente?: { pedido: string };
  /** 14/12: sem campo = fichas (os planos antigos). */
  modelo?: ModeloPlano;
  /** 14/12: preços esperando a pesquisa. */
  precosPendentes?: number;
  /** 14/12: criado no celular sem o PC; sobe quando ele voltar. */
  local?: boolean;
};
/** 01/12: "o que a Ely notou" (services/presenca.ts no PC). */
export type Notado = { id: string; tipo: 'mensagem' | 'plano' | 'pc' | 'retomar'; titulo: string; texto: string; em: number; acao?: { rotulo: string; pedido: string } };

/** O briefing do dia (`hoje.painel`, fase 16). */
export type PainelHoje = {
  saudacao: string; frase: string; data: string;
  /** Fase 19 (bloco 191): "A Ely quer saber". PC antigo não manda. */
  acompanhamentos?: { id: string; pergunta: string; em: number }[];
  clima: { cidade: string; temperatura: number; max: number; min: number; descricao: string; icone: string; chuvaHoje: boolean } | null;
  lembretes: { id: string; texto: string; em: number }[];
  /** Fase 17. PC antigo não manda. */
  tarefas?: Tarefa[];
  timers: { id: string; nome: string; fimEm: number }[];
  listas: { id: string; nome: string; pendentes: number; itens: string[] }[];
  habitos: Habito[]; metas: Meta[];
  proximaRotina: { nome: string; em: number } | null;
  alertas: { titulo: string; detalhe: string; nivel: string }[];
  geradoEm: number;
  // Fase 18 (PC 2.2+). PC antigo não manda — tudo opcional.
  rotinasHoje?: { id: string; nome: string; em: number }[];
  rotinasRodaram?: { id: string; nome: string; em: number; ok: boolean; resultado: string }[];
  /** 31/10 (PC 2.32+): "O que a Ely fez hoje", da mais nova para a mais velha. */
  atividade?: { em: number; texto: string }[];
  elysium?: { versao: string; novidades: string[]; paraTestar: { item: string; feito: boolean }[]; atualizacaoPronta: string | null };
  ideia?: string | null;
  /** Fase 18: "Meu amanhã" (depois das 18h) e as seções escondidas pelo dono. */
  amanha?: { tarefas: Tarefa[]; clima: { max: number; min: number; icone: string } | null } | null;
  ocultos?: string[];
  /** Fase 23 (lido no celular desde 20/10): novidades do dia (IA, cinema, em alta). `null` = buscando/sem rede. */
  novidades?: { tema: string; topicos: string[] }[] | null;
  /** 20/12 (PC 2.87+): o plano ETEC (os prazos saem da cópia dos planos) e os blocos do estudo do dia. */
  paraHoje?: { etec: { plano: string } | null; estudo: { id: string; titulo: string; detalhe: string; feito: boolean }[]; /** 20/12 (PC 2.88+): o treino da vez. */ treino?: { id: string; nome: string; exercicios: number; feito: boolean; sessao?: { inicio: number; descansoAte?: number; descansoDe?: string } | null } | null; /** 26/12: o último jogo, para o fim do dia montado. */ jogo?: string | null };
  /** 26/12: o dia montado em um toque; null = ainda não montou hoje. PC antigo não manda. */
  meuDia?: MeuDia | null;
};

export type Revisao = {
  texto: string; concluidas: string[]; atrasadas: string[];
  habitos: { nome: string; feitos: number; dias: number; forca: number }[];
  metas: { titulo: string; progresso: number; alvo: number }[];
  treinos: number; corridas: number;
};

/** Treino, nutrição e corrida (fase 18). Dados pessoais: moram no PC. */
export type Exercicio = { nome: string; tipo: 'composto' | 'isolador'; aquecimento: number; series: number; reps: string; carga?: string; obs?: string; descanso?: number; /** 26/12: em dupla com o seguinte. */ dupla?: boolean };
export type Treino = { id: string; nome: string; exercicios: Exercicio[]; ordem: number };
/** 20/12 (Fase 4): uma linha da academia ("supino 4×10 com 40"). */
export type RegistroAcademia = { id: string; data: string; treinoId?: string; exercicio: string; series: number; reps: number; kg?: number; em: number };
export type EstadoAcademia = {
  vez: { treino: Treino; feitoHoje: boolean; proximo: string | null } | null;
  exercicios: (Exercicio & {
    ultimo: RegistroAcademia | null; recorde: number | null; hoje: RegistroAcademia[];
    /** 20/12 (PC 2.89+): descanso (s), carga sugerida e a carga de cada dia (gráfico). */
    descansoS?: number; sugestao?: number | null; historico?: { data: string; kg: number; reps: number }[];
    /** 20/12 (PC 2.90+): como fazer — passos, músculos e o mapa do corpo (SVG); a imagem vem por `academia.imagem`. */
    guia?: GuiaExercicio | null;
  })[];
  hoje: RegistroAcademia[];
  treinos: { id: string; nome: string; exercicios: number }[];
  treinosNoMes: number;
  /** 20/12 (PC 2.89+): o treino em andamento. */
  sessao?: SessaoAcademia | null;
  temFichaAnterior?: boolean;
};
export type GuiaExercicio = { id: string; nome: string; passos: string[]; primarios: string[]; secundarios: string[]; mapa: string };
export type SessaoAcademia = { treinoId: string; nome: string; inicio: number; descansoAte?: number; descansoDe?: string };
/** 21/12: a série do treino do celular (aquecimento fica fora de recorde e volume). */
export type TipoSerie = 'aquecimento' | 'normal' | 'falha' | 'drop';
export type SerieFeita = { tipo?: TipoSerie; kg?: number; reps: number };
/** 21/12: o treino feito no celular (e o do histórico, que dá para editar e apagar). */
export type TreinoFeito = { id: string; treinoId?: string; nome: string; inicio: number; fim: number; exercicios: { nome: string; nota?: string; series: SerieFeita[] }[] };
export type TreinoDoHistorico = TreinoFeito & { series: number; volume: number };
/** 21/12: tudo que a Academia do celular precisa sem o PC. */
export type CopiaAcademia = {
  treinos: Treino[];
  vez: string | null;
  treinosNoMes: number;
  temFichaAnterior: boolean;
  exercicios: Record<string, { anterior: SerieFeita[]; recorde: number | null; sugestao: number | null; descansoS: number; guia: GuiaExercicio | null }>;
  historico: TreinoDoHistorico[];
  em: number;
  /** 21/12 (PC 2.98+): o catálogo inteiro e o que é da academia dele. */
  biblioteca?: import('./academiaExtras').ExercicioDaBiblioteca[];
  preferencias?: import('./academiaExtras').PreferenciasAcademia;
};
export type ResumoDoTreino = { treino: string; minutos: number; series: number; volume: number; exercicios: number; recordes: { exercicio: string; kg: number }[]; volumeAntes: number | null };
export type PerfilCorpo = {
  sexo?: 'masculino' | 'feminino'; idade?: number; alturaCm?: number; pesoKg?: number;
  atividade: 'sedentario' | 'leve' | 'moderado' | 'ativo' | 'muito';
  objetivo: 'ganhar' | 'manter' | 'perder'; foco?: string; ajusteKcal: number;
};
export type Corrida = { id: string; data: string; minutos: number; km?: number; doPlano: boolean };
export type PainelCorpo = {
  treinoHoje: { treino: Treino; feitoHoje: boolean; proximo: string | null } | null;
  treinos: Treino[];
  treinosNoMes: number;
  perfil: PerfilCorpo;
  faltaPerfil: string[];
  meta: { kcal: number; gasto: number; corrida: number; proteinaG: number; gorduraG: number; carboG: number } | null;
  corrida: { semana: number; sessao: number; texto: string; minutos: number; concluido: boolean; feitaHoje: boolean; ultimas: Corrida[] };
  pesos: { data: string; kg: number }[];
  sugestao: string | null;
};

export type EstadoFoco = {
  ativo: boolean;
  ate?: number;
  minutos?: number;
  apps: string[];
  fechar: boolean;
  distracoes: number;
  listaPadrao?: string[];
};

export type RpcResults = {
  'planos.listar': { planos: Plano[] };
  'planos.marcar': { plano: Plano };
  'planos.mover': { plano: Plano };
  'planos.removerItem': { plano: Plano };
  'planos.editar': { plano: Plano };
  'planos.editarItem': { plano: Plano };
  /** 16/12: item posto à mão (o "+ Adicionar" do plano, com ou sem internet). */
  'planos.adicionarItem': { plano: Plano };
  'planos.apagar': { ok: boolean };
  'planos.criar': { mensagem: string; planos: Plano[] };
  /** 21/12: a Ely puxar conversa — quantas por dia, sobre o quê, gostei / não gostei. */
  'iniciativas.get': { controle: ControleDosAvisos };
  'iniciativas.salvar': { controle: ControleDosAvisos };
  'iniciativas.opinar': { fala: string; controle: ControleDosAvisos };
  'presenca.agora': { notados: Notado[] };
  'presenca.dispensar': { ok: boolean };
  'system.telemetry': Record<string, unknown>;
  /** Bloco 97: o mesmo "copiar diagnóstico" dos Ajustes do PC, sem chave nem token. */
  'system.diagnostico': { texto: string };
  'update.install': { ok: boolean; mensagem: string };
  'storage.info': Armazenamento;
  'system.saude': { itens: ItemSaude[] };
  /** 23/12: tudo de fora de que a Ely depende. */
  'system.conexoes': { itens: Conexao[] };
  'system.conexoes.abrir': { message: string };
  /** 14/11: a bolota do PC marca na tela dele ("circula o YouTube no PC"). */
  'bolota.marcar': { marcou: number; fala: string };
  'foco.status': EstadoFoco;
  'diag.registrar': { registradas: number };
  'resumo.dia': { texto: string };
  'perfil.get': Perfil;
  'listas.list': { listas: Lista[] };
  'comandos.list': { comandos: { id: string; nome: string; instrucao: string; fabrica?: boolean }[] };
  'comandos.run': { comando: { id: string; nome: string }; resultado: string };
  'link.resumir': { resumo: string };
  'listas.add': { lista: Lista; adicionados: string[]; repetidos: string[] };
  'listas.toggle': { lista: Lista };
  'listas.remove': { lista: Lista };
  'timers.list': { timers: TimerPc[]; agora: number };
  'timers.start': { timer: TimerPc };
  'timers.cancel': { timer: TimerPc };
  'perfil.set': Perfil;
  /** 22/10: modelos da Groq (bancada das telas). */
  'groq.modelos': { modelos: string[] };
  /** 10/12: as chaves para a Ely do celular sem o PC (só depois do OK nos Ajustes do PC). */
  'celular.chaves': { chaves: Record<string, string> };
  /** 10/12: os provedores do PC — uso do dia, quem está fora e o ranking medido. */
  'cerebro.status': { usos: Record<string, { ok: number; falhas: number }>; fora: { modelo: string; motivo: string; ate: number }[]; ranking: Record<string, { ms: number | null; ferramentas?: boolean }> };
  'cerebro.bancada': { nota: number; perguntas: number; falhas: number; msMediana: number | null; itens: unknown[] };
  'cerebro.medir': { medidas: { elo: string; ms: number | null; ferramentas: boolean; erro?: string }[] };
  /** 10/12: bancada do Gemini Live no PC. */
  'aoVivo.instrucoes': { sistema: string; ferramentas: { name: string; description: string; parameters?: object }[] };
  'aoVivo.avisos': { ate: number; textos: string[] };
  'aoVivo.ferramenta': { resultado: string; pergunta?: boolean; abrir?: unknown };
  'aoVivo.resposta': { resultado: string | null };
  'aoVivo.testar': { ok: boolean; modelo?: string; msSetup?: number; msPrimeiroAudio?: number; transcricao?: string; erro?: string };
  /** 22/10: gera uma tela inteligente sob pedido (bancada; o chat usa o frame `ui` do stream). */
  'ui.gerar': { tela: { programa: string; tentativas: number; ms: number; provedor: string; modelo: string | null; declaracoes: number } | null; registro: unknown[] };
  /** 12/11: os Ajustes do PC (esquema + valores) e a gravação de um campo. */
  'pc.ajustes': { grupos: GrupoAjustesPc[] };
  'pc.ajustes.set': { grupos: GrupoAjustesPc[] };
  'hoje.painel': PainelHoje;
  'hoje.guardarDia': { meuDia: MeuDia | null };
  'habitos.list': { habitos: Habito[]; metas: Meta[] };
  'habitos.save': { habito: Habito };
  'habitos.marcar': { habito: Habito };
  'habitos.delete': { ok: boolean };
  'habitos.pausar': { habito: Habito };
  'metas.save': { meta: Meta };
  'metas.progresso': { meta: Meta };
  'metas.delete': { ok: boolean };
  'tarefas.list': { tarefas: Tarefa[] };
  'tarefas.criar': { tarefas: Tarefa[]; mensagem: string; tarefa?: Tarefa };
  'tarefas.concluir': { tarefa: Tarefa; tarefas: Tarefa[]; proxima?: Tarefa };
  'tarefas.reabrir': { tarefa: Tarefa; tarefas: Tarefa[] };
  'tarefas.delete': { ok: boolean; tarefas: Tarefa[] };
  'tarefas.editar': { tarefa: Tarefa; tarefas: Tarefa[] };
  'tarefas.adiar': { tarefa: Tarefa; tarefas: Tarefa[]; mensagem: string };
  'tarefas.reagendarAtrasadas': { reagendadas: number; tarefas: Tarefa[] };
  /** 21/12: os documentos feitos em segundo plano (lidos por `lerTrabalhos`). */
  'tarefas.fundo': { tarefas: unknown[] };
  'tarefas.fundo.parar': { ok: boolean; tarefas: unknown[] };
  'tarefas.fundo.arquivo': { message?: string };
  'tarefas.interpretar': { texto: string; quando: string | null; semHora?: boolean; passou?: boolean; vespera?: boolean; rotulo?: string | null };
  'hoje.ideia': { ideia: string };
  'hoje.ocultar': { ocultos: string[] };
  'hoje.revisao': Revisao;
  'escola.status': EscolaStatus;
  'escola.atualizar': { classroom: { novas: number; planoId: string } | null; nsa: { lidoEm: number } | null; erroClassroom: string | null; erroNsa: string | null };
  'escola.entrarNsa': { ok: boolean; mensagem: string };
  'escola.sairNsa': { ok: boolean };
  'escola.enderecoNsa': { endereco: string };
  'estudo.status': EstudoStatus;
  'estudo.copia': CopiaEstudo;
  'estudo.registrar': { ok: number; n: number; repetida: boolean };
  'estudo.outraExplicacao': { texto: string };
  'estudo.edital': { materias: EstudoMateria[] };
  'estudo.questoes': { sessao: string; tipo: TipoSessaoEstudo; prova: ProvaEstudo; questoes: QuestaoEstudo[] };
  'estudo.responder': { ok: number; n: number; porMateria: { materia: string; ok: number; n: number }[]; errados: string[] };
  'estudo.apostila': { texto: string };
  'estudo.videos': { videos: { titulo: string; canal: string; url: string }[]; busca: string };
  'estudo.marcar': EstudoStatus;
  'estudo.redacao': CorrecaoRedacao;
  'estudo.leituras': EstudoStatus;
  'estudo.marcarLeitura': EstudoStatus;
  'estudo.datas': EstudoStatus;
  'hoje.testar': { feitos: string[] };
  'corpo.painel': PainelCorpo;
  'corpo.dica': { dica: { texto: string; em: number } };
  'corpo.perfil': { perfil: PerfilCorpo };
  'corpo.peso': { perfil: PerfilCorpo };
  'treinos.save': { treino: Treino };
  'treinos.importar': { treinos: Treino[] };
  'treinos.delete': { ok: boolean };
  'treinos.marcar': { treino: Treino | null; painel: PainelCorpo; ignorado?: boolean };
  'academia.estado': EstadoAcademia;
  'academia.registrar': { registros: RegistroAcademia[]; recordes: { exercicio: string; kg: number; antes: number }[]; marcou?: string; frase: string; estado: EstadoAcademia };
  'academia.apagar': EstadoAcademia;
  'academia.ficha': { treinos: { nome: string; exercicios: Exercicio[] }[] };
  'academia.salvarFicha': EstadoAcademia;
  'academia.iniciar': EstadoAcademia;
  'academia.terminar': { resumo: ResumoDoTreino | null; frase: string | null; estado: EstadoAcademia };
  'academia.cancelar': EstadoAcademia;
  'academia.descanso': EstadoAcademia;
  'academia.serie': { registros: RegistroAcademia[]; recordes: { exercicio: string; kg: number; antes: number }[]; frase: string; estado: EstadoAcademia };
  'academia.editar': { frase: string; estado: EstadoAcademia };
  'academia.voltarFicha': EstadoAcademia;
  'academia.importar': { registros: number; treinos: number; estado: EstadoAcademia };
  'academia.imagem': { mime: string; base64: string } | null;
  'academia.guardarImagem': { ok: true };
  'academia.copia': CopiaAcademia;
  'academia.andamento': { andamento: import('./treinoAtivo').TreinoAtivo | null; encerrados: string[] };
  'academia.salvarTreino': { resumo: ResumoDoTreino; frase: string; copia: CopiaAcademia };
  'academia.apagarTreino': { ok: boolean; copia: CopiaAcademia };
  'academia.preferencias': { preferencias: import('./academiaExtras').PreferenciasAcademia };
  'corrida.marcar': { corrida: Corrida; painel: PainelCorpo };
  'corrida.delete': { ok: boolean; painel: PainelCorpo };
  'memory.sugestoes': { sugestoes: { id: string; text: string; createdAt: number }[] };
  'memory.aceitar': { fact: MemoryFact };
  'memory.recusar': { recusada: boolean };
  // Fase 19 (bloco 190): as conversas que a Ely lembra e o modo anônimo.
  'episodios.list': { episodios: Episodio[] };
  'acompanhamento.abrir': { pergunta: string };
  'despejo.interpretar': { itens: ItemDespejo[] };
  'despejo.aplicar': { criados: number; falhas: string[]; mensagem: string };
  'acompanhamento.dispensar': { ok: boolean };
  'episodios.delete': { removed: boolean };
  'episodios.clear': { removidos: number };
  'memoria.anonimo.get': { anonimo: boolean };
  'memoria.anonimo.set': { anonimo: boolean };
  'foco.start': EstadoFoco;
  'foco.stop': EstadoFoco;
  'system.saude.consertar': { message: string };
  'storage.clean': { liberado: number; message: string };
  'storage.open': { ok: boolean; message: string };
  'update.status': {
    pc: string;
    verificadoEm: number | null;
    erro: string | null;
    /** PC sem token do GitHub: não consegue nem perguntar (07/10). PC antigo não manda. */
    semToken?: boolean;
    desktop: PacoteAtualizacao | null;
    celular: PacoteAtualizacao | null;
  };
  'system.processes': { processes: ProcessEntry[] };
  'system.disks': { disks: DiskEntry[] };
  'system.killProcess': { ok: true };
  'apps.list': { apps: AppEntry[]; instalados?: AppInstalado[] };
  'apps.running': { apps: RunningApp[] };
  'apps.open': { ok: true; message: string };
  'apps.close': { ok: true; message: string };
  'apps.icone': { png: string | null };
  'clipboard.get': { text: string };
  'clipboard.set': { ok: true; length: number };
  'power.control': { ok: true; message: string };
  'media.control': { ok: true; message: string };
  'volume.set': { ok: true; message: string };
  /** Bloco 87: janela por janela, com o hwnd que as ações usam. */
  'window.list': { janelas: Janela[] };
  'window.control': { ok: true; message: string };
  /** Bloco 86: o volume de verdade do PC (Core Audio), 0–100. */
  'volume.get': { nivel: number; mudo: boolean };
  'screen.list': { screens: ScreenInfo[] };
  'screen.capture': CapturedFrame;
  'screen.screenshot': { ok: true; message: string };
  'input.ping': { ok: true };
  'input.move': { ok: true };
  'input.click': { ok: true };
  'input.doubleClick': { ok: true };
  'input.buttonDown': { ok: true };
  'input.buttonUp': { ok: true };
  'input.scroll': { ok: true };
  'input.type': { ok: true };
  'input.key': { ok: true };
  'input.combo': { ok: true };
  'input.hscroll': { ok: true };
  'memory.list': { facts: MemoryFact[] };
  'memory.add': { fact: MemoryFact; created: boolean };
  'memory.remove': { removed: boolean };
  'memory.edit': { fact: MemoryFact };
  'reminders.list': { reminders: Reminder[] };
  'reminders.create': { reminder: Reminder };
  'reminders.cancel': { cancelled: boolean };
  'push.register': { added: boolean };
  'push.unregister': { removed: boolean };
  'push.getPrefs': PushPrefs;
  'push.setPrefs': PushPrefs;
  'vision.ask': { answer: string };
  'vision.screen': { answer: string };
  'web.search': { answer: string };
  'spotify.status': { connected: boolean };
  'spotify.login': { ok: true; message: string };
  'spotify.logout': { ok: true };
  'spotify.nowPlaying': { nowPlaying: NowPlaying | null };
  'spotify.command': { ok: true };
  'spotify.volume': { ok: true };
  'spotify.seek': { ok: true };
  'spotify.playSearch': { playing: { track: string; artist: string } };
  'spotify.shuffle': { ok: true };
  'spotify.repeat': { ok: true };
  'notif.chave': { id: string; chave: string };
  'notif.respondida': { ok: true };
  'notif.resumo': { texto: string };
  'notif.apagar': { ok: true };
  'gostos.get': EstadoDosGostos;
  'gostos.artistas': { artistas: { nome: string; foto: string | null }[] };
  'gostos.buscar': { artistas: { nome: string; foto: string | null }[] };
  'gostos.musicas': { musicas: MusicaSugerida[] };
  'gostos.marcar': { ok: true; pronto: boolean };
  'gostos.sugestoes': { pronto: boolean; momento: MomentoMusical; itens: MusicaSugerida[] };
  'gostos.previa': { url: string | null };
  'musica.tocar': { fala: string; abrir: unknown };
  'musica.passar': { fala: string; abrir: unknown };
  'musica.fila': { total: number };
  'musica.playlist': { nome: string; total: number };
  'musica.playlists': { conectado: boolean; playlists: { nome: string; uri: string; total: number; capa: string | null }[] };
  'musica.tocarPlaylist': { ok: boolean };
  /** `deleted`: ids apagados NO PC que este aparelho ainda precisa aplicar. */
  'chat.list': { sessions: SyncedChatSession[]; deleted?: string[] };
  'chat.get': { session: SyncedChatSession | null };
  'chat.save': { session: SyncedChatSession };
  'chat.favorite': { favorite: boolean | null };
  'chat.delete': { deleted: boolean };
  'chat.ackDeleted': { cleared: number };
  'chat.rename': { session: SyncedChatSession | null };
  'mailbox.sessions.list': { sessions: SyncedMailboxSession[]; deleted?: string[] };
  'mailbox.sessions.create': { session: SyncedMailboxSession };
  'mailbox.sessions.rename': { session: SyncedMailboxSession | null };
  'mailbox.sessions.favorite': { favorite: boolean | null };
  'mailbox.sessions.open': { ok: boolean };
  'mailbox.sessions.save': { session: SyncedMailboxSession };
  'mailbox.sessions.delete': { deleted: boolean };
  'mailbox.sessions.ackDeleted': { cleared: number };
  'mailbox.messages.delete': { deleted: boolean };
  'presets.list': { presets: PresetEntry[] };
  'presets.run': { ran: string | null; reply: string };
  'presets.save': { saved: string };
  'presets.delete': { deleted: string };
  'suggestions.list': { suggestions: Sugestao[] };
  'inicio.agora': { telaCheiaDesde: number | null };
  /** Perguntas de partida do chat, sorteadas no desktop — ver `perguntas.ts`. */
  'chat.starters': { starters: string[] };
  'agenda.status': { configurado: boolean; conectado: boolean; conta: string };
  'agenda.dia': { eventos: EventoAgenda[]; frase: string };
  'system.avisos': { avisos: string[] };
  'jogos.estado': RetratoJogos;
  'jogos.marcar': RetratoJogos;
  'jogos.confirmarAchado': RetratoJogos;
  'jogos.capa': CapaDoJogo | null;
  'jogos.abrir': { nome: string };
  'jogos.abrirPasta': { nome: string };
  'mare.estado': EstadoDoMare;
  'mare.abrir': EstadoDoMare;
  'mare.fechar': EstadoDoMare;
  'jogos.ofertas': OfertasDeJogos;
  'jogos.buscar': { jogos: JogoAchado[] };
  'jogos.desejar': { desejos: Desejo[] };
  'jogos.tirarDesejo': { desejos: Desejo[] };
  'jogos.jogarComLume': { pedido: string };
  'jogos.placarDoLume': { placares: Partial<Record<JogoDoLume, PlacarDoLume>> };
  'lume.pedir': { ok: true; lume?: boolean };
  'lume.ajustes': AjustesDoLume;
  'lume.caminhos': CaminhoDoLume[];
  /** Só o nativo usa (a bolota, com o app de baixo). */
  'lume.sugestoes': { app: string; pedidos: string[] };
  'lume.dados': DadosDoLume;
  'lume.tarefas': { id: string; nome: string }[];
  /** Quem chama é a parte nativa (TarefaNoCelular.kt): as ordens do PC para os apps daqui. */
  'lume.celular': unknown;
  'lume.tela': TelaDoPc;
  /** A tela do PC na conversa ao vivo; null = nada mudou. */
  'lume.olhar': { olhada: { jpg?: string; bloqueada?: boolean } | null };
  'lume.tocar': { fim: 'feito' | 'parado' | 'erro'; texto: string };
  'lume.vigia': { ok: boolean };
  'lume.estado': EstadoDoLume;
  'lume.ouvir': { texto: string };
  'lume.parar': { ok: true };
  'lume.recado': { ok: boolean };
  'lume.responder': { ok: boolean };
  'lume.provas': { rodando: boolean; feitas: { nome: string; ok: boolean }[] };
  'voz.medir': { voz: string; letras: number; primeiroMs: number | null; totalMs: number; falaMs: number };
  'chat.search': { achados: AchadoConversa[] };
  'comandos.save': { comando: ComandoIa };
  'comandos.delete': { ok: boolean };
  'foco.lista': { apps: string[] };
  'listas.clearDone': { removidos: number };
  'listas.delete': { ok: boolean };
  'modos.list': { modos: ModoDaLista[]; ativo: ModoAtivo | null };
  'modos.get': { ativo: ModoAtivo | null };
  /** PC 2.119+: o mesmo visual nos dois; conferido por `lerTemaDoPc`. */
  'tema.junto': unknown;
  'tema.junto.set': unknown;
  'modos.set': { ativo: ModoAtivo | null };
  'modos.save': { modo: ModoDaLista };
  'modos.delete': { ok: boolean };
  'cartoes.list': { cartoes: Cartao[]; vencidos: string[] };
  'cartoes.responder': { cartao: Cartao; restantes: number };
  'cartoes.criar': { cartao: Cartao };
  'cartoes.delete': { ok: boolean };
  'pomodoro.get': EstadoPomodoro;
  'pomodoro.start': EstadoPomodoro;
  'pomodoro.stop': EstadoPomodoro;
  'pomodoro.skip': EstadoPomodoro;
  'estudo.planejar': { itens: ItemDespejo[]; prova: { texto: string; dia: string } | null; resumo: string };
  /** `null` quando não há cidade configurada ou a consulta falhou — ver `clima.ts`. */
  'weather.now': Clima | null;
  /** 22/12 (PC 2.99.3+): o lugar do clima e os salvos, os mesmos nos dois. */
  'clima.lugares': { atual: Lugar | null; salvos: Lugar[] };
  'clima.lugares.guardar': { atual: Lugar | null; salvos: Lugar[] };
  'rotinas.list': { rotinas: Rotina[]; eventos?: { id: string; rotulo: string }[] };
  'rotinas.save': { rotina: Rotina };
  'rotinas.delete': { deleted: boolean };
  'rotinas.toggle': { rotina: Rotina };
  'rotinas.run': { resultado: string };
  /** 31/10: rotinas aprendidas (o mesmo pedido quase todo dia na mesma hora). */
  'padroes.listar': { padroes: { chave: string; pedido: string; hora: string; dias: number; texto: string }[] };
  'padroes.aceitar': { rotina: Rotina };
  /** 31/10: porta TLS e impressão do certificado, assinadas com o token. null = PC sem TLS. */
  'ponte.info': { ponte: unknown };
  'mesa.estado': { estado: unknown };
  'midia.comando': { ok: boolean };
  'midia.pular': { ok: boolean };
  'saida.listar': { saidas: { id: string; nome: string; padrao: boolean }[] };
  'saida.usar': { ok: boolean };
  'microfone.mudo': { ok: boolean };
  'mesa.atalhos': { atalhos: import('./mesa').Atalho[]; padrao: import('./mesa').Atalho[] };
  'mesa.atalhos.salvar': { atalhos: import('./mesa').Atalho[] };
  'mesa.por': { fala: string };
  'mesa.abrir': { fala: string };
  'midia.telaCheia': { ok: boolean };
  'aparelho.adotar': { id: string; proprio: boolean };
  'tls.info': { tls: { porta: number; sha256: string; assinatura: string } | null };
  /** 31/10: telas salvas no PC (com o estado). */
  'telas.salvas.listar': { telas: { id: string; titulo: string; em: number }[] };
  'telas.salvas.obter': { tela: { id: string; titulo: string; programa: string; estado?: Record<string, unknown>; em: number } };
  'telas.salvas.salvar': { tela: { id: string; titulo: string; em: number } };
  'telas.salvas.estado': { ok: boolean };
  'telas.salvas.apagar': { deleted: boolean };
  'telas.salvas.mandar': { ok: boolean };
  'padroes.silenciar': { ok: boolean };
  'notify.pending': { entregas: Entrega[] };
  'notify.history': { entregas: Entrega[] };
  'notify.ack': { acked: number };
  'pc.estado': { estado: EstadoAppPc | null };
  'pairing.endpoints': {
    endpoints: string[];
    /** Existe caminho de fora da rede de casa (Tailscale/ZeroTier no PC). */
    hasTunnel: boolean;
    hostname: string;
    port: number;
    /** Como o dono quer ser chamado (config do PC, fase 13); vazio em PC antigo. */
    nome?: string;
    /** Fase 16: "chefe" etc. PC antigo não manda. */
    tratamento?: string;
    /** Bloco 128: o dono quer acompanhar o acesso de fora? Ausente em PC antigo. */
    acessoRemoto?: boolean;
  };
};

/** Mesmo formato do `ChatSession` local — ver `chatHistoryStore.ts`. */
export type SyncedChatSession = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  favorite: boolean;
  /** Nome dado à mão. Viaja no contrato: sem ele o outro lado recalcularia o título. */
  titleCustom?: boolean;
  /** 31/10 (PC 2.32+): quem mexeu por último. */
  aparelho?: 'pc' | 'celular';
  messages: { id: string; from: 'me' | 'reply' | 'error'; text: string; ts: number }[];
};

/** Compromisso do Google Agenda (só leitura) — `agenda.ts` do desktop. */
/** 24/12: o que o Lume está fazendo no PC (`lume.ts` do desktop). */
export type AjustesDoLume = { lumeVelocidade: number; lumeFalaNoJogo?: boolean; lumeCor: string; lumeBloqueados: string[]; /** A partir do PC 3.1.0. */ lumeAprende?: boolean; lumePesquisa?: boolean; lumeResgata?: boolean };
export type CaminhoDoLume = { app: string; pedido: string; passos: string[]; vezes: number };
export type FichaDoLume = { conferida: boolean; campos: Record<string, string>; outros: { nome: string; valor: string }[] };
export type DadosDoLume = { ficha: FichaDoLume; campos: [string, string][]; sugestoes: Record<string, string> };
/** Jogos (25/12): o retrato que o PC manda, igual para a aba dele e para a tela daqui. */
export type JogoNaTela = {
  id: string; nome: string; loja: 'steam' | 'epic' | 'xbox' | 'riot' | 'pasta'; bytes: number | null; ultimaVez: number | null;
  /** Tempo jogado em ms, contado pelo PC desde `contaDesde`. */
  total: number; semana: number; maior: number; favorito: boolean; escondido: boolean; aberto: boolean;
};
export type JogoGratis = { nome: string; de: number | null; inicio: number; fim: number; imagem: string | null; url: string; /** Presente surpresa: o nome só sai no dia. */ surpresa: boolean };
export type JogoDaLoja = { nome: string; desconto: number; preco: number; appid?: number; de?: number; ate?: number; imagem?: string };
export type OfertasDeJogos = { gratis: JogoGratis[]; emBreve: JogoGratis[]; promocoes: JogoDaLoja[]; /** null = nunca chegou nada. */ em: number | null; /** A última tentativa falhou. */ velha: boolean };
export type JogoAchado = { appid: number; nome: string; imagem: string | null; preco: number | null; de: number | null };
export type Desejo = { appid: number; nome: string; imagem: string | null; /** Avisar a partir deste preço; null = em qualquer desconto. */ alvo: number | null; preco: number | null; de: number | null; desconto: number; /** Quando o preço foi visto. */ em: number; sabe: number | null };
export type RetratoJogos = {
  jogando: { id: string; nome: string; desde: number; ms: number } | null;
  destaque: { tipo: 'jogando' | 'ultimo'; id: string } | { tipo: 'gratis'; jogo: JogoGratis } | null;
  jogos: JogoNaTela[]; achados: { id: string; nome: string; pasta: string }[]; desejos: Desejo[]; ofertas: OfertasDeJogos; contaDesde: number | null;
};
/** Sem capa oficial, `base64` vem null e as cores são as do ícone. */
export type CapaDoJogo = { mime: string | null; base64: string | null; cores: string[] };
export type JogoDoLume = 'xadrez' | 'damas' | 'geoguessr' | 'poker' | 'sudoku' | '2048' | 'termo' | 'minado' | 'paciencia';
export type PlacarDoLume = { partidas: number; vitorias: number; derrotas: number; recorde: number | null; ultima: { em: number; texto: string } };

/** Os botões e o texto da tela do PC (26/12). */
export interface BotaoDoPc { nome: string; tipo: 'botao' | 'campo' | 'texto'; x: number; y: number }
export interface TelaDoPc { titulo: string; botoes: BotaoDoPc[]; texto: string; ocupado?: boolean; bloqueada?: boolean; administrador?: boolean }
/** 30/12: o Maré instalado no PC. `url` é o endereço dele para o celular. */
export type EstadoDoMare = { instalado: boolean; aberto: boolean; url: string | null };
export type EstadoDoLume = { vigias?: { id: string; condicao: string; em: number }[]; trabalhando: boolean; pedido: string; agora: string; passos: { texto: string; em: number; voz?: true }[]; pergunta: string; confirma: string; fim: { fim: 'feito' | 'parado' | 'erro'; texto: string } | null };
export type EventoAgenda = { id: string; titulo: string; inicio: number; fim: number; diaInteiro: boolean; local?: string };
/** Um trecho achado na busca das conversas do PC. */
export type AchadoConversa = { sessaoId: string; titulo: string; trecho: string; em: number; deQuem: 'eu' | 'elysium' };
/** O modo ligado no PC (fase 20) — `modos.ts` do desktop. */
export type ModoAtivo = { id: string; nome: string; icone: string; resumo: string; meu: boolean };
/** Na lista: os criados por ele trazem a instrução (para editar e apagar). */
export type ModoDaLista = ModoAtivo & { instrucao?: string };
/** Cartão de revisão — `cartoes.ts` do desktop (a memória, `s` e `d`, vem do PC 2.98+; ver `fsrs.ts`). */
export type Cartao = {
  id: string; frente: string; verso: string; caixa: number; proxima: string; s?: number; d?: number; ultimo?: string;
  origem: 'quiz' | 'manual'; criadoEm: number; acertos: number; erros: number;
};
/**
 * O pomodoro do PC (fase 20). `fimEm` e `agora` vêm no relógio do PC: o celular acerta a
 * diferença em vez de confiar que os dois relógios batem.
 */
export type EstadoPomodoro =
  | { ativo: false; config?: { foco: number; pausa: number; longa: number; ciclos: number } }
  | { ativo: true; fase: 'foco' | 'pausa' | 'longa'; faseMin: number; fimEm: number; restaMs: number; ciclo: number; de: number; agora: number };
/** Comando de IA do menu "Ely, …" sobre texto selecionado. */
export type ComandoIa = { id: string; nome: string; instrucao: string; fabrica?: boolean };

/**
 * Uma conversa da Caixa. Mesmo formato do `SyncedChatSession`, sem as mensagens: elas
 * ja moram no PC e chegam pelo /api/mailbox/messages, nao pelo RPC.
 */
export type SyncedMailboxSession = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  favorite: boolean;
  /** Quantos recados a conversa tem. So a lista devolve. */
  count?: number;
};

/**
 * Os métodos que o PC só executa com `X-Elysium-Confirm` — lidos do contrato copiado do
 * desktop (`contracts/rpc-methods.json`, fase 20). A lista à mão que havia aqui envelheceu:
 * faltavam `episodios.delete`, `listas.delete` e `comandos.delete`.
 */
export const DESTRUCTIVE_METHODS: ReadonlySet<RpcMethod> = new Set<RpcMethod>(
  contrato.metodos.filter(m => m.destructive).map(m => m.method as RpcMethod)
);

export type RpcOptions = {
  /**
   * Marca a chamada como já confirmada pelo dono (biometria validada na tela).
   * Sem isso, métodos destrutivos voltam 403.
   */
  confirmed?: boolean;
  timeoutMs?: number;
};

/** 12/11: um campo dos Ajustes do PC, como o PC manda (ajustesRemotos.ts). */
export type CampoAjustePc = { chave: string; rotulo: string; dica?: string; valor: unknown } & (
  | { tipo: 'bool' }
  | { tipo: 'select'; opcoes: [string, string][] }
  | { tipo: 'texto'; max: number }
  | { tipo: 'faixa'; min: number; max: number; passo: number; unidade: string });
export type GrupoAjustesPc = { grupo: string; nota?: string; campos: CampoAjustePc[] };

/** 20/12: Classroom + NSA (lidos no PC só quando ele pede). */
export interface EscolaStatus {
  classroom: { configurado: boolean; conectado: boolean; conta: string; lidoEm: number; pendentes: { materia: string; titulo: string; prazo: number | null; quando: string; link: string; atrasada: boolean }[] };
  nsa: { endereco: string; entrou: boolean; lidoEm: number; materias: { nome: string; mencoes: string[]; faltas?: number; aulas?: number; frequencia?: number; cabem: number | null }[]; avisos: string[] };
}

/** 20/12: aba Estudo (Fuvest, Enem, Provão Paulista). Mora no PC. */
export type ProvaEstudo = 'fuvest' | 'enem' | 'provao';
export type TipoSessaoEstudo = 'tema' | 'materia' | 'mini' | 'simulado' | 'erros' | 'matematica' | 'leitura' | 'rapida';
export interface BlocoEstudo { id: string; tipo: 'revisao' | 'fraco' | 'novo' | 'simulado' | 'erros' | 'redacao' | 'leitura'; titulo: string; detalhe: string; tema?: string; essencial: boolean; feito: boolean }
export interface QuestaoEstudo { id: string; tema: string; materia: string; prova: ProvaEstudo; enunciado: string; alternativas: string[]; certa: number; explicacao: string }
export interface EstudoMateria { id: string; nome: string; temas: { id: string; nome: string; ok: number; n: number; apostila: boolean }[] }
export interface EstudoStatus {
  plano: BlocoEstudo[];
  proxima: { dias: number; prova: string; fase: string; previsao?: boolean } | null;
  datas: { lista: { prova: string; fase: string; data: string }[]; fontes: string[]; em: number } | null;
  materias: { id: string; nome: string; ok: number; n: number }[];
  fracos: { tema: string; acc: number; n: number; nome: string; materia: string }[];
  erros: number;
  ultimo: { tipo: TipoSessaoEstudo; prova: ProvaEstudo; ok: number; n: number; em: number } | null;
  historico: { tipo: TipoSessaoEstudo; prova: ProvaEstudo; ok: number; n: number; em: number }[];
  redacoes: import('./redacaoNota').RedacaoCorrigida[];
  leituras: { ano: string; fontes: string[]; lista: { id: string; titulo: string; autor: string; lida: boolean }[] } | null;
  cartoesVencidos: number;
}
/** 21/12: o que o celular guarda para estudar sem o PC (o conteúdo vai dentro do app). */
export interface CopiaEstudo {
  dia: string;
  plano: BlocoEstudo[];
  temas: Record<string, { ok: number; n: number; em: number }>;
  vistas: Record<string, number>;
  /** `r` (PC 2.119+): as respostas de cada uma, para ela só sair com acerto em dias diferentes. */
  erros: { id: string; tema: string; e: string; a: string[]; c: number; x: string; r?: import('./cadernoDeErros').RespostaNoCaderno[] }[];
  cartoes: ({ id: string; frente: string; verso: string } & import('./fsrs').CartaoRever)[];
  historico: EstudoStatus['historico'];
  redacoes: EstudoStatus['redacoes'];
  lidas: string[];
  datas: { prova: string; fase: string; data: string; previsao?: boolean }[];
  outras: Record<string, string>;
}
/** `id`, `em` e `trechos` faltam no PC antigo. */
export type CorrecaoRedacao = Omit<import('./redacaoNota').Correcao, 'trechos'> & { trechos?: import('./redacaoNota').TrechoAMelhorar[]; id?: string; em?: number }

export async function callRpc<M extends RpcMethod>(
  pairing: Pairing,
  method: M,
  params: Record<string, unknown> = {},
  options: RpcOptions = {}
): Promise<RpcResults[M]> {
  const url = `${baseUrl(pairing)}/api/rpc`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...cabecalhoAssinado(pairing.token, 'POST', url),
  };
  if (options.confirmed) headers['X-Elysium-Confirm'] = '1';

  let res: Response;
  try {
    res = await fetchWithTimeout(
      url,
      { method: 'POST', headers, body: JSON.stringify({ method, params }) },
      options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    );
  } catch (err) {
    // 31/10: o https não passou (porta 4201 bloqueada, certificado trocado): o resto da sessão vai
    // em http (assinado), e a próxima sonda refaz a fixação. Tenta de novo já, uma vez.
    if (!url.startsWith('https:') || !quedaDoHttps(err)) throw err;
    desligarTlsNestaSessao(err instanceof Error ? err.message : String(err));
    return callRpc(pairing, method, params, options);
  }

  // 26/10: recusas avisam o estado da conexão (cartão "Ler QR" / "o PC pausou este celular").
  if (res.status === 401) { marcarRecusa('token'); throw new AuthError('token inválido ou expirado'); }
  if (res.status === 429) marcarRecusa('bloqueado');

  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = typeof body?.error === 'string' ? body.error : '';
    } catch {
      // corpo vazio ou não-JSON; segue com a mensagem genérica
    }
    if (res.status === 403) {
      throw new ConfirmationRequiredError(detail || 'esta ação precisa de confirmação');
    }
    console.error(`[rpc] ${method} -> ${res.status}`, detail || '(sem corpo)');
    throw new RpcHttpError(res.status, detail || `servidor respondeu ${res.status}`);
  }

  const body = (await res.json()) as { result: RpcResults[M] };
  marcarVivo();
  return body.result;
}

