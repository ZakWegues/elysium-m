import { cartoesDeHoje, diaDe, feitoHoje, proximaFase, temaDoDia } from './estudoSessao';
import { ehHoje } from './hojeNova';
import type { EntradaPalco } from './palco';
import { parteDoTexto, parteDoTreino } from './partesDoCorpo';
import type { Clima, CopiaAcademia, CopiaEstudo, PainelHoje, Plano, ProvaEstudo, Sugestao } from './rpc';
import { diasTreinados } from './semanaDeTreino';
import { andamentoDoPalco, type TreinoAtivo } from './treinoAtivo';

/**
 * 22/12 — junta o que o aparelho já sabe (treino, estudo, dia, clima, PC) no formato do palco. Pura e
 * igual nos dois (vai para o PC por scripts/copiar-do-celular.mjs).
 */
export function montarEntrada({ agora, aparelho, academia, ativo, estudo, sessao, prova, painel, planos, clima, sugestoes, pc }: {
  agora: number; aparelho: EntradaPalco['aparelho'];
  academia: CopiaAcademia | null; ativo: TreinoAtivo | null;
  /** null enquanto não abriu a cópia do Estudo. */
  estudo: CopiaEstudo | null;
  sessao: { titulo: string; questoes: readonly unknown[]; resp: Record<string, unknown> } | null;
  prova: ProvaEstudo;
  painel: PainelHoje | null; planos: Plano[] | null; clima: Clima | null; sugestoes: Sugestao[];
  pc: { ligado: boolean; telaCheiaDesde: number | null };
}): EntradaPalco {
  const doDia = painel && ehHoje(painel.geradoEm, agora) ? painel : null;
  const vez = academia?.treinos.find((t) => t.id === academia.vez) ?? academia?.treinos[0];
  const doPainel = doDia?.paraHoje?.treino ?? null;
  const daFicha = doPainel ? academia?.treinos.find((t) => t.id === doPainel.id) : vez;
  const ficha = daFicha && { id: daFicha.id };
  const treinou = !!academia?.historico.some((t) => diaDe(t.inicio) === diaDe(agora));
  const andamento = ativo ? andamentoDoPalco(ativo, academia) : null;
  const etec = planos?.find((p) => p.id === painel?.paraHoje?.etec?.plano);
  const doPlano = doDia?.paraHoje?.estudo?.find((b) => !b.feito);
  const tema = estudo && temaDoDia(estudo, agora);
  const fase = estudo && proximaFase(prova, estudo.datas, agora);
  const respondidas = Object.keys(sessao?.resp ?? {}).length;
  const paraRever = estudo ? cartoesDeHoje(estudo, agora) : [];
  const conversa = sugestoes.find((s) => s.acao?.conversa);
  return {
    agora, aparelho,
    treinando: andamento && { ...andamento, parte: parteDoTreino(ativo!, academia) },
    treino: doPainel ? { ...ficha, nome: doPainel.nome, exercicios: doPainel.exercicios, feito: doPainel.feito || treinou, parte: daFicha ? parteDoTreino(daFicha, academia) : parteDoTexto(doPainel.nome) }
      : vez ? { ...ficha, nome: vez.nome, exercicios: vez.exercicios.length, feito: treinou, parte: parteDoTreino(vez, academia) } : null,
    dias: academia ? diasTreinados(academia.historico, agora).filter((d) => d.treinou).length : undefined,
    sessao: sessao && respondidas && respondidas < sessao.questoes.length ? { titulo: sessao.titulo, feitas: respondidas, total: sessao.questoes.length } : null,
    cartoes: paraRever.length,
    primeiroCartao: paraRever[0]?.frente,
    bloco: !estudo || !tema ? null : doPlano ? { titulo: doPlano.titulo, detalhe: doPlano.detalhe } : feitoHoje(estudo, 'tema', agora) ? null : { titulo: tema.nome, detalhe: `Tema do dia, ${tema.nomeMateria}, 20 min.` },
    prova: fase && { nome: fase.prova.nome, dias: fase.dias },
    tarefas: [
      ...(painel?.tarefas ?? []).filter((t) => !t.feita),
      ...(etec?.itens ?? []).filter((i) => !i.feito && i.prazo).map((i) => ({ id: `etec/${etec!.id}/${i.id}`, texto: i.titulo, prazo: i.prazo, semHora: true })),
    ],
    lembretes: painel?.lembretes ?? [],
    rotinas: doDia?.rotinasHoje ?? [],
    clima,
    pc: {
      ligado: pc.ligado, telaCheiaDesde: pc.ligado ? pc.telaCheiaDesde : null,
      atualizacao: pc.ligado ? doDia?.elysium?.atualizacaoPronta ?? null : null,
      alerta: pc.ligado ? doDia?.alertas[0] ?? null : null,
    },
    retomar: pc.ligado && conversa ? { titulo: conversa.texto, conversa: conversa.acao!.conversa! } : null,
    questoes: (estudo?.historico ?? []).filter((h) => diaDe(h.em) === diaDe(agora)).reduce((n, h) => n + h.n, 0),
  };
}
