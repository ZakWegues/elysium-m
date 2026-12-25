import type { CorDoIcone } from './formasDosIcones';
import { semAcento } from './lojasDeJogos';
import type { Desejo, JogoDaLoja, JogoDoLume, JogoGratis, JogoNaTela, PlacarDoLume, RetratoJogos } from './rpc';

/** 25/12 — as palavras, as contas e as cores da tela Jogos. Tudo puro, igual à aba do PC. */

export const LOJAS: Record<JogoNaTela['loja'], string> = { steam: 'Steam', epic: 'Epic Games', xbox: 'Xbox', riot: 'Riot', pasta: 'No PC' };

/** "45 min", "3 h 20 min", "11 h". */
export function tempoJogado(ms: number): string {
  const min = Math.round(ms / 60_000), h = Math.floor(min / 60);
  if (min < 1) return 'menos de 1 min';
  return h >= 10 ? `${h} h` : h ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`;
}
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const dia = (ms: number) => { const d = new Date(ms); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000); };
export function dataCurta(ms: number, agora = Date.now()): string {
  const d = new Date(ms), ano = d.getFullYear();
  return `${d.getDate()} de ${MESES[d.getMonth()]}${ano === new Date(agora).getFullYear() ? '' : ` de ${ano}`}`;
}
/** "hoje", "ontem", "há 5 dias" ou "3 de nov". */
export function quandoFoi(ms: number, agora = Date.now()): string {
  const n = dia(agora) - dia(ms);
  return n <= 0 ? 'hoje' : n === 1 ? 'ontem' : n < 30 ? `há ${n} dias` : dataCurta(ms, agora);
}
/** "hoje, 13h", "quinta, 13h" ou "5 de jan". */
export function ateQuando(ms: number, agora = Date.now()): string {
  const n = dia(ms) - dia(agora), d = new Date(ms), h = `${d.getHours()}h`;
  return n <= 0 ? `hoje, ${h}` : n === 1 ? `amanhã, ${h}` : n < 7 ? `${SEMANA[d.getDay()]}, ${h}` : dataCurta(ms, agora);
}
/** A hora da cópia: "hoje, 14:32", "ontem, 9:05" ou "20 de dez". */
export function horaDaCopia(ms: number, agora = Date.now()): string {
  const q = quandoFoi(ms, agora), d = new Date(ms);
  return q === 'hoje' || q === 'ontem' ? `${q}, ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : q;
}
export const espaco = (b: number): string => (b >= 1e9 ? `${(b / 2 ** 30).toFixed(b < 10e9 ? 1 : 0).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 2 ** 20))} MB`);
export const reais = (v: number): string => (v ? `R$ ${v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.')}` : 'De graça');
export const maiuscula = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/** "50", "49,90", "1.000" ou "1.000,50"; vazio → null (qualquer desconto); o resto → undefined. */
export function lerAlvo(t: string): number | null | undefined {
  if (!t.trim()) return null;
  const n = Number(t.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(t.trim()) ? t.replace(/\./g, '').replace(',', '.') : t);
  return n > 0 && n < 100_000 ? n : undefined;
}

// ── o que mostrar ──
export type Topo = { tipo: 'jogando' | 'ultimo' | 'pronto'; jogo: JogoNaTela } | { tipo: 'gratis'; jogo: JogoGratis } | null;
/** O do topo: o que está aberto, o último jogado, o de graça ou qualquer um da lista. Sem o PC, nada está "aberto agora". */
export function oDoTopo(r: Pick<RetratoJogos, 'jogos'> | null, gratis: JogoGratis[], ligado: boolean): Topo {
  const v = (r?.jogos ?? []).filter((j) => !j.escondido), aberto = ligado ? v.find((j) => j.aberto) : undefined;
  if (aberto) return { tipo: 'jogando', jogo: aberto };
  const ultimo = v.reduce<JogoNaTela | null>((a, j) => ((j.ultimaVez ?? 0) > (a?.ultimaVez ?? 0) ? j : a), null);
  if (ultimo) return { tipo: 'ultimo', jogo: ultimo };
  const g = gratis.find((x) => !x.surpresa);
  return g ? { tipo: 'gratis', jogo: g } : v[0] ? { tipo: 'pronto', jogo: v[0] } : null;
}
export type Ordem = 'ultimo' | 'mais';
/** Poucos cabem sem busca nem ordem, e o do topo não se repete embaixo. */
export const POUCOS = 4;
/** Os da lista, favoritos na frente. Procurando, entram também os que ele tirou. */
export function meusJogos(jogos: JogoNaTela[], o: { busca: string; ordem: Ordem; escondidos: boolean; topo?: string }): JogoNaTela[] {
  const t = semAcento(o.busca.trim()), dado = (j: JogoNaTela) => (o.ordem === 'mais' ? j.total : j.ultimaVez) ?? 0;
  const l = jogos.filter((j) => (t ? semAcento(j.nome).includes(t) : j.escondido === o.escondidos));
  return (t || l.length > POUCOS ? l : l.filter((j) => j.id !== o.topo))
    .sort((a, b) => Number(b.favorito) - Number(a.favorito) || dado(b) - dado(a) || a.nome.localeCompare(b.nome, 'pt-BR'));
}
export function dadoDoJogo(j: JogoNaTela, ordem: Ordem, ligado: boolean, agora = Date.now()): string {
  if (ligado && j.aberto) return 'Aberto agora';
  if (ordem === 'mais') return j.total ? tempoJogado(j.total) : 'Sem tempo ainda';
  return j.ultimaVez ? maiuscula(quandoFoi(j.ultimaVez, agora)) : 'Ainda não jogado';
}
export const naSteam = (x: { appid?: number; nome: string }): string => (x.appid ? `https://store.steampowered.com/app/${x.appid}/` : `https://store.steampowered.com/search/?term=${encodeURIComponent(x.nome)}`);
export const textoDoAlvo = (d: Pick<Desejo, 'alvo'>): string => (d.alvo ? `Avisar até ${reais(d.alvo)}` : 'Avisar em qualquer desconto');
export const desejoDaLoja = (x: Pick<JogoDaLoja, 'nome' | 'preco'> & { appid: number; de?: number | null; desconto?: number; imagem?: string | null }, agora = Date.now()): Desejo =>
  ({ appid: x.appid, nome: x.nome, imagem: x.imagem ?? null, alvo: null, preco: x.preco, de: x.de ?? null, desconto: x.desconto ?? 0, em: agora, sabe: null });

