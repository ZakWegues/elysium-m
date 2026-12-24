import type Feather from '@expo/vector-icons/Feather';
import { chavePorPc } from '../../lib/pcAtivo';
import type { Pairing } from '../../lib/pairing';
import type { Clima, DiskEntry, EventoAgenda, MemoryFact, Rotina, EstadoFoco, ItemSaude, Lista, PowerOperation, ProcessEntry, Reminder, Sugestao, TimerPc } from '../../lib/rpc';
import type { TelemetryFrame } from '../../lib/telemetry';
import type { MailboxMessage } from '../../lib/mailbox';
import type { MusicaAgora } from '../../components/hoje/CartoesAgora';
import type { Tam } from '../../lib/gradeInicio';
import type { EntradaPalco } from '../../lib/palco';

/** Tipos e constantes da Início (bloco 81) — partilhados pela tela, pelos cards e pela busca. */

export const CHAVE_CARDS = 'elysium_home_cards';
/** O arranjo na grade, igual em qualquer design. O antigo (acima) fica guardado e serve de ponto de partida. */
export const CHAVE_CARDS_GRADE = 'elysium_home_cards_coloridos';

/** O nome do dono, guardado pela Início (o Chat usa na saudação sob a esfera). */
export const CHAVE_NOME = 'elysium_nome_do_usuario_v1';

export function saudacao(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Boa madrugada';
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}
/** Horário do desligamento agendado, em epoch ms. Ver `gravarAgendamento`. */
export const CHAVE_AGENDAMENTO = () => chavePorPc('elysium_desligamento_agendado');

export type Dados = {
  telemetria: TelemetryFrame | null;
  lembretes: Reminder[];
  sugestoes: Sugestao[];
  clima: Clima | null;
  processos: ProcessEntry[];
  discos: DiskEntry[];
  transferencia: string;
  /** `null` = o PC não respondeu (ou é anterior à 1.5.4, sem o método). */
  saude: ItemSaude[] | null;
  /** `null` = PC anterior à 1.5.6 (sem modo foco) ou fora de alcance. */
  foco: EstadoFoco | null;
  /** Sugestões de memória (fase 13); `null` = PC anterior à 1.6.2. */
  aprendi: { id: string; text: string }[] | null;
  /** Resumo do dia (bloco 126); `null` = PC anterior à 1.7.1 ou fora de alcance. */
  hoje: string | null;
  /** Blocos 135/136; `null` = PC anterior à 1.8.0 ou fora de alcance. */
  listas: Lista[] | null;
  timers: { lista: TimerPc[]; diferenca: number } | null;
  /** 22/12: desde quando há um jogo em tela cheia no PC; `null` = nenhum. */
  telaCheiaDesde: number | null;
  /** 24/12: os que só o PC tinha; `null` = ainda não veio (ou PC anterior à 2.105). */
  conversas: { id: string; title: string; updatedAt: number; favorite: boolean }[] | null;
  rotinas: Rotina[] | null;
  agenda: EventoAgenda[] | null;
  memoria: MemoryFact[] | null;
  programas: string[] | null;
  recados: MailboxMessage[] | null;
  avisos: string[] | null;
};

import { CARDS_PADRAO_V3 } from '../../lib/layoutInicio';

export type Ctx = {
  dados: Dados;
  pairing: Pairing;
  ocupado: boolean;
  navegar: (tela: 'chat' | 'control' | 'rotinas') => void;
  abrirPlayer: () => void;
  abrirConversa: (id: string) => void;
  abrirCaixa: () => void;
  energia: (op: PowerOperation, label: string, aviso: string) => void;
  agendarDesligamento: (segundos: number) => void;
  cancelarDesligamento: () => void;
  /** Epoch ms do desligamento marcado, ou `null`. */
  agendado: number | null;
  executarSugestao: (s: Sugestao) => void;
  criarLembrete: (texto: string, hora: Date) => Promise<void>;
  recarregar: () => void;
  /** O que o palco e o "Seu dia" sabem do agora. */
  entrada: EntradaPalco;
  online: boolean;
  musica: MusicaAgora | null;
  tocarOuPausar: () => void;
  pularMusica: (op: 'skip' | 'previous') => void;
  irNaMusica: (ms: number) => void;
  acordar: () => void;
};

export type DefCard = {
  titulo: string;
  icone: keyof typeof Feather.glyphMap;
  /** Chaves de dado que este card consome — só o que os visíveis pedem é buscado. */
  precisa: (keyof Dados)[];
  /** 22/12: desenha a própria moldura (cor, canto, título): a tela não põe outra em volta. */
  cru?: boolean;
  /** Sem novidade: em vez de um card vazio, entra na linha "Sem novidade" do fim. */
  vazio?: (d: Dados) => boolean;
  /** 23/12: os tamanhos que tem na grade; o primeiro é o de fábrica. Sem nada: completo (e pequeno, se tiver `miudo`). */
  tams?: readonly Tam[];
  /** O card no tamanho pequeno: um dado, uma linha e para onde leva. */
  miudo?: (c: Ctx) => { cores: readonly [string, string, string]; valor?: string; texto: string; ir: () => void };
  corpo: (c: Ctx, tam: Tam) => React.ReactNode;
};

/** Ordem de fábrica: os seis cards vivos embaixo do destaque. Os outros ficam em "Pôr na Início". */
export const CARDS_PADRAO: string[] = [...CARDS_PADRAO_V3];
