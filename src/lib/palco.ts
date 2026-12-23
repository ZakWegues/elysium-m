import type { Clima } from './tempo';

/**
 * 22/12 — a Início nova. Um lugar só se mexe: o PALCO, no topo. Ele escolhe o que importa agora
 * (hora, dia, o que está acontecendo e o que o dono costuma usar) e diz por que está ali; o resto da
 * tela fica parado, porque achar as coisas de cabeça vale mais do que a ordem perfeita.
 *
 * Tudo puro e igual nos dois aparelhos (vai para o PC por scripts/copiar-do-celular.mjs). O que ele
 * usa fica guardado só no aparelho e nunca sai dele.
 */

export type TipoPalco = 'treinando' | 'compromisso' | 'sessao' | 'treino' | 'cartoes' | 'estudo' | 'chuva' | 'manha' | 'jogando' | 'alerta' | 'atualizacao' | 'retomar' | 'noite' | 'conversa';
export type CenaPalco = 'treino' | 'estudo' | 'chuva' | 'manha' | 'pc' | 'noite' | 'dia';
export type ArtePalco = 'corpo' | 'cartas' | 'livro' | 'chuva' | 'sol' | 'pc' | 'lua' | 'calendario';
/** O que o botão faz. `abrir:x` leva a uma tela; o resto age na hora, sem sair da Início. */
export type AcaoPalco =
  | `abrir:${'academia' | 'estudo' | 'cartoes' | 'sessao' | 'hoje' | 'clima' | 'musica' | 'pc' | 'espelho' | 'chat' | 'saude'}`
  | `comecar:${string}` | `concluir:${string}` | `conversa:${string}` | 'desligar' | 'atualizar';
export interface OpcaoPalco {
  tipo: TipoPalco; cena: CenaPalco; arte: ArtePalco; parte?: string | null;
  porque: string; titulo: string; detalhe: string;
  /** O dado que se lê de longe: a hora do compromisso, o descanso, quantos cartões. */
  grande?: string;
  /** De 0 a 1: até onde vai a linha colorida em volta. Só quando mede algo de verdade. */
  medida?: number;
  /** Um pedaço do conteúdo de verdade: a pergunta do primeiro cartão. */
  trecho?: string;
  /** A luz da janela é a do céu nesta hora (ms). */
  ceu?: number;
  botoes: { texto: string; acao: AcaoPalco }[];
}

/** O nome curto de cada destaque, para trocar entre eles. */
export const NOME_DO_PALCO: Record<TipoPalco, string> = {
  treinando: 'Treino', compromisso: 'Agenda', sessao: 'Questões', treino: 'Treino', cartoes: 'Cartões', estudo: 'Estudo', chuva: 'Chuva', manha: 'Hoje',
  jogando: 'Jogo', alerta: 'PC', atualizacao: 'Atualização', retomar: 'Conversa', noite: 'Amanhã', conversa: 'Ely',
};
const TOQUE: Partial<Record<TipoPalco, AcaoPalco>> = { treinando: 'abrir:academia', treino: 'abrir:academia', compromisso: 'abrir:hoje', manha: 'abrir:hoje', noite: 'abrir:hoje', cartoes: 'abrir:estudo', jogando: 'abrir:pc' };
/** Um botão por destaque; tocar no resto dele abre a área. */
export const toqueDoPalco = (o: Pick<OpcaoPalco, 'tipo' | 'botoes'>): AcaoPalco => TOQUE[o.tipo] ?? o.botoes[0]?.acao ?? 'abrir:hoje';

type Item = { id: string; texto: string; prazo?: number; semHora?: boolean; prioridade?: 'alta' };
export interface EntradaPalco {
  agora: number;
  aparelho: 'celular' | 'pc';
  treinando?: { nome: string; exercicio: string; serie: number; series: number; descansoAte?: number | null; descansoTotal?: number; anterior?: string | null; parte?: string | null } | null;
  treino?: { id?: string; nome: string; exercicios: number; feito: boolean; parte?: string | null } | null;
  /** Dias treinados nesta semana. */
  dias?: number;
  sessao?: { titulo: string; feitas: number; total: number } | null;
  cartoes?: number;
  /** A frente do primeiro cartão do dia. */
  primeiroCartao?: string;
  bloco?: { titulo: string; detalhe: string } | null;
  prova?: { nome: string; dias: number } | null;
  tarefas?: Item[];
  lembretes?: { id: string; texto: string; em: number }[];
  rotinas?: { id: string; nome: string; em: number }[];
  clima?: Pick<Clima, 'temperatura' | 'max' | 'min' | 'descricao' | 'horas' | 'chuvaHoje' | 'amanha'> | null;
  pc?: { ligado: boolean; telaCheiaDesde?: number | null; atualizacao?: string | null; alerta?: { titulo: string; detalhe: string } | null } | null;
  retomar?: { titulo: string; conversa: string } | null;
  /** Questões respondidas hoje. */
  questoes?: number;
}

