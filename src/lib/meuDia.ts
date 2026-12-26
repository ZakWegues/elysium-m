import type { Tarefa } from './rpc';

/**
 * 26/12: a semana das tarefas, o dia montado em um toque e o fechar do dia. Puras, e as mesmas no PC
 * (scripts/copiar-do-celular.mjs de lá).
 */

export type BlocoDoDia = { ref: string; tipo: 'escola' | 'estudo' | 'treino' | 'tarefa' | 'jogo'; titulo: string; hora: string; min: number };
export type MeuDia = { dia: string; blocos: BlocoDoDia[] };
export type DiaDaSemana = { dia: string; nome: string; numero: number; tarefas: Tarefa[] };

const NOMES = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const p2 = (n: number) => String(n).padStart(2, '0');
const chave = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const relogio = (min: number) => `${p2(Math.floor(min / 60))}:${p2(min % 60)}`;
const minutosDe = (ms: number) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };

/** De hoje aos próximos seis dias, com o que está marcado em cada um; o atrasado fica em hoje. */
export function semanaDe(tarefas: Tarefa[], agora = Date.now()): DiaDaSemana[] {
  const h = new Date(agora), hoje = chave(h);
  const abertas = tarefas.filter((t) => !t.feita && t.prazo !== undefined).sort((a, b) => a.prazo! - b.prazo!);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(h.getFullYear(), h.getMonth(), h.getDate() + i), dia = chave(d);
    return { dia, nome: i ? NOMES[d.getDay()] : 'hoje', numero: d.getDate(), tarefas: abertas.filter((t) => { const k = chave(new Date(t.prazo!)); return k === dia || (!i && k < hoje); }) };
  });
}

/** A tarefa em outro dia, na mesma hora. Para hoje com a hora já passada: daqui a uma hora. */
export function noDia(t: Pick<Tarefa, 'prazo' | 'semHora'>, dia: string, agora = Date.now()): { quando: string; semHora: boolean } {
  const comHora = t.prazo !== undefined && !t.semHora;
  if (dia === chave(new Date(agora)) && (comHora ? minutosDe(t.prazo!) : 16 * 60) <= minutosDe(agora)) {
    return { quando: `${dia}T${relogio(Math.min(23 * 60 + 45, Math.ceil((minutosDe(agora) + 60) / 15) * 15))}`, semHora: false };
  }
  return comHora ? { quando: `${dia}T${relogio(minutosDe(t.prazo!))}`, semHora: false } : { quando: dia, semHora: true };
}

export type ParaMontar = {
  tarefas: Tarefa[];
  escola: { item: string; titulo: string; prazo: number; feito: boolean }[];
  estudo: { id: string; titulo: string; feito: boolean }[];
  treino: { id: string; nome: string; feito: boolean } | null;
  /** O último jogo, se ele tem algum. */
  jogo: string | null;
};

const FIM_DO_DIA = 22 * 60 + 30;

/** Escola, estudo, treino, tarefas e, por último, o jogo: em ordem, a partir de agora, em volta do que tem hora marcada. */
export function montarDia(o: ParaMontar, agora = Date.now()): BlocoDoDia[] {
  const hoje = chave(new Date(agora)), minAgora = minutosDe(agora);
  const doDia = o.tarefas.filter((t) => !t.feita && t.prazo !== undefined && chave(new Date(t.prazo)) <= hoje);
  const marcada = (t: Tarefa) => !t.semHora && chave(new Date(t.prazo!)) === hoje && minutosDe(t.prazo!) > minAgora;
  const bloco = (ref: string, tipo: BlocoDoDia['tipo'], titulo: string, inicio: number, min: number): BlocoDoDia => ({ ref, tipo, titulo, hora: relogio(inicio), min });
  const blocos = doDia.filter(marcada).map((t) => bloco(`tarefa:${t.id}`, 'tarefa', t.texto, minutosDe(t.prazo!), 30));
  const ocupado = blocos.map((b) => { const [h, m] = b.hora.split(':').map(Number); return [h * 60 + m, h * 60 + m + b.min] as const; });
  const solto = [
    ...o.escola.filter((i) => !i.feito && chave(new Date(i.prazo)) <= hoje).slice(0, 3).map((i) => ({ ref: `escola:${i.item}`, tipo: 'escola' as const, titulo: i.titulo, min: 45 })),
    ...o.estudo.filter((b) => !b.feito).slice(0, 3).map((b) => ({ ref: `estudo:${b.id}`, tipo: 'estudo' as const, titulo: b.titulo, min: 30 })),
    ...(o.treino && !o.treino.feito ? [{ ref: `treino:${o.treino.id}`, tipo: 'treino' as const, titulo: o.treino.nome, min: 60 }] : []),
    ...doDia.filter((t) => !marcada(t)).sort((a, b) => (a.prioridade === 'alta' ? 0 : 1) - (b.prioridade === 'alta' ? 0 : 1) || a.prazo! - b.prazo!).slice(0, 4)
      .map((t) => ({ ref: `tarefa:${t.id}`, tipo: 'tarefa' as const, titulo: t.texto, min: 30 })),
    ...(o.jogo ? [{ ref: 'jogo', tipo: 'jogo' as const, titulo: o.jogo, min: 60 }] : []),
  ];
  let em = Math.max(7 * 60, Math.ceil((minAgora + 1) / 15) * 15);
  for (const x of solto) {
    for (let bate = ocupado.find(([a, b]) => em < b && em + x.min > a); bate; bate = ocupado.find(([a, b]) => em < b && em + x.min > a)) em = Math.ceil(bate[1] / 15) * 15;
    if (em + x.min > FIM_DO_DIA) break;
    blocos.push(bloco(x.ref, x.tipo, x.titulo, em, x.min));
    em += x.min + 15;
  }
  return blocos.sort((a, b) => a.hora.localeCompare(b.hora));
}

/** O que era para hoje (ou antes) e ficou aberto. */
export const sobrouHoje = (tarefas: Tarefa[], agora = Date.now()): Tarefa[] => tarefas.filter((t) => !t.feita && t.prazo !== undefined && chave(new Date(t.prazo)) <= chave(new Date(agora)));

/** O botão do "Para hoje": de noite, com algo aberto, fechar o dia; senão, montar (até as 21h, se há o que montar). */
export function botaoDoDia(o: ParaMontar, montado: boolean, agora = Date.now()): 'montar' | 'fechar' | null {
  if (new Date(agora).getHours() >= 18 && sobrouHoje(o.tarefas, agora).length) return 'fechar';
  return !montado && new Date(agora).getHours() < 21 && montarDia(o, agora).filter((b) => b.tipo !== 'jogo').length > 1 ? 'montar' : null;
}

/** O que o bloco é agora: o feito vem de onde ele nasceu. null = já não é de hoje (apagado, ou foi para outro dia). */
export function estadoDoBloco(b: BlocoDoDia, o: ParaMontar, agora = Date.now()): { id: string; feito: boolean } | null {
  const id = b.ref.slice(b.ref.indexOf(':') + 1), eh = (x: { feito: boolean } | null | undefined) => (x ? { id, feito: x.feito } : null);
  switch (b.tipo) {
    case 'jogo': return { id: '', feito: false };
    case 'escola': return eh(o.escola.find((i) => i.item === id));
    case 'estudo': return eh(o.estudo.find((x) => x.id === id));
    case 'treino': return eh(o.treino?.id === id ? o.treino : null);
    case 'tarefa': { const t = o.tarefas.find((x) => x.id === id); return t && (t.feita || sobrouHoje([t], agora).length) ? { id, feito: t.feita } : null; }
  }
}
