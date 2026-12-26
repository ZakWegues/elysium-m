import type { SessaoAtiva } from '../../lib/estudoLocal';
import type { PedidoSessao } from '../../lib/estudoSessao';
import type { Pairing } from '../../lib/pairing';
import type { RedacaoCorrigida } from '../../lib/redacaoNota';
import type { CorrecaoRedacao } from '../../lib/rpc';
import type { ModeloSimulado } from '../../lib/simulado';

export type Rota =
  | { nome: 'inicio' } | { nome: 'materias' } | { nome: 'materia'; id: string } | { nome: 'tema'; id: string }
  | { nome: 'matematica' } | { nome: 'simulado' } | { nome: 'erros' } | { nome: 'quiz' } | { nome: 'resultado'; sessao: SessaoAtiva; fim: number } | { nome: 'cartoes' }
  | { nome: 'desempenho' } | { nome: 'leituras' } | { nome: 'obra'; id: string } | { nome: 'provas' }
  | { nome: 'redacao' }
  /** `id` é a chave do rascunho; `proposta` traz o texto de apoio. */
  | { nome: 'escrever'; id: string; prova: 'fuvest' | 'enem'; tema: string; proposta?: string }
  /** `antes`: a redação anterior da mesma prova. `reescrever` volta para a folha. */
  | { nome: 'correcao'; prova: 'fuvest' | 'enem'; tema: string; correcao: CorrecaoRedacao; antes: RedacaoCorrigida | null; reescrever?: Rota }
  | { nome: 'criterios'; prova: 'fuvest' | 'enem' };

/** O que as telas do Estudo usam do esqueleto. */
export interface Nav {
  pairing: Pairing;
  ir: (r: Rota) => void;
  trocarPor: (r: Rota) => void;
  voltar: () => void;
  avisar: (texto: string) => void;
  /** Abre o chat com a Ely já perguntando. */
  onPedir: (texto: string) => void;
  /** Monta com o que está no aparelho e abre na hora. */
  comecar: (p: PedidoSessao, titulo: string) => void;
  /** Abre o simulado com o relógio andando. */
  simular: (m: ModeloSimulado) => void;
  /** Pede questões novas à IA (precisa do PC). */
  maisQuestoes: (tema: string, titulo: string) => Promise<void>;
  /** Corrige a sessão aberta e mostra o resultado. */
  terminar: (em?: number) => void;
}