/** O que ele viu e usou, por tipo, faixa do dia e semana/fim de semana. `s`: vezes seguidas sem usar. */
export interface MemoriaPalco { uso: Record<string, { v: number; u: number; s: number }>; menos: Record<string, number>; fixo: TipoPalco | null }
export const MEMORIA_VAZIA: MemoriaPalco = { uso: {}, menos: {}, fixo: null };

export const CORES_DA_CENA: Record<CenaPalco, readonly [string, string, string]> = {
  treino: ['#2FAE77', '#12694A', '#0A342A'],
  estudo: ['#8468D8', '#4F3AA8', '#251D55'],
  chuva: ['#5B86B8', '#34537F', '#1A2945'],
  manha: ['#D98C42', '#A04A5A', '#3F3566'],
  pc: ['#3B7DE0', '#27409A', '#161E4A'],
  noite: ['#4B4A8F', '#26264F', '#101126'],
  dia: ['#2C97A6', '#17596B', '#0D2B3B'],
};
/** A cor da linha de dentro e do botão principal, por cena. */
export const LUZ_DA_CENA: Record<CenaPalco, string> = {
  treino: '#7FE3AE', estudo: '#CFC1FF', chuva: '#B4D6F8', manha: '#FFD0A3', pc: '#A9C2EE', noite: '#C3C6FF', dia: '#FFD98A',
};

const MIN = 60_000, HORA = 60 * MIN, DIA = 24 * HORA;
const plural = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`;
const hhmm = (ms: number) => { const d = new Date(ms); return `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : ''}`; };
const meiaNoite = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
/** "48 min", "1 h 10". */
export function duracao(ms: number): string {
  const m = Math.max(1, Math.round(ms / MIN));
  // Espaço que não quebra: "1 h 24 min" fica junto no título.
  return (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`).replace(/ /g, '\u00a0');
}
const cronometro = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export type Faixa = 'madrugada' | 'manha' | 'tarde' | 'noite';
export function faixaDe(ms: number): Faixa { const h = new Date(ms).getHours(); return h < 5 ? 'madrugada' : h < 12 ? 'manha' : h < 18 ? 'tarde' : 'noite'; }
const NOME_DA_FAIXA: Record<Faixa, string> = { madrugada: 'de madrugada', manha: 'de manhã', tarde: 'à tarde', noite: 'à noite' };
const chave = (t: TipoPalco, ms: number) => `${t}|${faixaDe(ms)}|${[0, 6].includes(new Date(ms).getDay()) ? 'f' : 's'}`;

/** A primeira hora com chuva entre as próximas (até 6 h). */
export function horaDaChuva(c: EntradaPalco['clima']): number | null { return c?.horas?.find((h) => h.chuva)?.hora ?? null; }

type Candidata = OpcaoPalco & { base: number; vivo?: boolean };

