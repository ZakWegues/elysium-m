import { useSyncExternalStore } from 'react';
import { avisar } from './aviso';
import { errMessage } from './errors';
import { guardarJson, lerJson } from './guardar';
import { buscarGratis, buscarPrecos, buscarPromocoes, type Preco } from './lojasDeJogos';
import type { Pairing } from './pairing';
import { chavePorPc } from './pcAtivo';
import { callRpc, RpcHttpError, type Desejo, type JogoDaLoja, type JogoDoLume, type JogoGratis, type OfertasDeJogos, type PlacarDoLume, type RetratoJogos } from './rpc';

/**
 * 25/12 — Jogos no celular. A lista é do PC: aqui fica a última cópia, com a hora, para abrir sem
 * ele. As ofertas vêm direto das lojas (`lojasDeJogos.ts`), com ou sem PC. Os desejos são do PC, que
 * confere os preços e avisa: o que muda aqui entra numa fila e sobe quando ele responde.
 */
type Meus = Pick<RetratoJogos, 'jogando' | 'jogos' | 'achados' | 'contaDesde'>;
/** `desejo: null` = tirar da lista. */
export type Pendente = { appid: number; desejo: Desejo | null };
type Copia = { meus: Meus | null; em: number; placares: Partial<Record<JogoDoLume, PlacarDoLume>>; desejos: Desejo[]; fila: Pendente[] };
type Lojas = { gratis: { em: number; itens: JogoGratis[] } | null; promocoes: { em: number; itens: JogoDaLoja[] } | null };
/** `procurando` = ainda não respondeu nesta abertura; `antigo` = responde, mas não conhece a tela. */
export type SituacaoDoPc = 'procurando' | 'ligado' | 'fora' | 'antigo';
export type EstadoJogos = Omit<Copia, 'fila'> & { pc: SituacaoDoPc; ofertas: OfertasDeJogos; buscando: boolean; pronto: boolean };

const CHAVE = 'elysium.jogos', CHAVE_LOJAS = 'elysium.jogos.lojas';
const VAZIA: Copia = { meus: null, em: 0, placares: {}, desejos: [], fila: [] };
let copia: Copia = VAZIA, lojas: Lojas = { gratis: null, promocoes: null };
let pc: SituacaoDoPc = 'procurando', buscando = false, falhou = false, dequal: string | null = null;
const ouvintes = new Set<() => void>();
let retrato: EstadoJogos = montar();
const mudou = () => { retrato = montar(); ouvintes.forEach((f) => f()); };

/** Os desejos do PC com o que ainda não subiu. Pura. */
export function comFila(desejos: Desejo[], fila: Pendente[]): Desejo[] {
  return fila.reduce((l, p) => (!p.desejo ? l.filter((d) => d.appid !== p.appid)
    : l.some((d) => d.appid === p.appid) ? l.map((d) => (d.appid === p.appid ? { ...d, alvo: p.desejo!.alvo } : d)) : [p.desejo, ...l]), desejos);
}
/** Os preços novos na lista; quem não foi visto fica como estava. Pura. */
export function comPrecos(desejos: Desejo[], precos: ReadonlyMap<number, Preco | null>, agora: number): Desejo[] {
  return desejos.map((d) => { const p = precos.get(d.appid); return p === undefined ? d : { ...d, ...(p ?? { preco: null, de: null, desconto: 0 }), em: agora }; });
}
/** O que está guardado das lojas, já sem o que venceu. Pura. */
export function ofertasDe(l: Lojas, agora: number, velha = false): OfertasDeJogos {
  const vivos = (l.gratis?.itens ?? []).filter((x) => x.fim > agora), horas = [l.gratis?.em, l.promocoes?.em].filter((x): x is number => !!x);
  return { gratis: vivos.filter((x) => x.inicio <= agora), emBreve: vivos.filter((x) => x.inicio > agora), promocoes: (l.promocoes?.itens ?? []).filter((x) => !x.ate || x.ate > agora), em: horas.length ? Math.min(...horas) : null, velha };
}
function montar(): EstadoJogos {
  const { fila, ...c } = copia;
  return { ...c, desejos: comFila(c.desejos, fila), pc, buscando, pronto: dequal !== null, ofertas: ofertasDe(lojas, Date.now(), falhou) };
}

export const useJogos = (): EstadoJogos => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => retrato);

function mudarCopia(parte: Partial<Copia>): void {
  copia = { ...copia, ...parte };
  mudou();
  void guardarJson(chavePorPc(CHAVE), copia);
}