// ── o Lume ──
/** Os nove do Lume: nome, cor cheia no Colorido, a linha de quem nunca jogou e o que o placar conta. */
export const LUME: Record<JogoDoLume, { nome: string; cor: CorDoIcone; frase: string; conta?: 'vence' | 'recorde' }> = {
  xadrez: { nome: 'Xadrez', cor: 'roxo', frase: 'Contra o computador', conta: 'vence' }, damas: { nome: 'Damas', cor: 'vermelho', frase: 'Contra o computador', conta: 'vence' },
  geoguessr: { nome: 'GeoGuessr', cor: 'azul', frase: 'Adivinha o lugar' }, poker: { nome: 'Pôquer de fichas', cor: 'verde', frase: 'Fichas de brincadeira' },
  sudoku: { nome: 'Sudoku', cor: 'dourado', frase: 'Do começo ao fim', conta: 'vence' }, 2048: { nome: '2048', cor: 'laranja', frase: 'Junta os números', conta: 'recorde' },
  termo: { nome: 'Termo', cor: 'ciano', frase: 'A palavra do dia', conta: 'vence' }, minado: { nome: 'Campo minado', cor: 'grafite', frase: 'Sem pisar na bomba', conta: 'vence' },
  paciencia: { nome: 'Paciência', cor: 'rosa', frase: 'Ainda aprendendo' },
};
export const ORDEM_DO_LUME: readonly JogoDoLume[] = ['xadrez', 'damas', 'geoguessr', 'poker', 'sudoku', '2048', 'termo', 'minado', 'paciencia'];
export const temForca = (id: JogoDoLume): boolean => id === 'xadrez' || id === 'damas';
export const temAula = (id: JogoDoLume): boolean => id !== 'paciencia';
/** "Ganhou 3 de 5", "Recorde: 512", "4 partidas" ou, sem partida, a frase do jogo. */
export function placarDoJogo(id: JogoDoLume, p: PlacarDoLume | undefined): string {
  const { conta, frase } = LUME[id];
  if (!p) return frase;
  if (conta === 'vence') return `Ganhou ${p.vitorias} de ${p.partidas}`;
  return conta === 'recorde' && p.recorde ? `Recorde: ${p.recorde}` : `${p.partidas} ${p.partidas === 1 ? 'partida' : 'partidas'}`;
}

// ── as cores da capa ──
type Rgb = [number, number, number];
const luzDe = (c: Rgb): number => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** A cor no claro que serve: `fundo` aguenta letra branca, `luz` aguenta letra escura. */
export function tomDaCapa(hex: string, tom: 'fundo' | 'escuro' | 'luz'): string {
  let c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  const mexe = (f: (v: number) => number) => { c = c.map(f) as Rgb; };
  if (tom === 'luz') while (luzDe(c) < 0.5) mexe(Math.max(...c) < 250 ? (v) => Math.min(255, v * 1.05 + 1) : (v) => Math.min(255, v + (255 - v) * 0.1 + 1));
  else while (luzDe(c) > (tom === 'fundo' ? 0.12 : 0.035)) mexe((v) => v * 0.93);
  return `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}
/** Três cores de fundo e uma de luz, das cores que o PC tirou da capa. */
export function coresDaCapa(cores: readonly string[] | undefined): { fundo: readonly [string, string, string]; luz: string } {
  const l = (cores ?? []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)), a = l[0] ?? '#5D6A92', b = l[1] ?? a;
  return { fundo: [tomDaCapa(a, 'fundo'), tomDaCapa(b, 'fundo'), tomDaCapa(l[2] ?? a, 'escuro')], luz: tomDaCapa(a, 'luz') };
}