function candidatas(e: EntradaPalco): Candidata[] {
  const { agora } = e;
  const h = new Date(agora).getHours();
  const saida: Candidata[] = [];
  const por = (c: Candidata | null | false | undefined) => { if (c) saida.push(c); };
  const noite = h >= 21 || h < 4;

  const t = e.treinando;
  const resta = t?.descansoAte ? t.descansoAte - agora : 0;
  por(t && {
    tipo: 'treinando', cena: 'treino', arte: 'corpo', parte: t.parte, base: 200, vivo: true, porque: resta > 0 ? 'Descanso' : 'Treino em andamento',
    ...(resta > 0 ? { grande: cronometro(resta), medida: Math.min(1, resta / 1000 / Math.max(1, t.descansoTotal ?? 60)) } : { medida: (t.serie - 1) / t.series }),
    titulo: t.exercicio,
    detalhe: `Série ${t.serie} de ${t.series}.${t.anterior ? ` Última vez: ${t.anterior}.` : ''}`,
    // Os botões são os do treino inteiro (painelDoTreino), desenhados por cada tela.
    botoes: [],
  });

  // O compromisso mais perto: tarefa com hora ou lembrete, de 2 h atrás até o fim do dia.
  const fim = meiaNoite(agora) + DIA;
  const comHora = [
    ...(e.tarefas ?? []).filter((x) => x.prazo && !x.semHora).map((x) => ({ id: x.id, texto: x.texto, em: x.prazo!, tarefa: true })),
    ...(e.lembretes ?? []).map((x) => ({ ...x, tarefa: false })),
  ].filter((x) => x.em > agora - 2 * HORA && x.em < fim).sort((a, b) => a.em - b.em);
  const perto = comHora[0];
  if (perto) {
    const falta = perto.em - agora;
    por({
      tipo: 'compromisso', cena: 'dia', arte: 'calendario', vivo: falta < 90 * MIN,
      base: falta < 0 ? 72 : falta < 90 * MIN ? 95 - falta / MIN / 5 : 40,
      porque: falta < 0 ? `Passou há ${duracao(-falta)}` : falta < MIN ? 'É agora' : `Falta ${duracao(falta)}`,
      // A linha fecha conforme a hora chega: começa 6 horas antes.
      grande: hhmm(perto.em), medida: Math.min(1, Math.max(0, 1 - falta / (6 * HORA))), ceu: perto.em,
      titulo: perto.texto, detalhe: '',
      botoes: [perto.tarefa ? { texto: 'Feito', acao: `concluir:${perto.id}` } : { texto: 'Ver o dia', acao: 'abrir:hoje' }],
    });
  }

  por(e.sessao && {
    tipo: 'sessao', cena: 'estudo', arte: 'livro', base: 60, porque: 'Você parou no meio',
    medida: e.sessao.feitas / e.sessao.total,
    titulo: e.sessao.titulo, detalhe: `Faltam ${e.sessao.total - e.sessao.feitas} de ${e.sessao.total} questões.`,
    botoes: [{ texto: 'Continuar', acao: 'abrir:sessao' }],
  });

  por(!t && e.treino && !e.treino.feito && {
    tipo: 'treino', cena: 'treino', arte: 'corpo', parte: e.treino.parte, base: h >= 17 && h < 22 ? 50 : noite ? 18 : 36, porque: 'O treino da vez',
    titulo: e.treino.nome,
    detalhe: plural(e.treino.exercicios, 'exercício', 'exercícios'),
    botoes: [{ texto: 'Começar', acao: e.treino.id ? `comecar:${e.treino.id}` : 'abrir:academia' }],
  });

  const prova = e.prova && e.prova.dias >= 0 && e.prova.dias <= 60 ? ` ${e.prova.nome} ${e.prova.dias === 0 ? 'é hoje' : `em ${plural(e.prova.dias, 'dia', 'dias')}`}.` : '';
  por(!!e.cartoes && {
    tipo: 'cartoes', cena: 'estudo', arte: 'cartas', base: 36 + Math.min(12, e.cartoes / 2), porque: 'Hora de rever',
    grande: String(e.cartoes), trecho: e.primeiroCartao, titulo: `${e.cartoes === 1 ? 'cartão' : 'cartões'} para hoje`, detalhe: `Uns ${Math.max(1, Math.round(e.cartoes * 0.4))} min`,
    botoes: [{ texto: 'Começar', acao: 'abrir:cartoes' }],
  });
  por(e.bloco && {
    tipo: 'estudo', cena: 'estudo', arte: 'livro', base: h >= 13 && h < 21 ? 40 : 28, porque: 'Do seu plano de estudo',
    titulo: e.bloco.titulo, detalhe: `${e.bloco.detalhe}${prova}`,
    botoes: [{ texto: 'Estudar', acao: 'abrir:estudo' }],
  });

  const chove = horaDaChuva(e.clima);
  por(chove !== null && h >= 5 && h < 21 && {
    tipo: 'chuva', cena: 'chuva', arte: 'chuva', base: h < 11 ? 64 : 42, porque: 'Previsão', ceu: agora,
    titulo: chove === h ? 'Chove agora' : 'Leva o guarda-chuva',
    detalhe: chove === h ? 'E deve continuar' : `Chove às ${chove}h`,
    botoes: [{ texto: 'Ver previsão', acao: 'abrir:clima' }],
  });

  const deHoje = (e.tarefas ?? []).filter((x) => x.prazo && x.prazo < fim).length;
  const nHoje = deHoje + (e.lembretes ?? []).filter((x) => x.em < fim).length;
  por(h >= 5 && h < 11 && {
    tipo: 'manha', cena: 'manha', arte: 'sol', base: 44, porque: 'Começo do dia', ceu: agora,
    titulo: nHoje ? `${plural(nHoje, 'coisa', 'coisas')} para hoje` : 'Dia livre pela frente',
    detalhe: perto ? `Primeiro: ${perto.texto}, às ${hhmm(perto.em)}` : 'Nada com hora marcada',
    botoes: [{ texto: 'Ver o dia', acao: 'abrir:hoje' }],
  });

  const cheia = e.pc?.telaCheiaDesde;
  por(e.aparelho === 'celular' && !!cheia && {
    tipo: 'jogando', cena: 'pc', arte: 'pc', base: 62, porque: 'No PC',
    titulo: `Jogando há ${duracao(agora - cheia)}`, detalhe: 'Os avisos esperam você sair do jogo.',
    botoes: [{ texto: 'Ver a tela', acao: 'abrir:espelho' }],
  });
  por(e.pc?.alerta && {
    tipo: 'alerta', cena: 'pc', arte: 'pc', base: 39, porque: 'O PC pede atenção',
    titulo: e.pc.alerta.titulo, detalhe: e.pc.alerta.detalhe, botoes: [{ texto: 'Resolver', acao: 'abrir:saude' }],
  });
  por(!!e.pc?.atualizacao && {
    tipo: 'atualizacao', cena: 'pc', arte: 'pc', base: 34, porque: 'Baixada e pronta',
    titulo: `ELYSIUM ${e.pc.atualizacao} no PC`, detalhe: 'Leva menos de um minuto e o app volta sozinho.', botoes: [{ texto: 'Instalar', acao: 'atualizar' }],
  });
  por(e.retomar && {
    tipo: 'retomar', cena: 'dia', arte: 'cartas', base: 38, porque: 'Conversa que ficou aberta',
    titulo: e.retomar.titulo, detalhe: 'Dá para continuar de onde parou.', botoes: [{ texto: 'Continuar', acao: `conversa:${e.retomar.conversa}` }],
  });

  // Fim do dia: o que vem amanhã (de madrugada, "amanhã" já é o dia que começou).
  const amanhaIni = h < 4 ? meiaNoite(agora) : fim;
  const amanha = (e.tarefas ?? []).filter((x) => x.prazo && x.prazo >= amanhaIni && x.prazo < amanhaIni + DIA).sort((a, b) => a.prazo! - b.prazo!);
  const primeira = amanha.find((x) => !x.semHora);
  const rendeu = [e.treino?.feito ? 'treino' : '', e.questoes ? plural(e.questoes, 'questão', 'questões') : ''].filter(Boolean).join(' e ');
  por(noite && {
    tipo: 'noite', cena: 'noite', arte: 'lua', base: 48, porque: primeira ? 'Amanhã começa às' : 'Fim do dia', ceu: primeira?.prazo ?? agora,
    ...(primeira ? { grande: hhmm(primeira.prazo!) } : {}),
    titulo: primeira ? primeira.texto : amanha.length ? `${plural(amanha.length, 'coisa', 'coisas')} para amanhã` : 'Amanhã está livre',
    detalhe: rendeu ? `Hoje rendeu: ${rendeu}` : 'Bom descanso',
    botoes: [e.pc?.ligado ? { texto: 'Desligar o PC', acao: 'desligar' } : { texto: 'Ver amanhã', acao: 'abrir:hoje' }],
  });

  por({
    tipo: 'conversa', cena: noite ? 'noite' : h < 11 ? 'manha' : 'dia', arte: noite ? 'lua' : 'sol', base: 4, porque: 'Agora', ceu: agora,
    titulo: 'Tudo em dia', detalhe: 'Nada pedindo sua atenção', botoes: [{ texto: 'Falar com a Ely', acao: 'abrir:chat' }],
  });
  return saida;
}

