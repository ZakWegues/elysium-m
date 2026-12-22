import { useSyncExternalStore } from 'react';
import { callRpc } from './rpc';
import type { Pairing } from './pairing';

/**
 * 21/12 — os trabalhos que o Hermes faz no PC enquanto a conversa segue (criar documento, mexer num
 * site, organizar arquivos). A fonte é o PC: chega pelo frame `tarefas` e pelo RPC ao abrir o chat.
 */
export type TrabalhoPc = {
  id: string;
  pedido: string;
  estado: 'fila' | 'fazendo' | 'pronta' | 'falhou' | 'parada';
  etapa: string;
  pergunta: string;
  resultado: string;
  arquivos: string[];
  fimEm: number;
};

/** O que terminou continua no chat por este tempo, ou até ser fechado. */
const FICA_MS = 30 * 60_000;
const ESTADOS = ['fila', 'fazendo', 'pronta', 'falhou', 'parada'];

/** Só os do Hermes, no formato esperado, do mais antigo ao mais novo. Pura. */
export function lerTrabalhos(x: unknown, fechados: ReadonlySet<string> = new Set(), agora = Date.now()): TrabalhoPc[] {
  if (!Array.isArray(x)) return [];
  const texto = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  return x
    .filter((t) => t && typeof t === 'object' && t.tipo === 'hermes' && typeof t.id === 'string' && ESTADOS.includes(t.estado) && !fechados.has(t.id))
    .filter((t) => !t.fimEm || agora - Number(t.fimEm) < FICA_MS)
    .map((t) => ({
      id: t.id, pedido: texto(t.pedido, 200), estado: t.estado, etapa: texto(t.etapa, 120), pergunta: texto(t.pergunta, 400), resultado: texto(t.resultado, 1500),
      arquivos: Array.isArray(t.arquivos) ? t.arquivos.filter((a: unknown): a is string => typeof a === 'string').slice(0, 10) : [], fimEm: Number(t.fimEm) || 0,
    }))
    .reverse();
}

let atual: TrabalhoPc[] = [];
const fechados = new Set<string>();
const ouvintes = new Set<() => void>();

export function receberTrabalhos(x: unknown): void {
  const novos = lerTrabalhos(x, fechados);
  if (JSON.stringify(novos) === JSON.stringify(atual)) return;
  atual = novos;
  for (const fn of ouvintes) fn();
}

export function fecharTrabalho(id: string): void {
  fechados.add(id);
  atual = atual.filter((t) => t.id !== id);
  for (const fn of ouvintes) fn();
}

export async function buscarTrabalhos(pairing: Pairing): Promise<void> {
  receberTrabalhos((await callRpc(pairing, 'tarefas.fundo', {})).tarefas);
}

export function useTrabalhosPc(): TrabalhoPc[] {
  return useSyncExternalStore((fn) => { ouvintes.add(fn); return () => { ouvintes.delete(fn); }; }, () => atual);
}
