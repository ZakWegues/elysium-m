import { avisar } from '../lib/aviso';
import { useEstadoPc } from '../lib/estadoPc';
import { useFolgaDaBarra } from '../lib/folgaBarra';
import { useRolagemDaBarra } from '../lib/barraRolagem';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, TextInput, View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { falarSozinha } from '../lib/falar';
import { Icone, type NomeDeIcone } from '../components/Icone';
import { Pairing } from '../lib/pairing';
import { AuthError } from '../lib/api';
import {
  callRpc, AppEntry, CapturedFrame, DiskEntry, Episodio, MemoryFact,
  PowerOperation, ProcessEntry, Reminder, ScreenInfo,
  Janela, Armazenamento,
} from '../lib/rpc';
import { confirmDestructive } from '../lib/confirm';
import { errMessage } from '../lib/errors';
import { useDesign } from '../lib/designs';
import { irPara } from '../lib/irPara';
import { haptica } from '../lib/haptica';
import { openTelemetryStream, TelemetryFrame, TelemetryStatus } from '../lib/telemetry';
import Svg, { Path, SvgXml } from 'react-native-svg';
import {
  abertosDosInstalados, agruparProcessos, caminhoDoGrafico, empurrar, nomeDoProcesso, numerosDosBlocos, semSufixo, tamanhoMB, tempoLigado, velocidade,
} from '../lib/pcPaineis';
import { useTheme } from '../theme';
import TrackpadFullscreen from './TrackpadFullscreen';
import { ModoMesa, type Origem } from './ModoMesa';
import { LinearGradient } from 'expo-linear-gradient';
import { MiniTrackpad } from '../components/MiniTrackpad';
import SpotifyPlayer from './SpotifyPlayer';
import { FolhaMusica } from '../components/musica/FolhaMusica';
import { CartaoDaMusica } from '../components/mesa/CartaoDaMusica';
import { BlocoDoPc, MedidaDoPc } from '../components/pc/BlocosDoPc';
import { BlocoDoMare } from '../components/pc/BlocoDoMare';
import { TeclaColorida } from '../components/TeclaColorida';
import { useMesaAoVivo } from '../lib/mesa';
import { CORES_TECLA, teclaDe, type CorTecla } from '../lib/teclas';
import { useAVista } from '../components/AbaViva';
import { usePrevia, type Previa } from '../components/pc/usePrevia';
import { useResumosPaineis } from '../components/pc/useResumosPaineis';
import { QuadroDaPrevia } from '../components/pc/QuadroDaPrevia';
import { PreviaTelaCheia } from '../components/pc/PreviaTelaCheia';
import { ORDEM_QUALIDADE, QUALIDADES } from '../lib/previa';
import { avisarTokenRecusado } from '../lib/erroRpc';
import {
  Button, Card, EmptyState, GlassCircle, GlassModal, ListGroup, ListRow, MetricBar, ScreenHeader, SectionHeader, Text, Toque,
  useFolgaDoTopo, VidroSwitch,
  FundoVidro,
} from '../components/ui';

type ErrorHandler = (err: unknown, context: string) => void;

/**
 * Os painéis da aba PC. Cada um abre numa gaveta de vidro (`GlassModal`) por cima da
 * tela, a partir de uma linha da lista.
 *
 * 🔴 Até o bloco 55 eram OITO `Drawer` recolhíveis empilhados (para chegar em "Energia" era
 * preciso rolar por todos fechados). Depois virou uma grade de azulejos iguais, que punha tudo
 * na mesma dobra mas dava a mesma cara para coisas diferentes. 21/12 (Etapa 5): linhas de um
 * toque, separadas pelo que fazem, com o resumo vivo à direita. Abrir um painel continua não
 * empurrando nada: ele sobe por cima e volta com o botão físico de voltar.
 */
type PainelId =
  | 'lembretes' | 'memoria' | 'monitor' | 'processos'
  | 'programas' | 'janelas' | 'energia' | 'transferencia' | 'armazenamento';

/** O título de cada gaveta. */
const TITULOS: Record<PainelId, string> = {
  monitor: 'Monitor', programas: 'Programas', janelas: 'Janelas', processos: 'Processos', armazenamento: 'Armazenamento',
  transferencia: 'Transferência', energia: 'Energia', lembretes: 'Lembretes', memoria: 'O que a Ely sabe',
};
/** As teclas de baixo; `texto` aparece enquanto o PC não disser o número. */
const TECLAS_DO_PC: { id: PainelId; nome: string; icone: string; cor: CorTecla; texto: string }[] = [
  { id: 'programas', nome: 'Programas', icone: 'grid', cor: 'roxo', texto: 'Abrir e fechar' },
  { id: 'janelas', nome: 'Janelas', icone: 'layers', cor: 'verde', texto: 'Focar uma' },
  { id: 'processos', nome: 'Processos', icone: 'cpu', cor: 'vermelho', texto: 'Encerrar' },
  { id: 'transferencia', nome: 'Transferir', icone: 'clipboard', cor: 'rosa', texto: 'Copiar e colar' },
  { id: 'lembretes', nome: 'Lembretes', icone: 'bell', cor: 'laranja', texto: 'Ver e cancelar' },
  { id: 'memoria', nome: 'Memória', icone: 'book', cor: 'petroleo', texto: 'O que a Ely sabe' },
];

/**
 * Guia única de controle do PC: espelho no topo, trackpad, a música num cartão só (23/12: eram
 * três seguidos), os três números do PC em blocos coloridos e as teclas das gavetas.
 */