/** Quanto o costume soma ou tira. Sem história vale 5; usado sempre chega perto de 30; ignorado cai. */
export function pontosDoUso(m: MemoriaPalco, t: TipoPalco, agora: number): number {
  const x = m.uso[chave(t, agora)];
  return x ? (30 * (x.u + 0.5)) / (x.v + 3) - Math.min(18, x.s * 1.5) : 5;
}

/** As até 3 opções do palco, da mais importante para a menos. A primeira é a que aparece. */
export function escolherPalco(e: EntradaPalco, m: MemoriaPalco = MEMORIA_VAZIA): OpcaoPalco[] {
  return candidatas(e)
    .filter((c) => c.vivo || c.tipo === m.fixo || (m.menos[c.tipo] ?? 0) <= e.agora)
    .map((c) => ({ c, p: c.base + pontosDoUso(m, c.tipo, e.agora) + (c.tipo === m.fixo ? 150 : 0) }))
    .sort((a, b) => b.p - a.p)
    .slice(0, 3)
    .map(({ c: { base: _b, vivo: _v, ...o } }) => {
      const x = m.uso[chave(o.tipo, e.agora)];
      const costume = x && x.u >= 3 && x.u / x.v >= 0.5 && !['treinando', 'compromisso', 'jogando', 'sessao'].includes(o.tipo);
      // "Amanhã começa às" faz parte da frase: não vira o motivo.
      if (o.tipo === 'noite' && o.grande) return o;
      return m.fixo === o.tipo && o.tipo !== 'treinando' ? { ...o, porque: 'Fixado por você' } : costume ? { ...o, porque: `Você costuma usar ${NOME_DA_FAIXA[faixaDe(e.agora)]}` } : o;
    });
}

