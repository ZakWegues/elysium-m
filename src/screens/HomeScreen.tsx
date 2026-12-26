import { avisar } from '../lib/aviso';
import { climaDoAparelho, lerClima } from '../lib/clima';
import { useFolgaDaBarra } from '../lib/folgaBarra';
import { useRolagemDaBarra } from '../lib/barraRolagem';
import { lembrado, lembrar } from '../lib/conexao/cache';
import { AtualizadoHa } from '../components/ui/AtualizadoHa';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler, Pressable, RefreshControl,
  StyleSheet, View,
} from 'react-native';
import Animated, { FadeInDown, FadeOut, useAnimatedRef } from 'react-native-reanimated';
import { Icone } from '../components/Icone';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pairing } from '../lib/pairing';
import { AuthError } from '../lib/api';
import {
  callRpc, PowerOperation, Sugestao,
} from '../lib/rpc';
import { confirmDestructive } from '../lib/confirm';
import { errMessage } from '../lib/errors';
import { openTelemetryStream, TelemetryFrame, TelemetryStatus } from '../lib/telemetry';
import { useTheme } from '../theme';
import { SoEstePedaco } from '../components/ErrorBoundary';
import { Card, Esqueleto, GlassCircle, ScreenHeader, Sheet, Text, useFolgaDoTopo } from '../components/ui';
import { haptica } from '../lib/haptica';
import BuscaPanel from './BuscaPanel';
import AvisoAtualizacao from '../components/AvisoAtualizacao';
import { CARDS, TAMS } from './inicio/cards';
import { CARDS_PADRAO, CHAVE_AGENDAMENTO, CHAVE_CARDS, CHAVE_CARDS_GRADE, Ctx, Dados } from './inicio/tipos';
import { CHAVE_LAYOUT_V2, layoutV3, migrarLayout } from '../lib/layoutInicio';
import { Palco } from '../components/inicio/Palco';
import { Grade } from '../components/inicio/Grade';
import { Miudo } from '../components/inicio/CartoesColoridos';
import { lerArranjo, type Tam } from '../lib/gradeInicio';
import { useEntradaPalco } from '../components/inicio/useEntradaPalco';
import { carregarAcademia, definirAtivo, useAcademia } from '../lib/academiaLocal';
import { instalarNoPc } from '../lib/atualizacao';
import { carregarEstudo } from '../lib/estudoLocal';
import { carregarHojeOffline, mudarHoje, sincronizarHoje } from '../lib/hojeOffline';
import { irPara } from '../lib/irPara';
import { useMusicaAgora } from '../lib/musicaAgora';
import type { AcaoPalco } from '../lib/palco';
import { montarAtivo } from '../lib/treinoAtivo';
import { listSessions } from '../lib/chatHistoryStore';
import { listMessages } from '../lib/mailbox';
import { EstadoPcLinha } from '../components/EstadoPc';
import { useAoReativar, useAVista } from '../components/AbaViva';
import { avisarTokenRecusado } from '../lib/erroRpc';

/** O nome do dono, copiado da config do PC (fase 13). Chave nova, nada renomeado. */
import { CHAVE_NOME } from './inicio/tipos';
/**
 * Tela inicial: um catálogo de cards, não uma tela fixa.
 *
 * A versão anterior tinha header, player, quatro atalhos, métricas, lembretes e energia —
 * nessa ordem, sempre. Agora cada card se declara num registro, sabe o que precisa buscar,
 * e pode ser ligado, desligado e arrastado para outro lugar. É o espelho do que o desktop
 * ganhou no mesmo bloco, e os dois leem pelos mesmos métodos RPC.
 *
 * ⚠️ O arrasto usa `react-native-gesture-handler` + `reanimated`, e isso é uma REVERSÃO
 * deliberada do bloco 24, que proibia as duas por serem nativas — proibição que existia
 * porque tudo precisava viajar por OTA. Com o APK novo já obrigatório, o motivo caiu.
 *
 * O que se ganha aqui em concreto: o dedo, a posição do card e a altura do redimensionamento
 * vivem na thread de UI. Antes cada quadro de arrasto era uma volta pela thread de JS, que
 * nesta tela é a mais ocupada do app — telemetria por WebSocket, re-sorteio das bolhas a
 * cada 120 ms e o tique do Spotify a cada 400 ms, todos disparando `setState`.
 */