/** Lê a cópia do aparelho, e de novo quando ele troca de PC. */
export async function carregarJogos(): Promise<void> {
  const chave = chavePorPc(CHAVE);
  if (dequal === chave) return;
  const [c, l] = await Promise.all([lerJson<Partial<Copia>>(chave, {}), lerJson<Lojas>(CHAVE_LOJAS, lojas)]);
  if (chave !== chavePorPc(CHAVE)) return;
  copia = { ...VAZIA, ...c }; lojas = l; pc = 'procurando'; dequal = chave;
  mudou();
}

const guardarMeus = ({ jogando, jogos, achados, contaDesde, desejos }: RetratoJogos) => { pc = 'ligado'; mudarCopia({ meus: { jogando, jogos, achados, contaDesde }, em: Date.now(), desejos }); };

let subindo: Promise<void> | null = null;
/** Sobe os desejos mudados sem o PC, na ordem. Só o que ele recusou sai da fila. */
async function subirDesejos(pairing: Pairing): Promise<void> {
  while (copia.fila.length) {
    const p = copia.fila[0];
    let desejos = copia.desejos;
    try {
      ({ desejos } = p.desejo ? await callRpc(pairing, 'jogos.desejar', { appid: p.appid, alvo: p.desejo.alvo }, { timeoutMs: 15_000 }) : await callRpc(pairing, 'jogos.tirarDesejo', { appid: p.appid }));
    } catch (e) {
      // "Tente de novo" é a loja fora do ar no PC: fica para a próxima.
      if (!(e instanceof RpcHttpError) || e.status !== 400 || /tente de novo/i.test(e.message)) return;
      avisar(errMessage(e));
    }
    mudarCopia({ desejos, fila: copia.fila.filter((x) => x !== p) });
  }
}

const subir = (pairing: Pairing): Promise<void> => (subindo ??= subirDesejos(pairing).finally(() => { subindo = null; }));

/** Pede o retrato ao PC. Sem ele, fica a cópia. */
export async function atualizarJogos(pairing: Pairing): Promise<void> {
  await carregarJogos();
  try {
    guardarMeus(await callRpc(pairing, 'jogos.estado', {}, { timeoutMs: 12_000 }));
    await subir(pairing);
    mudarCopia({ placares: (await callRpc(pairing, 'jogos.placarDoLume')).placares });
  } catch (e) {
    if (pc === 'ligado' && e instanceof RpcHttpError && e.status !== 404) return;
    pc = e instanceof RpcHttpError && e.status === 404 ? 'antigo' : 'fora';
    mudou();
  }
}
export const marcarJogo = async (pairing: Pairing, id: string, muda: { favorito?: boolean; escondido?: boolean }) => guardarMeus(await callRpc(pairing, 'jogos.marcar', { id, ...muda }));
export const confirmarAchado = async (pairing: Pairing, id: string, sim: boolean) => guardarMeus(await callRpc(pairing, 'jogos.confirmarAchado', { id, sim }));

/** Põe, muda o preço-alvo ou tira da lista de desejos. Vale na hora; o PC fica sabendo quando der. */
export async function mudarDesejo(pairing: Pairing, appid: number, desejo: Desejo | null): Promise<void> {
  mudarCopia({ fila: [...copia.fila.filter((p) => p.appid !== appid), { appid, desejo }] });
  if (pc === 'ligado') await subir(pairing);
}

const VALE = 3 * 3_600_000;
/** As ofertas, buscando de novo quando passam de 3 horas. Sem internet, ficam as últimas. */
export async function atualizarOfertas(forcar = false): Promise<void> {
  await carregarJogos();
  const agora = Date.now(), falta = (g: { em: number } | null) => forcar || !g || agora - g.em > VALE || agora < g.em;
  if (buscando || (!falta(lojas.gratis) && !falta(lojas.promocoes))) return;
  buscando = true; mudou();
  const [gratis, promocoes, precos] = await Promise.all([
    falta(lojas.gratis) ? buscarGratis() : undefined, falta(lojas.promocoes) ? buscarPromocoes() : undefined, buscarPrecos(retrato.desejos.map((d) => d.appid)),
  ]);
  if (gratis) lojas = { ...lojas, gratis: { em: agora, itens: gratis } };
  if (promocoes) lojas = { ...lojas, promocoes: { em: agora, itens: promocoes } };
  falhou = gratis === null || promocoes === null; buscando = false;
  if (gratis || promocoes) void guardarJson(CHAVE_LOJAS, lojas);
  mudarCopia({ desejos: comPrecos(copia.desejos, precos, agora) });
}
