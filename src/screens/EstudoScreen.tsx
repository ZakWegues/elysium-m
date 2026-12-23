import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, RefreshControl, ScrollView, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useAbaAtiva, useAoReativar } from '../components/AbaViva';
import { ConfirmDialog, GlassCircle, ScreenHeader, Snackbar, useDesfazer, useFolgaDoTopo } from '../components/ui';
import { useRolagemDaBarra } from '../lib/barraRolagem';
import { errMessage } from '../lib/errors';
import { carregarEstudo, definirSessao, estudoAgora, guardarExtras, registrarSessao, sincronizarEstudo, useEstudo, type SessaoAtiva } from '../lib/estudoLocal';
import { corrigir, montar, type PedidoSessao } from '../lib/estudoSessao';
import { useFolgaDaBarra } from '../lib/folgaBarra';
import type { QuestaoPronta } from '../lib/geradorMatematica';
import { haptica } from '../lib/haptica';
import type { Pairing } from '../lib/pairing';
import { callRpc } from '../lib/rpc';
import { erroDe } from '../lib/textos';
import { useTheme } from '../theme';
import { Cartoes } from './estudo/Cartoes';
import { Desempenho } from './estudo/Desempenho';
import { Inicio } from './estudo/Inicio';
import { Leituras, TelaDaObra } from './estudo/Leituras';
import { Matematica } from './estudo/Matematica';
import { Materias, TelaDaMateria, TelaDoTema } from './estudo/Materias';
import type { Nav, Rota } from './estudo/nav';
import { Provas } from './estudo/Provas';
import { Quiz, Resultado } from './estudo/Quiz';
import { ComoCorrigem, Correcao, Escrever, Redacao } from './estudo/Redacao';

/**
 * Aba Estudo (21/12, Etapa 4): Fuvest, Enem e Provão Paulista. O conteúdo já vem dentro do app, então
 * tocar em qualquer coisa abre na hora, com ou sem o PC. A IA só entra quando ele pede ("mais
 * questões", "explicar de outro jeito", corrigir a redação).
 *
 * Aqui fica o esqueleto: a pilha de telas, o voltar, a sessão em andamento e a sincronia. Cada tela
 * mora em `screens/estudo/`.
 */
const MIN_POR_QUESTAO = 3;