export default function ControlScreen({
  pairing,
  onUnpair,
  pedidoTrackpad,
  pedidoPainel,
}: {
  pairing: Pairing;
  onUnpair: () => void;
  /** Fase 22: atalho "Trackpad" do ícone — cada número novo abre o trackpad. */
  pedidoTrackpad?: number;
  /** 13/12 noite: "me leva para o monitor do PC" — cada pedido novo abre o painel. */
  pedidoPainel?: { id: string; n: number } | null;
}) {
  const { palette, tokens } = useTheme();
  const folgaDaBarra = useFolgaDaBarra();
  const folgaTopo = useFolgaDoTopo();
  // 30/10: rolar para baixo esconde os nomes da barra de abas (como no Nuvio).
  const aoRolar = useRolagemDaBarra();
  const [trackpadOpen, setTrackpadOpen] = useState(false);
  useEffect(() => { if (pedidoTrackpad) setTrackpadOpen(true); }, [pedidoTrackpad]);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [painel, setPainel] = useState<PainelId | null>(null);
  const basico = useDesign('mesa') === 'basico';
  useEffect(() => {
    if (!pedidoPainel) return;
    if (pedidoPainel.id === 'spotify') setPlayerOpen(true);
    else if (pedidoPainel.id in TITULOS) setPainel(pedidoPainel.id as PainelId);
  }, [pedidoPainel]);
  // 25/11: Modo Mesa — a central de controle com o celular ao lado do PC.
  const [mesa, setMesa] = useState<{ aberta: boolean; origem: Origem | null }>({ aberta: false, origem: null });

  const handleError = useCallback<ErrorHandler>((err, context) => {
    if (err instanceof AuthError) {
      // 401 não despareia mais sozinho (08/10) — ver lib/erroRpc.ts.
      avisarTokenRecusado();
      return;
    }
    haptica.erro();
    avisar(`${context}: ${errMessage(err)}`);
  }, [onUnpair]);

  // 09/12: uma prévia só para a aba (topo, tela cheia e faixa do trackpad).
  const aVista = useAVista();
  const previa = usePrevia(pairing, aVista, handleError);
  const { resumos, dados } = useResumosPaineis(pairing, aVista);
  const numeros = numerosDosBlocos(dados);
  // O mesmo canal ao vivo do Modo Mesa: o que toca, o volume e a CPU.
  const vivo = useMesaAoVivo(pairing, aVista && !mesa.aberta);
  const medida = (v: unknown, reserva: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : reserva ?? null);
  const [paraVoce, setParaVoce] = useState(false);
  const [telaCheia, setTelaCheia] = useState(false);
  const [printando, setPrintando] = useState(false);
  /** Salva um PNG na Área de Trabalho do PC — a prévia não guarda nada. */
  const tirarPrint = useCallback(async () => {
    setPrintando(true);
    try {
      const r = await callRpc(pairing, 'screen.screenshot', {}, { timeoutMs: 20000 });
      haptica.sucesso();
      avisar(r.message);
    } catch (err) {
      handleError(err, 'Não consegui tirar o print');
    } finally {
      setPrintando(false);
    }
  }, [pairing, handleError]);

  const fecharPainel = useCallback(() => setPainel(null), []);
  const tituloPainel = painel ? TITULOS[painel] : undefined;

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="PC" flutuante />

      <ScrollView onTouchStart={previa.tocou} onScroll={aoRolar} scrollEventThrottle={32} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: tokens.spacing.lg, paddingTop: folgaTopo, gap: tokens.spacing.md, paddingBottom: tokens.spacing.lg + folgaDaBarra }}>
        <MirrorPanel
          pairing={pairing}
          previa={previa}
          onError={handleError}
          printando={printando}
          aoPrint={tirarPrint}
          aoTelaCheia={() => setTelaCheia(true)}
          aoTrackpad={() => setTrackpadOpen(true)}
          aoAbrirMesa={(origem) => setMesa({ aberta: true, origem })}
        />

        {/* 09/12: o trackpad colado na prévia (antes ficava lá embaixo, longe dela). */}
        <MiniTrackpad pairing={pairing} onAbrir={() => setTrackpadOpen(true)} />

        <CartaoDaMusica pairing={pairing} estado={vivo.estado} parado={!aVista} aoErro={(e) => handleError(e, 'Falha na música do PC')} style={styles.musica}>
          <View style={styles.linhaMusica}>
            <PilulaDaMusica icone="heart" texto="Para você" onPress={() => setParaVoce(true)} />
            <PilulaDaMusica icone="list" texto="Spotify" onPress={() => setPlayerOpen(true)} />
          </View>
        </CartaoDaMusica>

        <BlocoDoPc icone="activity" cor="grafite" titulo="Monitor" onPress={() => setPainel('monitor')}>
          <MedidaDoPc nome="CPU" valor={medida(vivo.telemetria?.cpu_pct, dados.cpu)} />
          <MedidaDoPc nome="RAM" valor={medida(vivo.telemetria?.ram_pct, dados.ram)} />
        </BlocoDoPc>
        <BlocoDoPc icone="gamepad" cor={basico ? 'grafite' : 'rosa'} titulo="Jogos" onPress={() => irPara('jogos')} />
        <BlocoDoMare pairing={pairing} aVista={aVista} pedido={pedidoPainel?.id === 'mare' ? pedidoPainel.n : 0} aoErro={handleError} />
        <View style={styles.par}>
          <BlocoDoPc icone="hard-drive" cor="azul" titulo={numeros.disco ? 'livres no C:' : 'Armazenamento'} valor={numeros.disco} emPe onPress={() => setPainel('armazenamento')} />
          <BlocoDoPc icone="power" cor="petroleo" titulo="Energia" valor={numeros.ligado} emPe onPress={() => setPainel('energia')} />
        </View>

        <View style={styles.teclas}>
          {TECLAS_DO_PC.map((t) => (
            <View key={t.id} style={styles.tecla}>
              <TeclaColorida icone={t.icone} rotulo={t.nome} nome={TITULOS[t.id]} detalhe={resumos[t.id] ?? t.texto} cor={t.cor} alto={104} onPress={() => { void haptica.leve(); setPainel(t.id); }} />
            </View>
          ))}
        </View>
      </ScrollView>

      <TrackpadFullscreen
        pairing={pairing}
        visible={trackpadOpen}
        onClose={() => setTrackpadOpen(false)}
        onError={handleError}
        previa={previa}
        aoExpandirPrevia={() => { setTrackpadOpen(false); setTelaCheia(true); }}
      />

      <PreviaTelaCheia previa={previa} visivel={telaCheia} aoFechar={() => setTelaCheia(false)} aoPrint={tirarPrint} />

      {paraVoce ? <FolhaMusica pairing={pairing} onFechar={() => setParaVoce(false)} /> : null}

      <SpotifyPlayer
        pairing={pairing}
        visible={playerOpen}
        onClose={() => setPlayerOpen(false)}
      />

      <ModoMesa pairing={pairing} visivel={mesa.aberta} origem={mesa.origem} aoFechar={() => setMesa((m) => ({ ...m, aberta: false }))} />

      {/* Um só GlassModal para todos os painéis: o conteúdo é decidido pelo id. O corpo
          monta quando a gaveta abre e desmonta ao fechar — é o que faz cada painel
          carregar os dados dele só quando alguém pede, como as gavetas faziam. */}
      <GlassModal visible={painel !== null} onClose={fecharPainel} title={tituloPainel}>
        {painel === 'lembretes' && <PainelLembretes pairing={pairing} onError={handleError} />}
        {painel === 'memoria' && <PainelMemoria pairing={pairing} onError={handleError} />}
        {painel === 'monitor' && <PainelMonitor pairing={pairing} />}
        {painel === 'processos' && <PainelProcessos pairing={pairing} onError={handleError} />}
        {painel === 'programas' && <PainelProgramas pairing={pairing} onError={handleError} />}
        {painel === 'janelas' && <PainelJanelas pairing={pairing} onError={handleError} />}
        {painel === 'armazenamento' && <PainelArmazenamento pairing={pairing} onError={handleError} />}
        {painel === 'energia' && <PainelEnergia pairing={pairing} onError={handleError} />}
        {painel === 'transferencia' && <PainelTransferencia pairing={pairing} onError={handleError} />}
      </GlassModal>
    </View>
  );
}

// ── Espelho (sempre visível) ──────────────────────────────────────────────────