type Props = {
  pairing: Pairing;
  onNavigate: (screen: 'chat' | 'control' | 'rotinas') => void;
  onOpenPlayer: () => void;
  /** A busca (lupa do cabeçalho) abre conversas salvas e manda perguntas pro chat. */
  onOpenConversation: (id: string) => void;
  onPerguntar: (texto: string) => void;
  onAbrirCaixa?: () => void;
  /** Abre o ELYSIUM no PC, com a ilha contando o tempo. */
  onAcordarPc?: () => void;
  onUnpair: () => void;
  /** Muda quando um widget pede a lupa (elysium://busca); zero na montagem. */
  pedidoBusca?: number;
};

/** 24/12: um catálogo e um arranjo só; o design (Ajustes, Aparência) muda a pele, nunca o que dá para fazer. */
export default function HomeScreen({
  pairing,
  onNavigate,
  onOpenPlayer,
  onOpenConversation,
  onPerguntar,
  onAbrirCaixa,
  onAcordarPc,
  onUnpair,
  pedidoBusca,
}: Props) {
  const { palette, tokens } = useTheme();
  const folgaDaBarra = useFolgaDaBarra();
  // 30/10: rolar para baixo esconde os nomes da barra de abas (como no Nuvio).
  const aoRolar = useRolagemDaBarra();
  const [buscaAberta, setBuscaAberta] = useState(false);
  useEffect(() => { if (pedidoBusca) setBuscaAberta(true); }, [pedidoBusca]);
  const [telemetria, setTelemetria] = useState<TelemetryFrame | null>(null);
  const [status, setStatus] = useState<TelemetryStatus>('connecting');
  /** 31/10: o último JSON guardado do Início — só grava de novo quando muda. */
  const guardadoJson = useRef("");
  const [dados, setDados] = useState<Dados>({
    telemetria: null, lembretes: [], sugestoes: [], clima: null,
    processos: [], discos: [], transferencia: '', saude: null, foco: null, aprendi: null, hoje: null, listas: null, timers: null, telaCheiaDesde: null,
    conversas: null, rotinas: null, agenda: null, memoria: null, programas: null, recados: null, avisos: null,
  });
  const [ocupado, setOcupado] = useState(false);
  // Os cards fora do padrão entram na ordem já desligados — senão ligá-los em Personalizar não os mostraria.
  const [ordem, setOrdem] = useState<string[]>(() => CARDS_PADRAO.concat(Object.keys(CARDS).filter(id => !CARDS_PADRAO.includes(id))));
  const [ocultos, setOcultos] = useState<string[]>(() => Object.keys(CARDS).filter(id => !CARDS_PADRAO.includes(id)));
  const [editando, setEditando] = useState(false);
  /** O tamanho de cada widget na grade; sem entrada, o de fábrica. */
  const [tams, setTams] = useState<Record<string, Tam>>({});
  const [escolhendo, setEscolhendo] = useState(false);
  const rolagem = useAnimatedRef<Animated.ScrollView>();
  useEffect(() => {
    if (!editando) return;
    const s = BackHandler.addEventListener('hardwareBackPress', () => { setEditando(false); return true; });
    return () => s.remove();
  }, [editando]);
  /** Verdadeiro só enquanto um dedo está de fato arrastando um card. Ver `Grade`. */
  const [arrastando, setArrastando] = useState(false);
  /** Epoch ms do desligamento marcado, ou `null`. Ver `gravarAgendamento`. */
  const [agendado, setAgendado] = useState<number | null>(null);

  // Lê o agendamento guardado e descarta o que já venceu — um horário no passado só
  // deixaria um aviso mentiroso na tela.
  useEffect(() => {
    AsyncStorage.getItem(CHAVE_AGENDAMENTO())
      .then(bruto => {
        const quando = Number(bruto);
        if (bruto && Number.isFinite(quando) && quando > Date.now()) setAgendado(quando);
        else if (bruto) AsyncStorage.removeItem(CHAVE_AGENDAMENTO()).catch(() => { /* best-effort */ });
      })
      .catch(err => console.warn('[energia] não consegui ler o agendamento', err));
  }, []);

  // Enquanto há desligamento marcado, o card mostra quanto falta. Sem este tique a conta
  // só mudaria quando alguma outra coisa redesenhasse a tela.
  //
  // ⚠️ O contador precisa ser um estado SEPARADO: `setAgendado(v => v)` não redesenha
  // nada, porque o React descarta a atualização quando o valor novo é idêntico ao atual.
  const [, tique] = useState(0);
  useEffect(() => {
    if (agendado === null) return;
    const t = setInterval(() => {
      if (agendado <= Date.now()) setAgendado(null);
      else tique(n => n + 1);
    }, 30_000);
    return () => clearInterval(t);
  }, [agendado]);

  // Aba escondida (08/10, abas vivas) não segura um WebSocket de telemetria aberto à toa.
  const ativa = useAVista();
  useEffect(() => (ativa ? openTelemetryStream(pairing, setTelemetria, setStatus) : undefined),
    [ativa, pairing.activeIp, pairing.port, pairing.token]);

  // ── ordem gravada
  useEffect(() => {
    (async () => {
      try {
        // Fase 22: a migração única para os cinco cards novos (lib/layoutInicio.ts).
        const [flag, salvoBruto] = await Promise.all([AsyncStorage.getItem(CHAVE_LAYOUT_V2), AsyncStorage.getItem(CHAVE_CARDS)]);
        const mig = migrarLayout(flag, salvoBruto);
        if (mig.apagarSalvo) await AsyncStorage.removeItem(CHAVE_CARDS);
        if (mig.gravarFlag) await AsyncStorage.setItem(CHAVE_LAYOUT_V2, '1');
        const bruto = (await AsyncStorage.getItem(CHAVE_CARDS_GRADE)) ?? mig.usar;
        if (!bruto) return;
        const lido = JSON.parse(bruto) as { ordem?: string[]; ocultos?: string[]; fixos?: string[]; tamanhos?: Record<string, { col?: number; alt?: number }>; versao?: number };
        // Nasce do arranjo que ele já tinha e, daí em diante, tem o seu (o antigo fica guardado).
        const antes = (lido.versao ?? 0) >= 3 ? lido : layoutV3({ ...lido, ordem: lido.ordem ?? [], ocultos: lido.ocultos ?? [] });
        const a = lerArranjo(antes, TAMS, CARDS_PADRAO);
        setOrdem(a.ordem); setOcultos(a.ocultos); setTams(a.tam);
      } catch { /* fica com o padrão */ }
    })();
  }, []);

  const gravar = useCallback(async (o: string[], oc: string[], tg: Record<string, Tam> = tams) => {
    try { await AsyncStorage.setItem(CHAVE_CARDS_GRADE, JSON.stringify({ versao: 4, ordem: o, ocultos: oc, tam: tg })); } catch { /* segue com o que está na tela */ }
  }, [tams]);

  // Nada de `animarProximoLayout` antes do `setState`: o `LayoutAnimation` era no-op na
  // Nova Arquitetura (§14) e nenhuma destas transições chegava a acontecer. Quem anima
  // agora é o `layout={LAYOUT}` na própria view, junto do `entering`/`exiting`.
  function alternarCard(id: string, ligado: boolean) {
    const novos = ligado ? [...ocultos, id] : ocultos.filter(x => x !== id);
    setOcultos(novos);
    gravar(ordem, novos);
  }

  function voltarAoPadrao() {
    setOrdem(CARDS_PADRAO.concat(Object.keys(CARDS).filter(id => !CARDS_PADRAO.includes(id))));
    setOcultos(Object.keys(CARDS).filter(id => !CARDS_PADRAO.includes(id)));
    setTams({});
    AsyncStorage.removeItem(CHAVE_CARDS_GRADE).catch(() => { /* best-effort */ });
  }

  const visiveis = useMemo(() => ordem.filter((id) => id in CARDS && !ocultos.includes(id)), [ordem, ocultos]);

  /** A primeira volta do `carregar` terminou: antes disso os cards mostram esqueleto (bloco 92). */
  const [primeiraLeitura, setPrimeiraLeitura] = useState(false);

  // ── busca: só o que os cards visíveis pedem
  const { musica, lerDoPc, tocarOuPausar, pular, irPara: irNaMusica } = useMusicaAgora(pairing);
  const carregar = useCallback(async () => {
    const precisa = new Set(visiveis.flatMap(id => CARDS[id].precisa));
    const d: Partial<Dados> = {};
    const jobs: Promise<void>[] = [];
    // Cada fonte falha por conta própria: o clima sem rede ou o Spotify deslogado não
    // podem derrubar a tela inteira, que é o que um `Promise.all` cru faria.
    const puxar = async <K extends keyof Dados>(k: K, fn: () => Promise<Dados[K]>) => {
      try { d[k] = await fn(); } catch { /* fonte muda */ }
    };

    if (precisa.has('lembretes')) jobs.push(puxar('lembretes', async () =>
      (await callRpc(pairing, 'reminders.list')).reminders
        .filter(r => !r.firedAt && r.dueAt > Date.now())
        .sort((a, b) => a.dueAt - b.dueAt)));
    // O destaque usa o clima, a conversa para continuar e a tela cheia do PC, com ou sem card deles.
    jobs.push(puxar('sugestoes', async () =>
      (await callRpc(pairing, 'suggestions.list')).suggestions));
    jobs.push(puxar('telaCheiaDesde', async () => (await callRpc(pairing, 'inicio.agora', {}, { timeoutMs: 9000 })).telaCheiaDesde));
    void lerDoPc();
    jobs.push(puxar('clima', async () => await lerClima(pairing).catch(climaDoAparelho)));
    if (precisa.has('processos')) jobs.push(puxar('processos', async () =>
      (await callRpc(pairing, 'system.processes')).processes
        .slice().sort((a, b) => (b.cpu ?? 0) - (a.cpu ?? 0))));
    if (precisa.has('discos')) jobs.push(puxar('discos', async () =>
      (await callRpc(pairing, 'system.disks')).disks));
    if (precisa.has('foco')) jobs.push(puxar('foco', async () => await callRpc(pairing, 'foco.status')));
    if (precisa.has('listas')) jobs.push(puxar('listas', async () => (await callRpc(pairing, 'listas.list')).listas));
    // O relógio do PC pode estar adiantado/atrasado em relação ao celular: guarda a diferença.
    if (precisa.has('timers')) jobs.push(puxar('timers', async () => { const r = await callRpc(pairing, 'timers.list'); return { lista: r.timers, diferenca: r.agora - Date.now() }; }));
    if (precisa.has('hoje')) jobs.push(puxar('hoje', async () => (await callRpc(pairing, 'resumo.dia', {}, { timeoutMs: 15000 })).texto));
    if (precisa.has('aprendi')) jobs.push(puxar('aprendi', async () => (await callRpc(pairing, 'memory.sugestoes')).sugestoes));
    if (precisa.has('saude')) jobs.push(puxar('saude', async () =>
      (await callRpc(pairing, 'system.saude', {}, { timeoutMs: 15000 })).itens));
    if (precisa.has('transferencia')) jobs.push(puxar('transferencia', async () =>
      (await callRpc(pairing, 'clipboard.get')).text));

    if (precisa.has('conversas')) jobs.push(puxar('conversas', async () => (await listSessions()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6).map(({ id, title, updatedAt, favorite }) => ({ id, title, updatedAt, favorite: !!favorite }))));
    if (precisa.has('rotinas')) jobs.push(puxar('rotinas', async () => (await callRpc(pairing, 'rotinas.list')).rotinas));
    if (precisa.has('agenda')) jobs.push(puxar('agenda', async () => (await callRpc(pairing, 'agenda.dia', { quando: 'hoje' })).eventos));
    if (precisa.has('memoria')) jobs.push(puxar('memoria', async () => (await callRpc(pairing, 'memory.list')).facts));
    if (precisa.has('programas')) jobs.push(puxar('programas', async () => (await callRpc(pairing, 'apps.list')).apps.map((a) => a.key)));
    if (precisa.has('recados')) jobs.push(puxar('recados', async () => (await listMessages(pairing)).slice(-6)));
    if (precisa.has('avisos')) jobs.push(puxar('avisos', async () => (await callRpc(pairing, 'system.avisos')).avisos));

    await Promise.all(jobs);
    setDados(prev => {
      const novo = { ...prev, ...d };
      // 26/10: o que veio do PC fica guardado (modo offline); sem nada novo, segue o guardado.
      if (Object.keys(d).length) {
        // 31/10: grava no aparelho só o que mudou (era a cada volta à aba, no meio da transição).
        const json = JSON.stringify(novo);
        if (json !== guardadoJson.current) { guardadoJson.current = json; void lembrar('inicio', novo); }
        setGuardadoEm(null);
      }
      return novo;
    });
    setPrimeiraLeitura(true);
  }, [pairing, visiveis, lerDoPc]);

  // 26/10: abre com o último estado guardado (sem esqueleto e sem tela vazia fora de casa).
  const [guardadoEm, setGuardadoEm] = useState<number | null>(null);
  useEffect(() => {
    void lembrado<Dados>('inicio').then((c) => {
      if (!c) return;
      setDados((prev) => ({ ...c.dados, ...Object.fromEntries(Object.entries(prev).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length) && v !== '')) }));
      setGuardadoEm(c.em);
      setPrimeiraLeitura(true);
    });
  }, [pairing]);

  // 22/12: o palco escolhe com o que o celular já guarda e refaz uma vez quando a rede responde.
  const [abertura, setAbertura] = useState(0);
  const [chegou, setChegou] = useState(0);
  const abrir = useCallback(async () => {
    await Promise.allSettled([carregarHojeOffline(), carregarAcademia(), carregarEstudo()]);
    setAbertura((v) => v + 1);
    const em = Date.now();
    await Promise.allSettled([carregar(), sincronizarHoje(pairing)]);
    if (Date.now() - em < 4000) setChegou((v) => v + 1);
  }, [carregar, pairing]);
  const abrirRef = useRef(abrir);
  abrirRef.current = abrir;
  useEffect(() => { void abrirRef.current(); }, [pairing]);
  // Ligou ou desligou um card: busca o que ele pede (a primeira leitura é a da abertura).
  const primeira = useRef(true);
  useEffect(() => { if (primeira.current) { primeira.current = false; return; } void carregar(); }, [carregar]);
  // Puxar para atualizar com o círculo de verdade (08/10): antes ficava fixo em "parado".
  const [puxando, setPuxando] = useState(false);
  // Voltou à Início: os cards se atualizam por trás, sem sumir.
  useAoReativar(() => { void abrir(); });

  // O nome vem da config do PC (fase 13): dado pessoal fica nos dados do app, nunca no
  // código. Guardado no aparelho para a saudação do Chat funcionar sem rede (01/11: a Início
  // não mostra mais a saudação no topo).
  useEffect(() => {
    callRpc(pairing, 'pairing.endpoints', {}, { timeoutMs: 5000 })
      .then((r) => {
        const n = (r.tratamento || r.nome || '').trim();
        AsyncStorage.setItem(CHAVE_NOME, n).catch(() => {});
      })
      .catch(() => { /* sem PC: fica o guardado */ });
  }, [pairing]);

  function tratarErro(err: unknown, contexto: string) {
    if (err instanceof AuthError) {
      // 401 não despareia mais sozinho (08/10) — ver lib/erroRpc.ts.
      avisarTokenRecusado();
      return;
    }
    avisar(`${contexto}: ${errMessage(err)}`);
  }

  async function energia(op: PowerOperation, label: string, aviso: string) {
    const ok = await confirmDestructive(`${label} o PC?`, aviso);
    if (ok !== 'confirmed') return;
    setOcupado(true);
    try {
      const res = await callRpc(pairing, 'power.control', { operation: op }, { confirmed: true });
      // Desligar imediato também é um desligamento pendente (o servidor usa 30 s de
      // padrão): sem registrar aqui, o cartão não ofereceria o botão de cancelar
      // justamente no caso em que a pessoa mais se arrepende.
      if (op === 'shutdown') await gravarAgendamento(Date.now() + 30_000);
      if (op === 'cancel') await gravarAgendamento(null);
      avisar(res.message);
    } catch (err) { tratarErro(err, `Não consegui ${label.toLowerCase()}`); }
    finally { setOcupado(false); }
  }

  /**
   * Agenda o desligamento do PC daqui a N segundos.
   *
   * Não inventa serviço nenhum: `power.control` já aceitava `delaySeconds` desde sempre e
   * ninguém no celular passava o campo — só o caminho da voz usava. O `shutdown.exe /t`
   * do Windows é quem segura o prazo, então o agendamento sobrevive ao app fechado e ao
   * celular sair de alcance, que é justamente o que se quer de um agendamento.
   */
  async function agendarDesligamento(segundos: number) {
    const quando = new Date(Date.now() + segundos * 1000);
    const ok = await confirmDestructive(
      'Agendar desligamento?',
      `O PC vai desligar às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. `
      + 'Trabalho não salvo se perde. Dá para cancelar por aqui até lá.',
    );
    if (ok !== 'confirmed') return;

    setOcupado(true);
    try {
      const res = await callRpc(
        pairing, 'power.control',
        { operation: 'shutdown', delaySeconds: segundos },
        { confirmed: true },
      );
      await gravarAgendamento(quando.getTime());
      avisar(res.message);
    } catch (err) { tratarErro(err, 'Não consegui agendar'); }
    finally { setOcupado(false); }
  }

  async function cancelarDesligamento() {
    setOcupado(true);
    try {
      const res = await callRpc(pairing, 'power.control', { operation: 'cancel' }, { confirmed: true });
      await gravarAgendamento(null);
      avisar(res.message);
    } catch (err) { tratarErro(err, 'Não consegui cancelar'); }
    finally { setOcupado(false); }
  }

  /**
   * Guarda o horário marcado no aparelho.
   *
   * ⚠️ É memória do CELULAR, não do PC: o Windows não expõe "há um desligamento
   * agendado?" de forma barata. Por isso o registro expira sozinho quando o horário
   * passa — assim um agendamento cancelado no próprio PC não fica fantasma na tela para
   * sempre. Chave nova, e criar chave é seguro; renomear é que não pode ir por OTA.
   */
  async function gravarAgendamento(quando: number | null) {
    setAgendado(quando);
    try {
      if (quando === null) await AsyncStorage.removeItem(CHAVE_AGENDAMENTO());
      else await AsyncStorage.setItem(CHAVE_AGENDAMENTO(), String(quando));
    } catch (err) { console.warn('[energia] não consegui guardar o agendamento', err); }
  }

  async function executarSugestao(s: Sugestao) {
    if (s.acao?.aba === 'chat' || s.acao?.aba === 'control') { onNavigate(s.acao.aba); return; }
    if (!s.acao?.metodo || s.acao.metodo.startsWith('__')) return;
    setOcupado(true);
    try {
      await callRpc(pairing, s.acao.metodo as never, s.acao.params as never);
      avisar(s.acao.aviso ?? 'Feito.');
      await carregar();
    } catch (err) { tratarErro(err, 'Não consegui executar'); }
    finally { setOcupado(false); }
  }

  async function criarLembrete(texto: string, quando: Date) {
    await callRpc(pairing, 'reminders.create', { text: texto, dueAt: quando.getTime() });
    await carregar();
  }

  const online = status === 'open';
  const { copia: academia, ativo } = useAcademia();
  const entrada = useEntradaPalco({ clima: dados.clima, sugestoes: dados.sugestoes, telaCheiaDesde: dados.telaCheiaDesde, ligado: true });

  /** Os botões do palco: o que dá para fazer ali acontece ali; o resto abre no lugar certo. */
  async function agirNoPalco(acao: AcaoPalco) {
    const [tipo, ...resto] = acao.split(':');
    const alvo = resto.join(':');
    if (tipo === 'abrir') {
      if (alvo === 'saude') onPerguntar('O que está errado no meu PC?');
      else irPara({ cartoes: 'estudo/cartoes', sessao: 'estudo/quiz', espelho: 'pc' }[alvo] ?? alvo);
    } else if (tipo === 'conversa') onOpenConversation(alvo);
    else if (tipo === 'concluir') {
      const [etec, plano, item] = alvo.split('/');
      void haptica.sucesso();
      try { await (etec === 'etec' ? mudarHoje(pairing, 'planos.marcar', { plano, item, feito: true }) : mudarHoje(pairing, 'tarefas.concluir', { id: alvo })); }
      catch (e) { tratarErro(e, 'Não consegui marcar'); }
    } else if (tipo === 'comecar') {
      const treino = academia?.treinos.find((x) => x.id === alvo);
      if (treino && !ativo) { void haptica.sucesso(); definirAtivo(montarAtivo(treino, academia, Date.now())); } else irPara('academia');
    }
    else if (acao === 'desligar') await energia('shutdown', 'Desligar', 'O PC desliga em 30 segundos. Trabalho não salvo se perde.');
    else if (acao === 'atualizar') {
      try { avisar(await instalarNoPc(pairing)); } catch (e) { tratarErro(e, 'Não consegui instalar'); }
    }
  }

  const quietos = !primeiraLeitura ? [] : visiveis.filter((id) => CARDS[id].vazio?.(dados));
  const [verQuietos, setVerQuietos] = useState(false);
  const naGrade = verQuietos ? visiveis : visiveis.filter((id) => !quietos.includes(id));

  const ctx: Ctx = {
    entrada, online, musica, tocarOuPausar: () => void tocarOuPausar(), pularMusica: (op) => void pular(op), irNaMusica: (ms) => void irNaMusica(ms), acordar: () => onAcordarPc?.(),
    dados: { ...dados, telemetria },
    pairing, ocupado,
    navegar: onNavigate, abrirPlayer: onOpenPlayer, abrirConversa: onOpenConversation, abrirCaixa: () => onAbrirCaixa?.(),
    energia, agendarDesligamento, cancelarDesligamento, agendado,
    executarSugestao, criarLembrete, recarregar: carregar,
  };

  /** Encaixa a sequência nova dos que estão na tela; quem não está fica onde estava. Devolve a ordem inteira. */
  function porNaOrdem(ids: string[]): string[] {
    let i = 0;
    const nova = ordem.map((id) => (ids.includes(id) ? ids[i++]! : id));
    setOrdem(nova);
    return nova;
  }
  function trocarTam(id: string, tam: Tam) {
    const novos = { ...tams, [id]: tam };
    setTams(novos);
    void gravar(ordem, ocultos, novos);
  }
  function porWidget(id: string) {
    // Entra no fim da tela, onde ele vê aparecer.
    const nova = [...ordem.filter((x) => x !== id), id], oc = ocultos.filter((x) => x !== id);
    void haptica.leve();
    setOrdem(nova); setOcultos(oc); setEscolhendo(false); setEditando(true);
    void gravar(nova, oc);
    setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 350);
  }

  const folgaTopo = useFolgaDoTopo();

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        flutuante
        right={
          // 08/10: o microfone que mostrava a escuta do "Ely" saiu do topo — o dono o lia como a
          // mão livre que ele pediu para tirar. O estado da escuta continua em Ajustes → Voz.
          // 01/11: o ponto do PC virou o anel da busca (a frase do estado segue no conteúdo).
          <GlassCircle accessibilityLabel={`Buscar (PC ${online ? 'online' : 'offline'})`} size={40} anel={online ? palette.success : palette.error}
            onPress={() => { haptica.leve(); setBuscaAberta(true); }}>
            <Icone name="search" size={18} color={palette.textMuted} />
          </GlassCircle>
        }
      />

      <Animated.ScrollView
        ref={rolagem}
        onScroll={aoRolar}
        scrollEventThrottle={32}
        contentContainerStyle={{ padding: tokens.spacing.lg, paddingTop: folgaTopo, gap: tokens.spacing.md, paddingBottom: tokens.spacing.lg + folgaDaBarra + (editando ? 72 : 0) }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={puxando} onRefresh={async () => { setPuxando(true); try { await carregar(); } finally { setPuxando(false); } }} tintColor={palette.primary} colors={[palette.primary]} />}
        // Só para de rolar enquanto um arrasto está REALMENTE em curso. Antes isto era
        // `!editando`, o que matava a rolagem durante toda a personalização e tornava
        // impossível chegar nos cards de baixo. Ver o comentário em `Grade`.
        scrollEnabled={!arrastando}
      >
        {/* A saudação do desktop (bloco 33), aqui também: a Início precisa dizer de cara
            que é a Início, e o estado do PC merece uma frase, não só um ponto no canto. */}
        <View style={{ paddingBottom: 2 }}>
          {/* 08/10: o estado do ELYSIUM no PC (na tela, minimizado, bandeja, fechado,
              desligado), com os detalhes num toque. */}
          <EstadoPcLinha />
          {!online && <AtualizadoHa em={guardadoEm} />}
        </View>
        {/* Arrumando, o destaque fica apagado no lugar: nada pula debaixo do dedo. */}
        <View style={{ opacity: editando ? 0.35 : 1 }} pointerEvents={editando ? 'none' : 'auto'}><Palco entrada={entrada} ativo={ativo} abertura={abertura} chegou={chegou} onAcao={(a) => void agirNoPalco(a)} /></View>

        {/* Versão nova do app guardada no PC (bloco 95). Some sozinho quando não há. */}
        {online && <AvisoAtualizacao pairing={pairing} modo="inicio" />}

        <Grade
          itens={naGrade.map((id) => ({ id, tam: tams[id] ?? TAMS[id]![0]!, permitidos: TAMS[id]!, nome: CARDS[id]!.titulo }))}
          editando={editando} rolagem={rolagem} onEditar={() => setEditando(true)} onArrastando={setArrastando}
          onOrdem={(ids, soltou) => { const nova = porNaOrdem(ids); if (soltou) void gravar(nova, ocultos); }}
          onTam={trocarTam} onTirar={(id) => alternarCard(id, true)}
          desenhar={(id, tam) => {
            const def = CARDS[id]!, mi = tam === 'p' ? def.miudo?.(ctx) : undefined;
            const corpo = <SoEstePedaco chave={dados} reserva={<Text variant="caption">Não carregou agora.</Text>}>{def.corpo(ctx, tam)}</SoEstePedaco>;
            if (def.cru) return corpo;
            if (mi) return <Miudo icone={def.icone} cores={mi.cores} valor={mi.valor} texto={mi.texto} onPress={mi.ir} />;
            return (
              <Card glass style={{ gap: tokens.spacing.sm, borderRadius: 24 }}>
                <View style={styles.cabecalho}><Icone name={def.icone} size={14} color={palette.textMuted} /><Text variant="label" color={palette.textMuted}>{def.titulo}</Text></View>
                {!primeiraLeitura && def.precisa.length ? <Esqueleto /> : corpo}
              </Card>
            );
          }}
        />

        {quietos.length > 0 && (
          <Pressable onPress={() => { void haptica.leve(); setVerQuietos((v) => !v); }} accessibilityRole="button" hitSlop={8} style={styles.quietos}>
            <Text variant="caption" color={palette.textMuted} style={{ flex: 1 }}>{quietos.length === 1 ? '1 widget sem novidade' : `${quietos.length} widgets sem novidade`}</Text>
            <Text variant="label" color={palette.primary}>{verQuietos ? 'Esconder' : 'Ver'}</Text>
          </Pressable>
        )}

        {visiveis.length === 0 && (
          <Text variant="caption" color={palette.textMuted}>
            Nenhum widget na tela. Toque em Personalizar para escolher.
          </Text>
        )}

        {/* Fase 22: o editor saiu do cabeçalho — fica aqui no fim, atrás deste botão. */}
        {!editando && <Pressable onPress={() => { void haptica.leve(); setEditando(true); }} accessibilityRole="button" hitSlop={6}
          style={[styles.personalizar, { borderColor: palette.glassBorder, borderRadius: tokens.radii.full }]}>
          <Icone name="sliders" size={14} color={palette.primary} />
          <Text variant="label" color={palette.primary}>Personalizar</Text>
        </Pressable>}
        {editando && <Text variant="caption" style={{ textAlign: 'center' }}>Segure e leve. Toque ou puxe o canto para mudar o tamanho.</Text>}

      </Animated.ScrollView>

      {editando && (
        <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOut.duration(140)} pointerEvents="box-none" style={[styles.arrumando, { bottom: folgaDaBarra + 12 }]}>
          <Pressable onPress={() => setEscolhendo(true)} accessibilityRole="button" style={[styles.acaoArrumar, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1 }]}>
            <Icone name="plus" size={18} color={palette.text} /><Text variant="label" color={palette.text} style={{ fontSize: 15 }}>Widgets</Text>
          </Pressable>
          <Pressable onPress={() => { void haptica.sucesso(); setEditando(false); }} accessibilityRole="button" style={[styles.acaoArrumar, { backgroundColor: palette.primary }]}>
            <Icone name="check" size={18} color={palette.onPrimary} /><Text variant="label" color={palette.onPrimary} style={{ fontSize: 15 }}>Pronto</Text>
          </Pressable>
        </Animated.View>
      )}
      <Sheet visivel={escolhendo} onFechar={() => setEscolhendo(false)} titulo="Pôr na Início">
        {ordem.filter((id) => ocultos.includes(id)).map((id) => (
          <Pressable key={id} onPress={() => porWidget(id)} accessibilityRole="button" accessibilityLabel={`Pôr ${CARDS[id]!.titulo}`} style={({ pressed }) => [styles.linhaPor, { borderTopColor: palette.divisor, opacity: pressed ? 0.7 : 1 }]}>
            <Icone name={CARDS[id]!.icone} size={19} color={palette.primary} />
            <Text variant="body" style={{ flex: 1 }}>{CARDS[id]!.titulo}</Text>
            <Icone name="plus" size={19} color={palette.textMuted} />
          </Pressable>
        ))}
        <Pressable onPress={() => { voltarAoPadrao(); setEscolhendo(false); }} accessibilityRole="button" style={[styles.linhaPor, { borderTopColor: palette.divisor }]}>
          <Icone name="rotate-ccw" size={19} color={palette.textMuted} /><Text variant="body" color={palette.textMuted} style={{ flex: 1 }}>Voltar ao arranjo de fábrica</Text>
        </Pressable>
      </Sheet>

      <BuscaPanel
        pairing={pairing}
        visible={buscaAberta}
        onClose={() => setBuscaAberta(false)}
        onNavigate={onNavigate}
        onOpenConversation={onOpenConversation}
        onPerguntar={onPerguntar}
        onAbrirPlayer={onOpenPlayer}
        onAbrirCaixa={onAbrirCaixa}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  arrumando: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 10 },
  acaoArrumar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 22, borderRadius: 24, elevation: 6 },
  linhaPor: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 4, borderTopWidth: 1 },
  quietos: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32, paddingHorizontal: 4 },
  personalizar: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 9, borderWidth: StyleSheet.hairlineWidth, marginTop: 4 },
});