export default function EstudoScreen({ pairing, onPedir, pedido }: {
  pairing: Pairing; onPedir: (texto: string) => void;
  /** 22/12: o palco da Início abre direto nos cartões ou nas questões em andamento. */
  pedido?: { rota: 'cartoes' | 'quiz'; n: number } | null;
}) {
  const { palette, tokens } = useTheme();
  const folgaDaBarra = useFolgaDaBarra();
  const folgaTopo = useFolgaDoTopo();
  const aoRolar = useRolagemDaBarra();
  const ativa = useAbaAtiva();
  const rolagem = useRef<ScrollView>(null);
  const aviso = useDesfazer();
  const avisar = aviso.mostrar;
  const { sessao, prova } = useEstudo();
  const [pilha, setPilha] = useState<Rota[]>([{ nome: 'inicio' }]);
  const [puxando, setPuxando] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [trocar, setTrocar] = useState<(() => void) | null>(null);
  const rota = pilha[pilha.length - 1]!;

  const sincronizar = useCallback(async () => { await carregarEstudo(); await sincronizarEstudo(pairing); }, [pairing]);
  useEffect(() => { void sincronizar(); }, [sincronizar]);
  useAoReativar(() => { void sincronizar(); });

  const subir = useCallback(() => rolagem.current?.scrollTo({ y: 0, animated: false }), []);
  /** Respondeu: desce até a explicação e o "Próxima", que nascem embaixo. */
  const descer = useCallback(() => { setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 80); }, []);
  const ir = useCallback((r: Rota) => { setPilha((p) => [...p, r]); subir(); }, [subir]);
  const trocarPor = useCallback((r: Rota) => { setPilha((p) => [...p.slice(0, -1), r]); subir(); }, [subir]);
  const voltar = useCallback(() => { setPilha((p) => (p.length > 1 ? p.slice(0, -1) : p)); subir(); }, [subir]);

  /** No meio das questões, voltar pergunta; fora delas, só volta. */
  const aoVoltar = () => { if (rota.nome === 'quiz' && sessao) setSaindo(true); else voltar(); };
  useEffect(() => {
    if (!ativa) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (pilha.length === 1) return false; aoVoltar(); return true; });
    return () => sub.remove();
  });

  const abrirSessao = useCallback((tipo: SessaoAtiva['tipo'], titulo: string, questoes: QuestaoPronta[]) => {
    const agora = Date.now();
    const comTempo = tipo === 'mini' || tipo === 'simulado';
    definirSessao({ id: `c-${agora.toString(36)}${Math.random().toString(36).slice(2, 6)}`, tipo, titulo, prova, questoes, i: 0, resp: {}, inicio: agora, fimEm: comTempo ? agora + questoes.length * MIN_POR_QUESTAO * 60_000 : null });
    ir({ nome: 'quiz' });
  }, [ir, prova]);

  useEffect(() => {
    if (!pedido) return;
    void carregarEstudo().then(() => { if (pedido.rota !== 'quiz' || estudoAgora().sessao) { setPilha([{ nome: 'inicio' }, { nome: pedido.rota }]); subir(); } });
  }, [pedido, subir]);

  const nav: Nav = useMemo(() => {
    /** Se há questões respondidas pela metade, pergunta antes de trocar por outras. */
    const semPerder = (fazer: () => void) => {
      const s = estudoAgora().sessao;
      if (s && Object.keys(s.resp).length) setTrocar(() => fazer); else fazer();
    };
    return {
      pairing, ir, trocarPor, voltar, onPedir,
      avisar: (t) => avisar(t),
      comecar: (pedido: PedidoSessao, titulo: string) => {
        void haptica.leve();
        const v = estudoAgora();
        const questoes = montar(pedido, v.copia, v.extras);
        if (!questoes.length) { avisar(pedido.tipo === 'erros' ? 'O caderno de erros está vazio.' : 'Ainda não há questões aqui.'); return; }
        semPerder(() => abrirSessao(pedido.tipo, titulo, questoes));
      },
      maisQuestoes: async (tema: string, titulo: string) => {
        try {
          const r = await callRpc(pairing, 'estudo.questoes', { tipo: 'tema', tema, prova: estudoAgora().prova, gerar: true }, { timeoutMs: 180000 });
          const novas = r.questoes.map((q) => ({ id: q.id, tema: q.tema, e: q.enunciado, a: q.alternativas, c: q.certa, x: q.explicacao }));
          guardarExtras(novas);
          semPerder(() => abrirSessao('tema', titulo, novas));
        } catch (e) { avisar(erroDe('pedir mais questões', errMessage(e))); }
      },
      terminar: () => {
        const s = estudoAgora().sessao;
        if (!s) return;
        definirSessao(null);
        const feita = corrigir(s, s.resp);
        if (!feita.respostas.length) { voltar(); return; }
        void registrarSessao(pairing, feita);
        trocarPor({ nome: 'resultado', sessao: s, fim: feita.em });
      },
    };
  }, [pairing, ir, trocarPor, voltar, onPedir, abrirSessao, avisar]);

  const corpo = (() => {
    switch (rota.nome) {
      case 'inicio': return <Inicio nav={nav} />;
      case 'materias': return <Materias nav={nav} />;
      case 'materia': return <TelaDaMateria nav={nav} id={rota.id} />;
      case 'tema': return <TelaDoTema key={rota.id} nav={nav} id={rota.id} />;
      case 'matematica': return <Matematica nav={nav} />;
      case 'quiz': return sessao ? <Quiz key={sessao.id} nav={nav} sessao={sessao} aoMudar={subir} aoCorrigir={descer} /> : null;
      case 'resultado': return <Resultado nav={nav} sessao={rota.sessao} fim={rota.fim} />;
      case 'cartoes': return <Cartoes nav={nav} />;
      case 'desempenho': return <Desempenho nav={nav} />;
      case 'redacao': return <Redacao nav={nav} />;
      case 'escrever': return <Escrever nav={nav} rota={rota} />;
      case 'correcao': return <Correcao nav={nav} rota={rota} />;
      case 'criterios': return <ComoCorrigem prova={rota.prova} />;
      case 'leituras': return <Leituras nav={nav} />;
      case 'obra': return <TelaDaObra nav={nav} id={rota.id} />;
      case 'provas': return <Provas nav={nav} />;
    }
  })();

  const noQuiz = rota.nome === 'quiz';
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Estudo" flutuante semAjustes={noQuiz} left={pilha.length > 1
        ? <GlassCircle accessibilityLabel={noQuiz ? 'Sair das questões' : 'Voltar'} size={40} onPress={aoVoltar}><Feather name={noQuiz ? 'x' : 'arrow-left'} size={19} color={palette.text} /></GlassCircle> : undefined} />
      <ScrollView
        ref={rolagem}
        onScroll={aoRolar}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: tokens.spacing.lg, paddingTop: folgaTopo, gap: tokens.spacing.lg, paddingBottom: Math.max(120, tokens.spacing.lg + folgaDaBarra) }}
        refreshControl={rota.nome === 'inicio' ? <RefreshControl refreshing={puxando} onRefresh={async () => { setPuxando(true); await sincronizar(); setPuxando(false); }} tintColor={palette.primary} colors={[palette.primary]} /> : undefined}
      >
        {corpo}
      </ScrollView>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: folgaDaBarra }}><Snackbar estado={aviso} /></View>
      <ConfirmDialog visivel={saindo} perigo={false} titulo="Parar por aqui?" texto={sessao?.fimEm ? 'As respostas ficam guardadas, mas o relógio do simulado continua correndo.' : 'As respostas ficam guardadas. Continue quando quiser pelo início do Estudo.'}
        confirmar="Guardar e sair" cancelar="Continuar respondendo" onConfirmar={voltar} onCancelar={() => setSaindo(false)} />
      <ConfirmDialog visivel={!!trocar} titulo="Descartar as questões de antes?" texto={`"${sessao?.titulo ?? ''}" está pela metade. Começar outra apaga as respostas dela.`}
        confirmar="Descartar e começar" onConfirmar={() => trocar?.()} onCancelar={() => setTrocar(null)} />
    </View>
  );
}
