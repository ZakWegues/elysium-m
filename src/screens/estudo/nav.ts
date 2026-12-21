import type { SessaoAtiva } from '../../lib/estudoLocal';
import type { PedidoSessao } from '../../lib/estudoSessao';
import type { Pairing } from '../../lib/pairing';
import type { CorrecaoRedacao } from '../../lib/rpc';

export type Rota =
  | { nome: 'inicio' } | { nome: 'materias' } | { nome: 'materia'; id: string } | { nome: 'tema'; id: string }
  | { nome: 'matematica' } | { nome: 'quiz' } | { nome: 'resultado'; sessao: SessaoAtiva; fim: number } | { nome: 'cartoes' }
  | { nome: 'desempenho' } | { nome: 'leituras' } | { nome: 'obra'; id: string } | { nome: 'provas' }
  | { nome: 'redacao' }
  /** `id` é a chave do rascunho; `proposta` traz o texto de apoio. */
  | { nome: 'escrever'; id: string; prova: 'fuvest' | 'enem'; tema: string; proposta?: string }
  | { nome: 'correcao'; prova: 'fuvest' | 'enem'; tema: string; correcao: CorrecaoRedacao }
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
  /** Pede questões novas à IA (precisa do PC). */
  maisQuestoes: (tema: string, titulo: string) => Promise<void>;
  /** Corrige a sessão aberta e mostra o resultado. */
  terminar: () => void;
}