/**
 * O texto anda (o descanso corre), mas a ordem não muda enquanto ele olha: `ordem` é a da abertura.
 * Se o que estava ali acabou, entra o próximo.
 */
export function manterOrdem(ordem: readonly TipoPalco[], e: EntradaPalco, m: MemoriaPalco = MEMORIA_VAZIA): OpcaoPalco[] {
  const todas = candidatas(e);
  const fica = ordem.flatMap((t) => { const c = todas.find((x) => x.tipo === t); return c ? [c.tipo] : []; });
  const agora = escolherPalco(e, m);
  if (!fica.length) return agora;
  return fica.map((t) => { const ja = agora.find((x) => x.tipo === t); if (ja) return ja; const { base: _b, vivo: _v, ...o } = todas.find((x) => x.tipo === t)!; return o; });
}

/** Abriu a Início e viu esta opção. Depois de 40 vezes conta pela metade: costume antigo se apaga. */
export function viuPalco(m: MemoriaPalco, t: TipoPalco, agora: number): MemoriaPalco {
  const k = chave(t, agora), x = m.uso[k] ?? { v: 0, u: 0, s: 0 };
  const n = { v: x.v + 1, u: x.u, s: x.s + 1 };
  return { ...m, uso: { ...m.uso, [k]: n.v > 40 ? { v: Math.round(n.v / 2), u: Math.round(n.u / 2), s: n.s } : n } };
}
/** Tocou num botão dela (mesmo sem ser a primeira). */
export function usouPalco(m: MemoriaPalco, t: TipoPalco, agora: number): MemoriaPalco {
  const k = chave(t, agora), x = m.uso[k] ?? { v: 1, u: 0, s: 0 };
  return { ...m, uso: { ...m.uso, [k]: { v: Math.max(x.v, x.u + 1), u: x.u + 1, s: 0 } } };
}
/** "Menos disso": some por duas semanas (o que está acontecendo agora continua valendo). */
export function menosPalco(m: MemoriaPalco, t: TipoPalco, agora: number): MemoriaPalco {
  return { ...m, menos: { ...m.menos, [t]: agora + 14 * DIA }, fixo: m.fixo === t ? null : m.fixo };
}
export function fixarPalco(m: MemoriaPalco, t: TipoPalco): MemoriaPalco {
  const { [t]: _fora, ...menos } = m.menos;
  return { ...m, menos, fixo: m.fixo === t ? null : t };
}
/** Lê o que estava gravado, sem confiar no formato. */
export function lerMemoria(bruto: string | null): MemoriaPalco {
  try { const x = JSON.parse(bruto ?? '') as MemoriaPalco; return { uso: x.uso ?? {}, menos: x.menos ?? {}, fixo: x.fixo ?? null }; } catch { return MEMORIA_VAZIA; }
}