function MirrorPanel({ pairing, previa, onError, printando, aoPrint, aoTelaCheia, aoTrackpad, aoAbrirMesa }: {
  pairing: Pairing;
  previa: Previa;
  onError: ErrorHandler;
  printando: boolean;
  aoPrint: () => void;
  aoTelaCheia: () => void;
  aoTrackpad: () => void;
  aoAbrirMesa: (origem: Origem | null) => void;
}) {
  const { palette, tokens } = useTheme();
  const [screens, setScreens] = useState<ScreenInfo[]>([]);
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    callRpc(pairing, 'screen.list')
      .then(r => { if (vivo) setScreens(r.screens); })
      .catch(() => { if (vivo) setScreens([]); });
    return () => { vivo = false; };
  }, [pairing]);

  /**
   * O PC captura a tela de novo e manda para o modelo de visão. Não reaproveitamos o
   * quadro já baixado de propósito: o da prévia é comprimido para caber na rede, e
   * texto pequeno — que costuma ser justo o que se quer ler — não sobrevive a isso.
   */
  async function askScreen() {
    setAsking(true);
    setAnswer(null);
    try {
      const res = await callRpc(pairing, 'vision.screen', {}, { timeoutMs: 90000 });
      setAnswer(res.answer);
      haptica.sucesso();
      void falarSozinha(res.answer, pairing);
    } catch (err) {
      onError(err, 'Não consegui interpretar a tela');
    } finally {
      setAsking(false);
    }
  }

  const proxima = ORDEM_QUALIDADE[(ORDEM_QUALIDADE.indexOf(previa.qualidade) + 1) % ORDEM_QUALIDADE.length];
  const pilula = (ativo?: boolean) => [styles.pill, { borderRadius: tokens.radii.full, backgroundColor: ativo ? palette.primary : palette.primarySoft }];

  return (
    <View style={{ gap: tokens.spacing.sm }}>
      {/* 25/11: a prévia e o botão do Modo Mesa são um bloco só — a tela "desce" e vira botão.
          09/12: os dois jeitos de expandir ficam nos cantos de cima, em pílulas de vidro. */}
      <View>
        <View>
          <QuadroDaPrevia previa={previa} style={{ borderTopLeftRadius: tokens.radii.md, borderTopRightRadius: tokens.radii.md }} />
          <LinearGradient pointerEvents="none" colors={['transparent', 'rgba(0,0,0,0.55)']} style={styles.descida} />
          <Pressable onPress={aoTrackpad} accessibilityRole="button" accessibilityLabel="Abrir o trackpad com a prévia" hitSlop={6}
            style={({ pressed }) => [styles.expandir, { left: 8, opacity: pressed ? 0.75 : 1 }]}>
            <Icone name="mouse-pointer" size={13} color="#fff" />
            <Text variant="caption" color="#fff">Trackpad</Text>
          </Pressable>
          <Pressable onPress={aoTelaCheia} accessibilityRole="button" accessibilityLabel="Prévia em tela cheia" hitSlop={6}
            style={({ pressed }) => [styles.expandir, { right: 8, opacity: pressed ? 0.75 : 1 }]}>
            <Icone name="maximize-2" size={13} color="#fff" />
            <Text variant="caption" color="#fff">Tela cheia</Text>
          </Pressable>
        </View>
        <BotaoMesa aoAbrir={aoAbrirMesa} />
      </View>

      <View style={styles.toolbar}>
        <Pressable hitSlop={4} accessibilityRole="button"
          onPress={previa.pausada ? previa.iniciar : previa.pausar}
          style={pilula()}
        >
          <Icone name={previa.pausada ? 'play' : 'pause'} size={14} color={palette.primary} />
          <Text variant="caption" color={palette.primary}>{previa.pausada ? 'Iniciar prévia' : 'Pausar prévia'}</Text>
        </Pressable>

        <Pressable hitSlop={4} accessibilityRole="button" accessibilityLabel={`Qualidade: ${QUALIDADES[previa.qualidade].rotulo}. Toque para trocar.`}
          onPress={() => { void haptica.leve(); previa.mudarQualidade(proxima); }}
          style={pilula()}
        >
          <Icone name="sliders" size={14} color={palette.primary} />
          <Text variant="caption" color={palette.primary}>{QUALIDADES[previa.qualidade].rotulo}</Text>
        </Pressable>

        <Pressable hitSlop={4} accessibilityRole="button"
          onPress={aoPrint}
          disabled={printando}
          style={pilula()}
        >
          {printando
            ? <ActivityIndicator size="small" color={palette.primary} />
            : <Icone name="camera" size={14} color={palette.primary} />}
          <Text variant="caption" color={palette.primary}>Print</Text>
        </Pressable>

        <Pressable hitSlop={4} accessibilityRole="button"
          onPress={askScreen}
          disabled={asking}
          style={pilula(true)}
        >
          {asking
            ? <ActivityIndicator size="small" color={palette.onPrimary} />
            : <Icone name="help-circle" size={14} color={palette.onPrimary} />}
          <Text variant="caption" color={palette.onPrimary}>Perguntar sobre a tela</Text>
        </Pressable>

        {screens.length > 1 && screens.map(s => {
          const active = (previa.sourceId ?? screens[0]?.id) === s.id;
          return (
            <Pressable hitSlop={4} accessibilityRole="button"
              key={s.id}
              onPress={() => previa.escolherTela(s.id)}
              style={pilula(active)}
            >
              <Text variant="caption" color={active ? palette.onPrimary : palette.primary}>
                {s.name}{s.isPrimary ? ' ★' : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {answer && (
        <Card glass style={{ gap: tokens.spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.xs }}>
            <Icone name="eye" size={14} color={palette.primary} />
            <Text variant="label" color={palette.primary}>O que ele viu</Text>
            <View style={{ flex: 1 }} />
            <Pressable accessibilityLabel="Fechar" accessibilityRole="button" onPress={() => setAnswer(null)} hitSlop={10}>
              <Icone name="x" size={16} color={palette.textMuted} />
            </Pressable>
          </View>
          <Text variant="body">{answer}</Text>
        </Card>
      )}

      {previa.erro && !previa.pausada && <Text variant="caption" color={palette.error}>{previa.erro}</Text>}
    </View>
  );
}

/**
 * O botão do Modo Mesa (25/11): continua o preview para baixo, na mesma largura, e só os cantos de
 * baixo são redondos; a central abre crescendo a partir dele.
 */
function BotaoMesa({ aoAbrir }: { aoAbrir: (origem: Origem | null) => void }) {
  const { palette, tokens } = useTheme(), basico = useDesign('mesa') === 'basico', forte = basico ? palette.text : '#fff';
  const ref = useRef<View>(null);
  function abrir() {
    void haptica.medio();
    const v = ref.current;
    if (!v) { aoAbrir(null); return; }
    v.measureInWindow((x, y, w, h) => aoAbrir(w > 0 ? { x, y, w, h } : null));
  }
  return (
    <Pressable ref={ref} onPress={abrir} accessibilityRole="button" accessibilityLabel="Modo Mesa" accessibilityHint="Abre a central de controle do PC, para usar com o celular ao lado"
      style={({ pressed }) => [styles.mesa, { borderBottomLeftRadius: tokens.radii.md, borderBottomRightRadius: tokens.radii.md, opacity: pressed ? 0.88 : 1 }, basico && { backgroundColor: palette.surfaceRaised }]}>
      {basico ? null : <LinearGradient pointerEvents="none" colors={CORES_TECLA.roxo} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />}
      <View><SvgXml xml={teclaDe('grid').xml} width={42} height={42} /></View>
      <View style={{ flex: 1 }}>
        <Text variant="subheading" color={forte} style={{ fontWeight: '700' }}>Modo Mesa</Text>
        <Text variant="caption" color={basico ? palette.textMuted : '#FFFFFFE0'} numberOfLines={1}>Música e atalhos do PC</Text>
      </View>
      <Icone name="maximize-2" size={18} color={forte} />
    </Pressable>
  );
}

function PilulaDaMusica({ icone, texto, onPress }: { icone: NomeDeIcone; texto: string; onPress: () => void }) {
  const { palette } = useTheme(), basico = useDesign('mesa') === 'basico', cor = basico ? palette.text : '#fff';
  return (
    <Pressable onPress={() => { void haptica.leve(); onPress(); }} accessibilityRole="button" accessibilityLabel={texto === 'Spotify' ? 'Abrir o player do Spotify' : 'Músicas para você'}
      style={({ pressed }) => [styles.pilulaMusica, basico && { backgroundColor: palette.primarySoft }, pressed && { opacity: 0.7 }]}>
      <Icone name={icone} size={16} color={cor} />
      <Text variant="label" color={cor}>{texto}</Text>
    </Pressable>
  );
}

// ── Lembretes ─────────────────────────────────────────────────────────────────

function formatDue(dueAt: number): string {
  const d = new Date(dueAt);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const hoje = new Date().toDateString() === d.toDateString();
  return hoje ? `hoje às ${hora}` : `${d.toLocaleDateString('pt-BR')} às ${hora}`;
}

function PainelLembretes({ pairing, onError }: { pairing: Pairing; onError: ErrorHandler }) {
  const { palette, tokens } = useTheme();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [falhou, setFalhou] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await callRpc(pairing, 'reminders.list');
      setReminders(res.reminders.filter(r => !r.firedAt));
      setFalhou(false);
    } catch (err) {
      setFalhou(semLista(err));
    } finally {
      setLoading(false);
    }
  }, [pairing]);

  useEffect(() => { load(); }, [load]);

  async function cancel(reminder: Reminder) {
    try {
      await callRpc(pairing, 'reminders.cancel', { id: reminder.id });
      haptica.medio();
      setReminders(prev => prev.filter(r => r.id !== reminder.id));
    } catch (err) {
      onError(err, 'Não consegui cancelar');
    }
  }

  return (
    <View style={{ gap: tokens.spacing.md }}>
      <Dica texto="Criar por voz é mais rápido: “me lembra daqui a 10 minutos de…”" />
      {loading && <ActivityIndicator color={palette.primary} />}
      {!loading && reminders.length === 0 && (falhou ? <SemResposta onTentar={load} /> : <Vazio icone="bell-off" texto="Nenhum lembrete agendado." />)}
      {reminders.map(r => (
        <View key={r.id} style={styles.procRow}>
          <View style={{ flex: 1 }}>
            <Text variant="body">{r.text}</Text>
            <Text variant="caption" color={palette.textMuted}>
              {r.kind === 'weekly' ? 'toda semana ' : ''}{formatDue(r.dueAt)}
            </Text>
          </View>
          <Pressable accessibilityLabel="Cancelar o lembrete" accessibilityRole="button" onPress={() => cancel(r)} hitSlop={10}>
            <Icone name="x-circle" size={20} color={palette.error} />
          </Pressable>
        </View>
      ))}
      <Text variant="caption" color={palette.textMuted}>
        Quando disparar, o PC fala e manda uma notificação para o celular, mesmo fora de casa.
      </Text>
    </View>
  );
}

// ── Memória ───────────────────────────────────────────────────────────────────

export function PainelMemoria({ pairing, onError }: { pairing: Pairing; onError: ErrorHandler }) {
  const { palette, tokens } = useTheme();
  const [facts, setFacts] = useState<MemoryFact[]>([]);
  const [falhou, setFalhou] = useState(false);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  // Fase 18: busca e correção do que a Ely sabe (o painel de memória que a pesquisa pediu).
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<MemoryFact | null>(null);
  const [textoEdicao, setTextoEdicao] = useState('');
  const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const visiveis = busca.trim() ? facts.filter(f => semAcento(f.text).includes(semAcento(busca.trim()))) : facts;
  async function salvarEdicao() {
    const f = editando;
    if (!f) return; // o blur depois do submit não grava de novo
    const texto = textoEdicao.trim();
    setEditando(null);
    if (!f || !texto || texto === f.text) return;
    try {
      const res = await callRpc(pairing, 'memory.edit', { id: f.id, text: texto });
      haptica.sucesso();
      setFacts(prev => prev.map(x => (x.id === f.id ? res.fact : x)));
    } catch (err) { onError(err, 'Não consegui corrigir'); }
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await callRpc(pairing, 'memory.list');
      setFacts(res.facts);
      setFalhou(false);
    } catch (err) {
      setFalhou(semLista(err));
    } finally {
      setLoading(false);
    }
  }, [pairing]);

  useEffect(() => { load(); }, [load]);

  // Fase 19 (bloco 190): as conversas que a Ely lembra e o modo anônimo. PC antigo não tem
  // esses métodos: a seção simplesmente não aparece.
  const [episodios, setEpisodios] = useState<Episodio[] | null>(null);
  const [anonimo, setAnonimo] = useState(false);
  useEffect(() => {
    callRpc(pairing, 'episodios.list').then(r => setEpisodios(r.episodios)).catch(() => setEpisodios(null));
    callRpc(pairing, 'memoria.anonimo.get').then(r => setAnonimo(r.anonimo)).catch(() => {});
  }, [pairing]);
  async function alternarAnonimo(ligar: boolean) {
    setAnonimo(ligar);
    try { setAnonimo((await callRpc(pairing, 'memoria.anonimo.set', { ligar })).anonimo); haptica.leve(); }
    catch (err) { setAnonimo(!ligar); onError(err, 'Falha no modo anônimo'); }
  }
  function apagarEpisodio(ep: Episodio) {
    Alert.alert('Apagar da memória?', `A Ely esquece esta conversa: "${ep.resumo}"`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: async () => {
        try {
          await callRpc(pairing, 'episodios.delete', { id: ep.id }, { confirmed: true });
          haptica.medio();
          setEpisodios(prev => (prev ?? []).filter(e => e.id !== ep.id));
        } catch (err) { onError(err, 'Não consegui apagar'); }
      } },
    ]);
  }

  async function add() {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    try {
      const res = await callRpc(pairing, 'memory.add', { text });
      if (res.created) { haptica.sucesso(); setFacts(prev => [...prev, res.fact]); }
    } catch (err) {
      onError(err, 'Não consegui guardar');
    }
  }

  function remove(fact: MemoryFact) {
    Alert.alert('Esquecer?', `A Ely deixa de saber: "${fact.text}"`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Esquecer', style: 'destructive', onPress: async () => {
        try {
          await callRpc(pairing, 'memory.remove', { id: fact.id }, { confirmed: true });
          haptica.medio();
          setFacts(prev => prev.filter(f => f.id !== fact.id));
        } catch (err) {
          onError(err, 'Não consegui esquecer');
        }
      } },
    ]);
  }

  return (
    <View style={{ gap: tokens.spacing.md }}>
      <Dica texto="Fatos curtos que a Ely usa nas conversas. Até 60, de 200 letras cada. Toque num para corrigir." />
      {loading && <ActivityIndicator color={palette.primary} />}
      {!loading && facts.length === 0 && (falhou ? <SemResposta onTentar={load} /> : <Vazio icone="bookmark" texto="Nada guardado ainda." />)}
      {facts.length > 5 && (
        <TextInput value={busca} onChangeText={setBusca} placeholder="Buscar na memória" placeholderTextColor={palette.textMuted}
          style={[styles.input, { flex: 0, borderRadius: tokens.radii.md, borderColor: palette.border, color: palette.text, backgroundColor: palette.surface }]} />
      )}
      {visiveis.map(f => (
        editando?.id === f.id ? (
          <View key={f.id} style={[styles.procRow, { gap: 8 }]}>
            <TextInput value={textoEdicao} onChangeText={setTextoEdicao} autoFocus maxLength={200} onSubmitEditing={salvarEdicao} onBlur={salvarEdicao} multiline submitBehavior="blurAndSubmit"
              style={[styles.input, { borderRadius: tokens.radii.md, borderColor: palette.primary, color: palette.text, backgroundColor: palette.surface }]} />
          </View>
        ) : (
          <View key={f.id} style={styles.procRow}>
            <Pressable onPress={() => { setEditando(f); setTextoEdicao(f.text); }} accessibilityRole="button" accessibilityLabel={`Corrigir: ${f.text}`} style={{ flex: 1, gap: 2 }}>
              <Text variant="body">{f.text}</Text>
              <Text variant="caption" color={palette.textMuted}>aprendi em {new Date(f.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} · toque para corrigir</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => remove(f)} hitSlop={12} accessibilityLabel={`Esquecer: ${f.text}`} style={{ minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
              <Icone name="x-circle" size={20} color={palette.error} />
            </Pressable>
          </View>
        )
      ))}

      <View style={{ flexDirection: 'row', gap: tokens.spacing.sm }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Guardar um fato…"
          placeholderTextColor={palette.textMuted}
          onSubmitEditing={add}
          maxLength={200}
          style={[
            styles.input,
            {
              borderRadius: tokens.radii.md,
              borderColor: palette.border,
              color: palette.text,
              backgroundColor: palette.surface,
            },
          ]}
        />
        <Pressable accessibilityLabel="Adicionar" accessibilityRole="button" hitSlop={4}
          onPress={add}
          style={[styles.sendBtn, { borderRadius: tokens.radii.md, backgroundColor: palette.primary }]}
        >
          <Icone name="plus" size={18} color={palette.onPrimary} />
        </Pressable>
      </View>

      {episodios !== null && (
        <View style={{ gap: tokens.spacing.sm, marginTop: tokens.spacing.md }}>
          <Text variant="label" color={palette.textMuted}>CONVERSAS QUE A ELY LEMBRA</Text>
          {episodios.length === 0 && <Vazio icone="message-circle" texto="Nenhuma ainda. Quando uma conversa termina, ela guarda um resumo curto." />}
          {episodios.slice(0, 30).map(ep => (
            <View key={ep.id} style={styles.procRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="body">{ep.resumo}</Text>
                <Text variant="caption" color={palette.textMuted}>
                  {new Date(ep.em).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                  {ep.pendencias.length ? ` · ficou de: ${ep.pendencias.join('; ')}` : ''}
                </Text>
              </View>
              <Pressable onPress={() => apagarEpisodio(ep)} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Apagar da memória: ${ep.resumo}`} style={{ minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
                <Icone name="x-circle" size={20} color={palette.error} />
              </Pressable>
            </View>
          ))}
          <View style={[styles.procRow, { gap: tokens.spacing.sm }]}>
            <Icone name="eye-off" size={18} color={anonimo ? palette.primary : palette.textMuted} aceso={!!anonimo} />
            <View style={{ flex: 1 }}>
              <Text variant="body">Modo anônimo</Text>
              <Text variant="caption" color={palette.textMuted}>
                {anonimo ? 'Ligado: nada das conversas vira lembrança até desligar (ou o PC reiniciar o ELYSIUM).' : 'Para uma conversa não ser lembrada. Também por voz: "modo anônimo".'}
              </Text>
            </View>
            <VidroSwitch value={anonimo} onValueChange={alternarAnonimo} accessibilityLabel="Modo anônimo" />
          </View>
        </View>
      )}
    </View>
  );
}

// ── Monitor ───────────────────────────────────────────────────────────────────

const numOuNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * 09/12 (o dono: "a aba de monitoramento tá meio vazia"): quatro números grandes (CPU, RAM, GPU e
 * rede), o gráfico dos últimos ~2 min, há quanto tempo o PC está ligado, os discos e quem mais
 * consome — com o nome de gente. Tudo só com o painel à vista.
 */
function PainelMonitor({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [status, setStatus] = useState<TelemetryStatus>('connecting');
  const [snap, setSnap] = useState<TelemetryFrame | null>(null);
  const [hist, setHist] = useState<{ cpu: number[]; ram: number[] }>({ cpu: [], ram: [] });
  const [discos, setDiscos] = useState<DiskEntry[]>([]);
  const [pesados, setPesados] = useState<ProcessEntry[]>([]);
  const [largura, setLargura] = useState(0);

  const ativa = useAVista();
  // 13/12: com o PC fora, "Conectando…" para sempre não dizia nada.
  const pcFora = useEstadoPc().online === false;
  useEffect(
    () => (ativa ? openTelemetryStream(pairing, (f) => {
      setSnap(f);
      const cpu = numOuNull(f.cpu_pct), ram = numOuNull(f.ram_pct);
      if (cpu !== null && ram !== null) setHist((h) => ({ cpu: empurrar(h.cpu, cpu), ram: empurrar(h.ram, ram) }));
    }, setStatus) : undefined),
    [ativa, pairing.activeIp, pairing.port, pairing.token],
  );

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const d = (await callRpc(pairing, 'system.disks')).disks;
        if (vivo) setDiscos(d);
      } catch { /* segue */ }
      try {
        const r = await callRpc(pairing, 'system.processes');
        if (vivo) setPesados(r.processes);
      } catch { /* segue */ }
    })();
    return () => { vivo = false; };
  }, [pairing]);

  const cpu = numOuNull(snap?.cpu_pct);
  const ram = numOuNull(snap?.ram_pct);
  const ramUsada = numOuNull(snap?.ram_used_gb), ramTotal = numOuNull(snap?.ram_total_gb);
  const gpu = numOuNull(snap?.gpu_pct), gpuTemp = numOuNull(snap?.gpu_temp);
  const desce = numOuNull(snap?.net_down_kbps), sobe = numOuNull(snap?.net_up_kbps);
  const ligado = numOuNull(snap?.uptime_sec);
  const bateria = numOuNull(snap?.battery_pct);
  const grupos = agruparProcessos(pesados).slice(0, 5);
  const ALT = 96;

  const blocos: { rotulo: string; valor: string; nota: string; icone: NomeDeIcone }[] = [
    { rotulo: 'CPU', valor: cpu === null ? '—' : `${Math.round(cpu)}%`, nota: 'processador', icone: 'cpu' },
    { rotulo: 'RAM', valor: ram === null ? '—' : `${Math.round(ram)}%`, nota: ramUsada !== null && ramTotal ? `${String(ramUsada).replace('.', ',')} de ${Math.round(ramTotal)} GB` : 'memória', icone: 'server' },
    { rotulo: 'GPU', valor: gpu === null ? '—' : `${Math.round(gpu)}%`, nota: gpuTemp !== null ? `${Math.round(gpuTemp)} °C` : 'placa de vídeo', icone: 'monitor' },
    { rotulo: 'Rede', valor: desce === null ? '—' : velocidade(desce), nota: sobe === null ? 'download' : `↑ ${velocidade(sobe)}`, icone: 'download' },
  ];

  return (
    <View style={{ gap: tokens.spacing.md }}>
      <View style={styles.linhaAoVivo}>
        <View style={[styles.ponto, { backgroundColor: status === 'open' ? palette.success : palette.textMuted }]} />
        <Text variant="caption" color={palette.textMuted}>
          {status === 'open' ? `Ao vivo${ligado !== null ? ` · ligado há ${tempoLigado(ligado)}` : ''}` : pcFora ? 'O PC está fora · os números voltam quando ele ligar' : 'Conectando…'}
        </Text>
      </View>

      <View style={styles.grid}>
        {blocos.map((b) => (
          <View key={b.rotulo} style={[styles.blocoMonitor, { borderRadius: tokens.radii.md, borderColor: palette.glassBorder, backgroundColor: palette.surface }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icone name={b.icone} size={12} color={palette.textMuted} />
              <Text variant="caption" color={palette.textMuted}>{b.rotulo}</Text>
            </View>
            <Text variant="heading" numberOfLines={1}>{b.valor}</Text>
            <Text variant="caption" color={palette.textMuted} numberOfLines={1}>{b.nota}</Text>
          </View>
        ))}
      </View>

      <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={[styles.grafico, { borderRadius: tokens.radii.md, borderColor: palette.glassBorder, backgroundColor: palette.surface }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text variant="caption" color={palette.textMuted} style={{ flex: 1 }}>Últimos 2 minutos</Text>
          <View style={[styles.ponto, { backgroundColor: palette.primary }]} />
          <Text variant="caption" color={palette.textMuted}>CPU</Text>
          <View style={[styles.ponto, { backgroundColor: palette.success }]} />
          <Text variant="caption" color={palette.textMuted}>RAM</Text>
        </View>
        {largura > 0 && (
          <Svg width={largura - 24} height={ALT}>
            {[0.25, 0.5, 0.75].map((f) => (
              <Path key={f} d={`M0 ${ALT * f} H${largura - 24}`} stroke={palette.glassBorder} strokeWidth={1} />
            ))}
            <Path d={caminhoDoGrafico(hist.ram, largura - 24, ALT)} stroke={palette.success} strokeWidth={2} fill="none" strokeLinejoin="round" />
            <Path d={caminhoDoGrafico(hist.cpu, largura - 24, ALT)} stroke={palette.primary} strokeWidth={2} fill="none" strokeLinejoin="round" />
          </Svg>
        )}
        {hist.cpu.length < 2 && <Text variant="caption" color={palette.textMuted}>Juntando os primeiros pontos…</Text>}
      </View>

      {bateria !== null && (
        <MetricBar icon="battery" label="Bateria" percent={bateria} detail={`${Math.round(bateria)}%${snap?.battery_charging ? ' · carregando' : ''}`} />
      )}
      {discos.map(d => (
        <MetricBar key={d.name} icon="hard-drive" label={`Disco ${d.name}`} percent={d.usedPct} detail={`${d.freeGB} GB livres de ${d.totalGB}`} />
      ))}

      {grupos.length > 0 && (
        <View style={{ gap: 8, marginTop: tokens.spacing.xs }}>
          <Text variant="label" color={palette.textMuted}>Consumindo mais</Text>
          {grupos.map(g => (
            <View key={g.app} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icone name={g.sistema ? 'shield' : 'box'} size={13} color={g.sistema ? palette.textMuted : palette.primary} />
              <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>{g.app}</Text>
              <Text variant="caption" color={palette.textMuted}>{Math.round(g.cpu)}% · {tamanhoMB(g.ramMB)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// ── Processos ─────────────────────────────────────────────────────────────────

/**
 * 09/12 (o dono: "tem coisa tipo MS MP ENG, WMIPRVSE #2 — não faz sentido"): o nome de gente em
 * cima e o executável pequeno embaixo; agrupado por programa (abre para ver as partes). Os do
 * Windows levam um escudo e o aviso de encerrar é mais forte.
 */
function PainelProcessos({ pairing, onError }: { pairing: Pairing; onError: ErrorHandler }) {
  const { palette, tokens } = useTheme();
  const [processes, setProcesses] = useState<ProcessEntry[]>([]);
  const [falhou, setFalhou] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [agrupar, setAgrupar] = useState(true);
  const [aberto, setAberto] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setProcesses((await callRpc(pairing, 'system.processes', {}, { timeoutMs: 20000 })).processes);
      setFalhou(false);
    } catch (err) {
      setFalhou(semLista(err));
    } finally {
      setLoading(false);
    }
  }, [pairing]);

  useEffect(() => { load(); }, [load]);

  async function kill(proc: ProcessEntry) {
    haptica.aviso();
    const nome = nomeDoProcesso(proc);
    const confirmed = await confirmDestructive(
      `Encerrar ${nome}?`,
      proc.isSystem
        ? `É uma parte do Windows (${semSufixo(proc.name)}, número ${proc.pid}). Encerrar pode travar o PC ou derrubar a sessão.`
        : `${semSufixo(proc.name)} (número ${proc.pid}) será encerrado à força. Trabalho não salvo se perde.`,
    );
    if (confirmed !== 'confirmed') return;
    try {
      await callRpc(pairing, 'system.killProcess', { pid: proc.pid }, { confirmed: true });
      haptica.sucesso();
      setProcesses(prev => prev.filter(p => p.pid !== proc.pid));
    } catch (err) {
      onError(err, `Não consegui encerrar ${nome}`);
    }
  }

  const filtro = busca.trim().toLowerCase();
  const visiveis = filtro
    ? processes.filter(p => nomeDoProcesso(p).toLowerCase().includes(filtro) || p.name.toLowerCase().includes(filtro))
    : processes;
  const grupos = agruparProcessos(visiveis);

  const linhaDoProcesso = (proc: ProcessEntry, recuo = false) => (
    <View key={proc.pid} style={[styles.procRow, recuo && { paddingLeft: 26 }]}>
      <View style={{ flex: 1 }}>
        <Text variant="body" numberOfLines={1}>{recuo ? semSufixo(proc.name) : nomeDoProcesso(proc)}</Text>
        <Text variant="caption" color={palette.textMuted} numberOfLines={1}>
          {recuo ? `Número ${proc.pid} · ` : `${semSufixo(proc.name)} · `}{Math.round(proc.cpu)}% CPU · {tamanhoMB(proc.ramMB)}
        </Text>
      </View>
      <Pressable accessibilityLabel="Encerrar o processo" accessibilityRole="button" onPress={() => kill(proc)} hitSlop={10}>
        <Icone name="x-circle" size={20} color={proc.isSystem ? palette.textMuted : palette.error} />
      </Pressable>
    </View>
  );

  return (
    <View style={{ gap: tokens.spacing.md }}>
      <View style={styles.procRow}>
        <View style={[styles.campoBusca, { borderRadius: tokens.radii.md, borderColor: palette.border, backgroundColor: palette.surface }]}>
          <Icone name="search" size={15} color={palette.textMuted} />
          <TextInput
            value={busca}
            onChangeText={setBusca}
            placeholder="Filtrar por nome…"
            placeholderTextColor={palette.textMuted}
            style={{ flex: 1, color: palette.text, paddingVertical: 12 }}
          />
        </View>
        <Pressable accessibilityLabel="Atualizar" accessibilityRole="button" onPress={load} hitSlop={8}>
          <Icone name="refresh-cw" size={18} color={palette.textMuted} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text variant="label" style={{ flex: 1 }}>Agrupar por programa</Text>
        <VidroSwitch value={agrupar} onValueChange={setAgrupar} accessibilityLabel="Agrupar por programa" />
      </View>

      {loading && <ActivityIndicator color={palette.primary} />}
      {!loading && visiveis.length === 0 && (falhou ? <SemResposta onTentar={load} /> : <Vazio icone="cpu" texto={filtro ? 'Nada com esse nome.' : 'O PC não mostrou nenhum programa.'} />)}

      {agrupar
        ? grupos.map(g => g.partes.length === 1 ? (
          <View key={g.app} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icone name={g.sistema ? 'shield' : 'box'} size={14} color={g.sistema ? palette.textMuted : palette.primary} />
            <View style={{ flex: 1 }}>{linhaDoProcesso(g.partes[0])}</View>
          </View>
        ) : (
          <View key={g.app} style={{ gap: 8 }}>
            <Pressable onPress={() => setAberto(a => (a === g.app ? null : g.app))} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icone name={g.sistema ? 'shield' : 'box'} size={14} color={g.sistema ? palette.textMuted : palette.primary} />
              <View style={{ flex: 1 }}>
                <Text variant="body" numberOfLines={1}>{g.app}</Text>
                <Text variant="caption" color={palette.textMuted}>{g.partes.length} partes · {Math.round(g.cpu)}% CPU · {tamanhoMB(g.ramMB)}</Text>
              </View>
              <Icone name={aberto === g.app ? 'chevron-up' : 'chevron-down'} size={18} color={palette.textMuted} />
            </Pressable>
            {aberto === g.app && g.partes.map(p => linhaDoProcesso(p, true))}
          </View>
        ))
        : visiveis.map(p => linhaDoProcesso(p))}
    </View>
  );
}

// ── Janelas (bloco 87) ────────────────────────────────────────────────────────

/**
 * Janela por janela, como a barra de tarefas mostra. "Só esta" é o atalho que um controle
 * remoto pede: do sofá, deixar só o filme na tela. Fechar é o X da janela (o programa
 * pergunta se quer salvar), por isso sem biometria — quem força é o painel Processos.
 */
function PainelJanelas({ pairing, onError }: { pairing: Pairing; onError: ErrorHandler }) {
  const { palette, tokens } = useTheme();
  const [janelas, setJanelas] = useState<Janela[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [ocupada, setOcupada] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setJanelas((await callRpc(pairing, 'window.list', {}, { timeoutMs: 20000 })).janelas); setFalhou(false); }
    catch (err) { setJanelas([]); setFalhou(semLista(err)); }
  }, [pairing]);
  useEffect(() => { load(); }, [load]);

  async function agir(j: Janela, operacao: 'focar' | 'minimizar' | 'restaurar' | 'fechar' | 'so_esta') {
    haptica.medio();
    setOcupada(j.hwnd);
    try {
      await callRpc(pairing, 'window.control', { hwnd: j.hwnd, operacao }, { timeoutMs: 20000 });
      haptica.sucesso();
    } catch (err) {
      onError(err, 'Não consegui mexer na janela');
    } finally {
      setOcupada(null);
      setTimeout(load, 400);
    }
  }

  if (janelas === null) return <ActivityIndicator color={palette.primary} />;
  if (falhou) return <SemResposta onTentar={load} />;
  if (!janelas.length) return <Vazio icone="layers" texto="Nenhuma janela aberta." />;
  return (
    <View style={{ gap: tokens.spacing.sm }}>
      {janelas.map(j => (
        <Card key={j.hwnd} style={{ gap: tokens.spacing.sm, opacity: ocupada === j.hwnd ? 0.5 : 1 }}>
          <View style={styles.procRow}>
            <Icone name={j.emFoco ? 'eye' : j.minimizada ? 'minus' : 'monitor'} size={16} color={j.emFoco ? palette.primary : palette.textMuted} aceso={!!j.emFoco} />
            <View style={{ flex: 1 }}>
              <Text variant="body" numberOfLines={1}>{j.titulo}</Text>
              <Text variant="caption" color={palette.textMuted} numberOfLines={1}>
                {j.processo}{j.emFoco ? ' · em foco' : j.minimizada ? ' · minimizada' : ''}
              </Text>
            </View>
          </View>
          <View style={styles.procRow}>
            {([
              ['focar', 'eye', 'Focar'],
              ['so_esta', 'star', 'Só esta'],
              [j.minimizada ? 'restaurar' : 'minimizar', j.minimizada ? 'maximize-2' : 'minimize-2', j.minimizada ? 'Restaurar' : 'Minimizar'],
              ['fechar', 'x', 'Fechar'],
            ] as const).map(([op, icone, rotulo]) => (
              <Toque key={op} onPress={() => agir(j, op)} style={{ flex: 1 }}>
                <View style={[styles.botaoJanela, { borderRadius: tokens.radii.md, backgroundColor: op === 'fechar' ? palette.errorSoft : palette.primarySoft }]}>
                  <Icone name={icone} size={15} color={op === 'fechar' ? palette.error : palette.primary} />
                  <Text variant="caption" color={op === 'fechar' ? palette.error : palette.primary}>{rotulo}</Text>
                </View>
              </Toque>
            ))}
          </View>
        </Card>
      ))}
      <Pressable accessibilityRole="button" onPress={load} hitSlop={8} style={{ alignSelf: 'center', padding: 6 }}>
        <Text variant="caption" color={palette.textMuted}>Atualizar a lista</Text>
      </Pressable>
    </View>
  );
}

// ── Armazenamento (fase 12) ───────────────────────────────────────────────────

function tamanho(b: number): string {
  if (b >= 1e9) return `${(b / 1e9).toFixed(1).replace('.', ',')} GB`;
  if (b >= 1e6) return `${Math.round(b / 1e6)} MB`;
  return `${Math.round(b / 1e3)} kB`;
}

/**
 * O mesmo painel da aba PC do desktop: discos, o que dá para liberar sem risco (Lixeira e
 * temporários antigos, com biometria) e os maiores arquivos de Downloads — que o app não
 * apaga; o botão abre o Explorer no PC com o arquivo selecionado.
 */
function PainelArmazenamento({ pairing, onError }: { pairing: Pairing; onError: ErrorHandler }) {
  const { palette, tokens } = useTheme();
  const [dado, setDado] = useState<Armazenamento | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const load = useCallback(async (forcar = false) => {
    setFalhou(false);
    try { setDado(await callRpc(pairing, 'storage.info', forcar ? { forcar: true } : {}, { timeoutMs: 70000 })); }
    catch (err) { setFalhou(semLista(err)); }
  }, [pairing]);
  useEffect(() => { load(); }, [load]);

  async function limpar(alvo: 'lixeira' | 'temp') {
    haptica.aviso();
    const titulo = alvo === 'lixeira' ? 'Esvaziar a Lixeira do PC?' : 'Limpar os temporários do PC?';
    const texto = alvo === 'lixeira' ? 'O que está lá some de vez.' : 'Só sai o que tem mais de 2 dias; arquivo em uso fica.';
    if ((await confirmDestructive(titulo, texto)) !== 'confirmed') return;
    setOcupado(alvo);
    try {
      const r = await callRpc(pairing, 'storage.clean', { alvo }, { confirmed: true, timeoutMs: 150000 });
      haptica.sucesso();
      avisar(r.message);
      await load();
    } catch (err) { onError(err, 'Não consegui limpar'); }
    finally { setOcupado(null); }
  }

  async function abrir(alvo: 'downloads' | 'limpeza' | 'arquivo', nome?: string) {
    haptica.leve();
    try {
      const r = await callRpc(pairing, 'storage.open', nome ? { alvo, nome } : { alvo });
      if (!r.ok) avisar(r.message);
    } catch (err) { onError(err, 'Não consegui abrir no PC'); }
  }

  if (!dado) {
    if (falhou) return <SemResposta onTentar={() => void load()} />;
    return (
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 20 }}>
        <ActivityIndicator color={palette.primary} />
        <Text variant="caption" color={palette.textMuted}>Medindo o disco do PC… (alguns segundos)</Text>
      </View>
    );
  }

  const linhas: { id: 'lixeira' | 'temp' | 'downloads'; icone: NomeDeIcone; nome: string; nota: string; bytes: number }[] = [
    { id: 'lixeira', icone: 'trash-2', nome: 'Lixeira', nota: 'Some de vez ao esvaziar', bytes: dado.lixeira },
    { id: 'temp', icone: 'rotate-ccw', nome: 'Temporários', nota: 'Só o que tem mais de 2 dias', bytes: dado.temp },
    { id: 'downloads', icone: 'download', nome: 'Downloads', nota: 'Você decide o que sai', bytes: dado.downloads },
  ];

  return (
    <View style={{ gap: tokens.spacing.md }}>
      <Card style={{ gap: tokens.spacing.sm }}>
        {dado.discos.map(d => (
          <View key={d.name} style={{ gap: 4 }}>
            <View style={styles.procRow}>
              <Text variant="body" style={{ flex: 1 }}>Disco {d.name}</Text>
              <Text variant="caption" color={d.usedPct >= 95 ? palette.error : d.usedPct >= 90 ? palette.warning : palette.textMuted}>
                {String(d.freeGB).replace('.', ',')} GB livres de {String(d.totalGB).replace('.', ',')} GB
              </Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: palette.primarySoft, overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, d.usedPct)}%`, height: '100%', backgroundColor: d.usedPct >= 95 ? palette.error : d.usedPct >= 90 ? palette.warning : palette.primary }} />
            </View>
          </View>
        ))}
      </Card>
      <Text variant="label">O que dá para liberar</Text>
      {linhas.map(l => (
        <Card key={l.id} style={[styles.procRow, { opacity: ocupado === l.id ? 0.5 : 1 }]}>
          <Icone name={l.icone} size={16} color={palette.textMuted} />
          <View style={{ flex: 1 }}>
            <Text variant="body">{l.nome}</Text>
            <Text variant="caption" color={palette.textMuted}>{l.nota}</Text>
          </View>
          <Text variant="label">{tamanho(l.bytes)}</Text>
          <Toque hitSlop={6} onPress={() => (l.id === 'downloads' ? abrir('downloads') : limpar(l.id))} disabled={!!ocupado || (l.id !== 'downloads' && !l.bytes)}>
            <View style={[styles.botaoJanela, { borderRadius: tokens.radii.md, backgroundColor: l.id === 'downloads' ? palette.primarySoft : palette.errorSoft, paddingHorizontal: 12 }]}>
              <Text variant="caption" color={l.id === 'downloads' ? palette.primary : palette.error}>
                {l.id === 'downloads' ? 'Abrir' : l.id === 'lixeira' ? 'Esvaziar' : 'Limpar'}
              </Text>
            </View>
          </Toque>
        </Card>
      ))}
      {dado.grandes.length > 0 && <Text variant="label">Maiores em Downloads</Text>}
      {dado.grandes.map(g => {
        const partes = g.nome.split(/[\\/]/);
        const base = partes.pop();
        return (
          <Card key={g.nome} style={styles.procRow}>
            <Icone name="file" size={16} color={palette.textMuted} />
            <View style={{ flex: 1 }}>
              <Text variant="body" numberOfLines={1}>{base}</Text>
              <Text variant="caption" color={palette.textMuted} numberOfLines={1}>
                {['Downloads', ...partes].join(' › ')} · {new Date(g.em).toLocaleDateString('pt-BR')}
              </Text>
            </View>
            <Text variant="label">{tamanho(g.bytes)}</Text>
            <Pressable accessibilityRole="button" onPress={() => abrir('arquivo', g.nome)} hitSlop={8} accessibilityLabel="Mostrar no PC">
              <Icone name="external-link" size={16} color={palette.primary} />
            </Pressable>
          </Card>
        );
      })}
      <Button title="Limpeza de Disco do Windows" variant="secondary" onPress={() => abrir('limpeza')} />
      <Pressable accessibilityRole="button" onPress={() => { setDado(null); load(true); }} hitSlop={8} style={{ alignSelf: 'center', padding: 6 }}>
        <Text variant="caption" color={palette.textMuted}>Medir de novo</Text>
      </Pressable>
    </View>
  );
}

// ── Programas ─────────────────────────────────────────────────────────────────

type ItemPrograma = { nome: string; appId?: string; exe?: string };

/** Ícones já pedidos ao PC (PNG em base64, ou null = fica a inicial). Vale para a sessão do app. */
const ICONES = new Map<string, string | null>();

/**
 * 09/12 (o dono: "aparece BlueStacks e Câmera, que nem tenho mais"): a lista agora é o que está
 * instalado de verdade no PC — o mesmo do Menu Iniciar — com o ícone de cada um. "Abertos agora"
 * no topo, cruzando com os processos com janela; o X fecha pelo processo. Com um PC antigo
 * (sem `instalados`), cai no catálogo de antes.
 */
function PainelProgramas({ pairing, onError }: { pairing: Pairing; onError: ErrorHandler }) {
  const { palette, tokens } = useTheme();
  const [itens, setItens] = useState<ItemPrograma[]>([]);
  const [falhou, setFalhou] = useState(false);
  const [abertos, setAbertos] = useState<{ app: ItemPrograma; processo: string }[] | null>(null);
  const [icones, setIcones] = useState<Record<string, string | null>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');

  const load = useCallback(async (forcar = false) => {
    setLoading(true);
    try {
      const res = await callRpc(pairing, 'apps.list', forcar ? { forcar: true } : {}, { timeoutMs: 25000 });
      setItens(res.instalados ?? res.apps.map((a) => ({ nome: a.key })));
      setFalhou(false);
    } catch (err) {
      setFalhou(semLista(err));
    } finally {
      setLoading(false);
    }
  }, [pairing]);

  useEffect(() => { load(); }, [load]);

  // Segunda fase: o que está aberto (um PowerShell no PC) e os ícones, um de cada vez.
  useEffect(() => {
    if (itens.length === 0) return;
    let vivo = true;
    (async () => {
      try {
        const r = await callRpc(pairing, 'apps.running', {}, { timeoutMs: 20000 });
        if (vivo) setAbertos(abertosDosInstalados(itens.map((i) => ({ nome: i.nome, appId: i.appId ?? '', exe: i.exe })), r.apps)
          .map((a) => ({ app: itens.find((i) => i.nome === a.app.nome)!, processo: a.processo })));
      } catch { if (vivo) setAbertos([]); }
      for (const i of itens) {
        if (!vivo) return;
        if (!i.appId || !i.exe) continue;
        if (ICONES.has(i.appId)) continue;
        try {
          const { png } = await callRpc(pairing, 'apps.icone', { appId: i.appId }, { timeoutMs: 8000 });
          ICONES.set(i.appId, png);
        } catch { ICONES.set(i.appId, null); }
        if (vivo) setIcones(Object.fromEntries(ICONES));
      }
    })();
    if (ICONES.size) setIcones(Object.fromEntries(ICONES));
    return () => { vivo = false; };
  }, [itens, pairing]);

  async function abrir(i: ItemPrograma) {
    setOcupado(i.nome);
    try {
      await callRpc(pairing, 'apps.open', i.appId ? { appId: i.appId } : { name: i.nome }, { timeoutMs: 15000 });
      haptica.sucesso();
    } catch (err) {
      onError(err, `Não consegui abrir ${i.nome}`);
    } finally {
      setOcupado(null);
    }
  }

  async function fechar(a: { app: ItemPrograma; processo: string }) {
    haptica.aviso();
    const confirmed = await confirmDestructive(`Fechar ${a.app.nome}?`, 'O programa será encerrado à força no PC. Trabalho não salvo se perde.');
    if (confirmed !== 'confirmed') return;
    setOcupado(a.app.nome);
    try {
      await callRpc(pairing, 'apps.close', a.app.appId ? { processo: a.processo, name: a.app.nome } : { name: a.app.nome }, { confirmed: true, timeoutMs: 15000 });
      haptica.sucesso();
      setAbertos((l) => (l ?? []).filter((x) => x.app.nome !== a.app.nome));
    } catch (err) {
      onError(err, `Não consegui fechar ${a.app.nome}`);
    } finally {
      setOcupado(null);
    }
  }

  const filtro = busca.trim().toLowerCase();
  const visiveis = filtro ? itens.filter((i) => i.nome.toLowerCase().includes(filtro)) : itens;

  const icone = (i: ItemPrograma, tam = 30) => {
    const png = i.appId ? icones[i.appId] : null;
    return png
      ? <Image source={{ uri: `data:image/png;base64,${png}` }} style={{ width: tam, height: tam }} />
      : (
        <View style={{ width: tam, height: tam, borderRadius: tam / 3, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.primarySoft }}>
          <Text variant="label" color={palette.primary}>{i.nome.charAt(0).toUpperCase()}</Text>
        </View>
      );
  };

  return (
    <View style={{ gap: tokens.spacing.md }}>
      <View style={styles.procRow}>
        <View style={[styles.campoBusca, { borderRadius: tokens.radii.md, borderColor: palette.border, backgroundColor: palette.surface }]}>
          <Icone name="search" size={15} color={palette.textMuted} />
          <TextInput
            value={busca}
            onChangeText={setBusca}
            placeholder="Buscar programa…"
            placeholderTextColor={palette.textMuted}
            style={{ flex: 1, color: palette.text, paddingVertical: 12 }}
          />
        </View>
        <Pressable accessibilityLabel="Atualizar a lista" accessibilityRole="button" onPress={() => load(true)} hitSlop={8}>
          <Icone name="refresh-cw" size={18} color={palette.textMuted} />
        </Pressable>
      </View>

      {!loading && !falhou && (
        <View style={{ gap: tokens.spacing.sm }}>
          <Text variant="label" color={palette.textMuted}>Abertos agora</Text>
          {abertos === null ? (
            <View style={styles.linhaAoVivo}>
              <ActivityIndicator size="small" color={palette.primary} />
              <Text variant="caption" color={palette.textMuted}>Procurando o que está aberto…</Text>
            </View>
          ) : abertos.length === 0 ? (
            <Text variant="caption" color={palette.textMuted}>Nenhum programa aberto.</Text>
          ) : (
            <View style={styles.grid}>
              {abertos.map(a => (
                <View key={a.app.nome} style={[styles.chipAberto, { borderRadius: tokens.radii.full, backgroundColor: palette.primarySoft }]}>
                  <FundoVidro cor={palette.primarySoft} />
                  {icone(a.app, 18)}
                  <Text variant="caption" color={palette.primary} numberOfLines={1} style={{ maxWidth: 150 }}>{a.app.nome}</Text>
                  {ocupado === a.app.nome
                    ? <ActivityIndicator size="small" color={palette.primary} />
                    : (
                      <Pressable accessibilityLabel={`Fechar ${a.app.nome}`} accessibilityRole="button" onPress={() => fechar(a)} hitSlop={8}>
                        <Icone name="x" size={14} color={palette.error} />
                      </Pressable>
                    )}
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {!falhou && <Text variant="label" color={palette.textMuted}>{loading ? 'Instalados' : `Instalados · ${itens.length}`}</Text>}
      {loading && <ActivityIndicator color={palette.primary} />}
      {!loading && visiveis.length === 0 && (falhou ? <SemResposta onTentar={() => void load()} /> : <Vazio icone="grid" texto={filtro ? 'Nenhum programa com esse nome.' : 'Nenhum programa encontrado no PC.'} />)}
      {visiveis.map(i => (
        <Pressable key={i.appId ?? i.nome} onPress={() => abrir(i)} disabled={ocupado === i.nome} accessibilityRole="button" accessibilityLabel={`Abrir ${i.nome}`}
          style={({ pressed }) => [styles.procRow, { opacity: pressed ? 0.6 : 1 }]}>
          {icone(i)}
          <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>{i.nome}</Text>
          {ocupado === i.nome
            ? <ActivityIndicator size="small" color={palette.primary} />
            : <Icone name="arrow-up-right" size={16} color={palette.textMuted} />}
        </Pressable>
      ))}
    </View>
  );
}

// ── Energia ───────────────────────────────────────────────────────────────────

const POWER_BUTTONS: { op: PowerOperation; label: string; icon: NomeDeIcone; warn: string }[] = [
  { op: 'lock', label: 'Bloquear', icon: 'lock', warn: 'A tela do PC será bloqueada.' },
  { op: 'sleep', label: 'Suspender', icon: 'moon', warn: 'O PC vai suspender.' },
  { op: 'restart', label: 'Reiniciar', icon: 'rotate-cw', warn: 'O PC reinicia em 30 segundos. Trabalho não salvo se perde.' },
  { op: 'shutdown', label: 'Desligar', icon: 'power', warn: 'O PC desliga em 30 segundos. Trabalho não salvo se perde.' },
];

function PainelEnergia({ pairing, onError }: { pairing: Pairing; onError: ErrorHandler }) {
  const { palette, tokens } = useTheme();
  const [ligandoOllama, setLigandoOllama] = useState(false);

  /** 08/12: o PC não liga mais o Ollama sozinho (abria a janela dele no meio do jogo) — é por aqui. */
  async function ligarOllama() {
    setLigandoOllama(true);
    try {
      const r = await callRpc(pairing, 'system.saude.consertar', { item: 'ollama' }, { timeoutMs: 30000 });
      haptica.sucesso();
      avisar(r.message);
    } catch (err) {
      onError(err, 'Não consegui ligar o Ollama');
    } finally {
      setLigandoOllama(false);
    }
  }

  async function power(op: PowerOperation, label: string, warn: string) {
    haptica.aviso();
    const confirmed = await confirmDestructive(`${label} o PC?`, warn);
    if (confirmed !== 'confirmed') return;
    try {
      const res = await callRpc(pairing, 'power.control', { operation: op }, { confirmed: true });
      haptica.sucesso();
      avisar(res.message);
    } catch (err) {
      onError(err, `Não consegui ${label.toLowerCase()}`);
    }
  }

  return (
    <View style={{ gap: tokens.spacing.md }}>
      <View style={styles.grid}>
        {POWER_BUTTONS.map(b => {
          const perigo = b.op === 'shutdown' || b.op === 'restart';
          return (
            <Toque
              key={b.op}
              haptico={null}
              onPress={() => power(b.op, b.label, b.warn)}
              style={[styles.powerTile, { borderRadius: tokens.radii.md, backgroundColor: perigo ? palette.errorSoft : palette.primarySoft }]}
            >
              <Icone name={b.icon} size={22} color={perigo ? palette.error : palette.primary} />
              <Text variant="label" color={perigo ? palette.error : palette.primary}>
                {b.label}
              </Text>
            </Toque>
          );
        })}
      </View>
      <Dica texto="Agendar para mais tarde fica no card Energia da Início." />
      <Button variant="secondary" title="Ligar o Ollama" onPress={ligarOllama} loading={ligandoOllama} />
      <Button
        variant="ghost"
        title="Cancelar desligamento agendado"
        onPress={() => power('cancel', 'Cancelar', 'O desligamento agendado será abortado.')}
      />
    </View>
  );
}

// ── Área de transferência ─────────────────────────────────────────────────────

function PainelTransferencia({ pairing, onError }: { pairing: Pairing; onError: ErrorHandler }) {
  const { palette, tokens } = useTheme();
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pull() {
    setBusy(true);
    try {
      const res = await callRpc(pairing, 'clipboard.get');
      setText(res.text);
      if (res.text) await Clipboard.setStringAsync(res.text);
      haptica.sucesso();
    } catch (err) {
      onError(err, 'Não consegui ler a área de transferência do PC');
    } finally {
      setBusy(false);
    }
  }

  async function push() {
    setBusy(true);
    try {
      const value = await Clipboard.getStringAsync();
      if (!value) {
        avisar('Não há nada copiado no celular.');
        return;
      }
      await callRpc(pairing, 'clipboard.set', { text: value });
      setText(value);
      haptica.sucesso();
      avisar('Colado na área de transferência do PC.');
    } catch (err) {
      onError(err, 'Não consegui enviar para o PC');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: tokens.spacing.md }}>
      <Dica texto="Puxar copia o que está no PC para o celular; mandar faz o inverso." />
      {text !== null && (
        <Card style={{ padding: tokens.spacing.md }}>
          <Text variant="caption" color={palette.textMuted} numberOfLines={6}>
            {text || '(vazio)'}
          </Text>
        </Card>
      )}
      <View style={{ flexDirection: 'row', gap: tokens.spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button variant="secondary" title="Puxar do PC" onPress={pull} loading={busy} />
        </View>
        <View style={{ flex: 1 }}>
          <Button variant="primary" title="Mandar pro PC" onPress={push} loading={busy} />
        </View>
      </View>
    </View>
  );
}

// ── Peças comuns dos painéis ──────────────────────────────────────────────────

/** Uma linha de orientação no topo do painel — o que a gaveta antiga punha no subtítulo. */
function Dica({ texto }: { texto: string }) {
  const { palette } = useTheme();
  return <Text variant="caption" color={palette.textMuted}>{texto}</Text>;
}

/**
 * Estado vazio com ícone, no lugar de uma linha cinza perdida: uma lista vazia ainda
 * precisa parecer uma tela terminada, não uma tela que falhou em carregar.
 */
/** A lista não veio: o painel mostra isso (com "Tentar de novo") em vez de parecer vazio. */
function semLista(err: unknown): true {
  if (err instanceof AuthError) avisarTokenRecusado();
  return true;
}

function SemResposta({ onTentar }: { onTentar: () => void }) {
  return <EmptyState icone="wifi-off" texto="O PC não respondeu." acao={{ rotulo: 'Tentar de novo', onPress: onTentar }} />;
}

function Vazio({ icone, texto }: { icone: NomeDeIcone; texto: string }) {
  const { palette, tokens } = useTheme();
  return (
    <View style={[styles.vazio, { paddingVertical: tokens.spacing.xl }]}>
      <Icone name={icone} size={26} color={palette.textMuted} />
      <Text variant="caption" color={palette.textMuted}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centerCard: { alignItems: 'center', paddingVertical: 40 },
  descida: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 28 },
  expandir: {
    position: 'absolute', top: 8, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.28)',
  },
  mesa: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 64, overflow: 'hidden' },
  musica: { height: 300 },
  linhaMusica: { flexDirection: 'row', gap: 8 },
  pilulaMusica: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)' },
  par: { flexDirection: 'row', gap: 12 },
  teclas: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tecla: { flexBasis: '30%', flexGrow: 1 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, minHeight: 36 },
  linhaHero: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconeHero: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  barraMidia: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grupoMidia: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  divisor: { width: 1, height: 22 },
  procRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  botaoJanela: { alignItems: 'center', gap: 3, paddingVertical: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  powerTile: { flexGrow: 1, minWidth: '45%', alignItems: 'center', gap: 6, paddingVertical: 16 },
  input: { flex: 1, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 10 },
  sendBtn: { width: 46, alignItems: 'center', justifyContent: 'center' },
  chipAberto: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingLeft: 12, paddingRight: 10 },
  campoBusca: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12,
  },
  linhaAoVivo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  blocoMonitor: { width: '48%', flexGrow: 1, gap: 2, padding: 12, borderWidth: StyleSheet.hairlineWidth },
  grafico: { gap: 8, padding: 12, borderWidth: StyleSheet.hairlineWidth },
  ponto: { width: 7, height: 7, borderRadius: 4 },
  vazio: { alignItems: 'center', gap: 8 },
});