// ---------- Seu dia ----------

export type AreaDoDia = 'planos' | 'hoje' | 'pc';
export interface PontoDoDia { x: number; texto: string; hora: string; area: AreaDoDia; passou: boolean; mais: number }
/** A linha do tempo de hoje. Pontos quase juntos viram um só ("+1"), para os nomes não se atropelarem. */
export function linhaDoDia(e: Pick<EntradaPalco, 'agora' | 'tarefas' | 'lembretes' | 'rotinas'>): { agora: number; pontos: PontoDoDia[]; semHora: number } {
  const ini = meiaNoite(e.agora), fim = ini + DIA;
  const itens = [
    ...(e.tarefas ?? []).filter((x) => x.prazo && !x.semHora).map((x) => ({ em: x.prazo!, texto: x.texto, area: 'hoje' as const })),
    ...(e.lembretes ?? []).map((x) => ({ em: x.em, texto: x.texto, area: 'planos' as const })),
    ...(e.rotinas ?? []).map((x) => ({ em: x.em, texto: x.nome, area: 'pc' as const })),
  ].filter((x) => x.em >= ini && x.em < fim).sort((a, b) => a.em - b.em);
  const de = Math.min(6 * HORA, ...itens.map((x) => x.em - ini), e.agora - ini);
  const lugar = (ms: number) => Math.round(4 + (92 * (ms - ini - de)) / (DIA - de));
  const pontos: PontoDoDia[] = [];
  for (const i of itens) {
    const x = lugar(i.em), ult = pontos[pontos.length - 1], passou = i.em < e.agora;
    if (ult && x - ult.x < 20) {
      ult.mais++;
      // O que ainda vem interessa mais do que o que já foi.
      if (ult.passou && !passou) Object.assign(ult, { x, texto: i.texto, hora: hhmm(i.em), area: i.area, passou });
    } else pontos.push({ x, texto: i.texto, hora: hhmm(i.em), area: i.area, passou, mais: 0 });
  }
  return { agora: lugar(e.agora), pontos, semHora: (e.tarefas ?? []).filter((x) => x.semHora ? x.prazo! < fim : !x.prazo).length };
}

/** O que tem hora hoje, um por um, na ordem do relógio (23/12: a Início mostra os nomes inteiros). */
export function agendaDeHoje(e: Pick<EntradaPalco, 'agora' | 'tarefas' | 'lembretes' | 'rotinas'>): { id: string; em: number; hora: string; texto: string; area: AreaDoDia; passou: boolean }[] {
  const ini = meiaNoite(e.agora), fim = ini + DIA;
  return [
    ...(e.tarefas ?? []).filter((x) => x.prazo && !x.semHora).map((x) => ({ id: `t${x.id}`, em: x.prazo!, texto: x.texto, area: 'hoje' as const })),
    ...(e.lembretes ?? []).map((x) => ({ id: `l${x.id}`, em: x.em, texto: x.texto, area: 'planos' as const })),
    ...(e.rotinas ?? []).map((x) => ({ id: `r${x.id}`, em: x.em, texto: x.nome, area: 'pc' as const })),
  ].filter((x) => x.em >= ini && x.em < fim).sort((a, b) => a.em - b.em).map((x) => ({ ...x, hora: hhmm(x.em), passou: x.em < e.agora }));
}

/** A frase embaixo da saudação: a da Ely, se for de hoje e recente; senão, uma com o que está à mão. */
export function fraseDoTopo(e: EntradaPalco, daEly?: { frase: string; geradoEm: number } | null): string {
  if (daEly?.frase && e.agora - daEly.geradoEm < 3 * HORA && faixaDe(daEly.geradoEm) === faixaDe(e.agora)) return daEly.frase;
  const dia = linhaDoDia(e), falta = dia.pontos.filter((p) => !p.passou).reduce((n, p) => n + 1 + p.mais, 0);
  if (e.treinando) return 'Foco no treino, o resto espera.';
  if (falta) return `Ainda ${falta === 1 ? 'tem 1 coisa' : `tem ${falta} coisas`} com hora hoje.`;
  if (e.treino && !e.treino.feito) return 'Nada com hora marcada. Bom dia para treinar.';
  return 'Nada com hora marcada para o resto do dia.';
}
