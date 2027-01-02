import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Image, Modal, Pressable, StyleSheet, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../components/Icone';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { paletaViva } from '../widgets/icones';
import { useMidiaDoCelular, type MidiaCel, type OpMidia } from '../lib/midiaCelular';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useOcioso } from '../lib/ritmo';
import { minutos } from '../lib/tempoDaFaixa';
import { TrilhaDeTempo } from '../components/TrilhaDeTempo';
import { Pairing } from '../lib/pairing';
import { callRpc, NowPlaying } from '../lib/rpc';
import { errMessage } from '../lib/errors';
import { getPalette, TemaEscuro, useTheme } from '../theme';
import { EmptyState, GradienteVivo, Text } from '../components/ui';
import { FolhaMusica } from '../components/musica/FolhaMusica';
import { passarPara } from '../lib/musica';

/** Cor da marca do Spotify — a mesma nos dois apps, independente do tema escolhido. */
const SPOTIFY_GREEN = '#1db954';

/** De quanto em quanto tempo perguntamos ao PC o que está tocando. */
const POLL_MS = 5000;

/**
 * 01/12 (o dono: "o player colorido junto à música, com animaçãozinha"): a capa respira devagar
 * enquanto toca (só transform, na thread de UI; pausada, para).
 */
function CapaViva({ uri, tocando, raio, sombra }: { uri: string; tocando: boolean; raio: number; sombra: string }) {
  const e = useSharedValue(1), viva = !useOcioso() && tocando;
  useEffect(() => {
    if (!viva) { cancelAnimation(e); e.value = withTiming(1, { duration: 400 }); return; }
    e.value = withRepeat(withTiming(1.035, { duration: 2600, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }), -1, true);
    return () => cancelAnimation(e);
  }, [viva, e]);
  const estilo = useAnimatedStyle(() => ({ transform: [{ scale: e.value }] }));
  return (
    <Animated.View style={[{ width: '100%', aspectRatio: 1, borderRadius: raio, shadowColor: sombra, shadowOpacity: 0.6, shadowRadius: 24, elevation: 18 }, estilo]}>
      <Image source={{ uri }} style={{ width: '100%', height: '100%', borderRadius: raio }} />
    </Animated.View>
  );
}

/**
 * 02/12 (o dono: "o widget de música vai para o player dentro do ELYSIUM"): a música que toca NO
 * CELULAR (Spotify, YouTube Music… do aparelho) aparece aqui também, com a capa, a cor e os
 * controles do próprio player do celular. Sem barra de tempo: o Android não dá a posição para todos.
 */
function PainelCelular({ cel, controlar, onIr, destaque, raio }: { cel: MidiaCel; controlar: (op: OpMidia) => boolean; onIr: (ms: number) => void; destaque: string; raio: number }) {
  const { palette, tokens } = useTheme();
  return (
    <View style={{ flex: 1, paddingHorizontal: tokens.spacing.xl, justifyContent: 'center', gap: tokens.spacing.xl }}>
      {cel.arte ? (
        <CapaViva uri={cel.arte} tocando={cel.tocando} raio={raio} sombra={destaque} />
      ) : (
        <View style={[styles.artFallback, { backgroundColor: palette.primarySoft, borderRadius: raio }]}>
          <Icone name="music" size={56} color={palette.primary} />
        </View>
      )}
      <View style={{ gap: 2 }}>
        <Text variant="heading" numberOfLines={2}>{cel.titulo}</Text>
        <Text variant="body" color={palette.textMuted} numberOfLines={1}>{cel.artista}</Text>
        <Text variant="caption" color={palette.textMuted} numberOfLines={1}>{cel.app} · neste celular</Text>
      </View>
      {!!cel.durMs && <Barra posMs={(cel.posMs ?? 0) + (cel.tocando ? Date.now() - (cel.lidoEm ?? Date.now()) : 0)} durMs={cel.durMs} cor={destaque} onIr={onIr} />}
      <View style={[styles.controls, { justifyContent: 'center', gap: 44 }]}>
        <Pressable accessibilityLabel="Faixa anterior" accessibilityRole="button" onPress={() => controlar('previous')} hitSlop={10}>
          <Icone name="skip-back" size={28} color={palette.text} />
        </Pressable>
        <Pressable onPress={() => controlar('play')} accessibilityRole="button" accessibilityLabel={cel.tocando ? 'Pausar' : 'Tocar'} style={[styles.playBtn, { backgroundColor: destaque }]}>
          <Icone name={cel.tocando ? 'pause' : 'play'} size={26} color="#fff" />
        </Pressable>
        <Pressable accessibilityLabel="Próxima faixa" accessibilityRole="button" onPress={() => controlar('skip')} hitSlop={10}>
          <Icone name="skip-forward" size={28} color={palette.text} />
        </Pressable>
      </View>
    </View>
  );
}

/** A barra do player, com os tempos embaixo: arrasta ou toca em qualquer ponto. */
function Barra({ posMs, durMs, cor, onIr }: { posMs: number; durMs: number; cor: string; onIr: (ms: number) => void }) {
  const { palette } = useTheme();
  const [prova, setProva] = useState<number | null>(null);
  return (
    <View>
      <TrilhaDeTempo foi={Math.min(1, posMs / durMs)} durMs={durMs} onIr={onIr} onProva={setProva} style={styles.seekToque}>
        {(f, segurando) => (
          <>
            <View style={[styles.seekTrack, { backgroundColor: palette.border }]}><View style={[styles.seekFill, { width: `${f * 100}%`, backgroundColor: cor }]} /></View>
            <View style={[styles.seekPonta, { left: `${f * 100}%`, backgroundColor: cor }, segurando && { transform: [{ scale: 1.5 }] }]} />
          </>
        )}
      </TrilhaDeTempo>
      <View style={styles.timeRow}>
        <Text variant="caption" color={palette.textMuted}>{minutos(prova ?? Math.min(posMs, durMs))}</Text>
        <Text variant="caption" color={palette.textMuted}>{minutos(durMs)}</Text>
      </View>
    </View>
  );
}

/**
 * Estado do player, compartilhado entre a barra compacta e a tela cheia.
 *
 * O progresso avança localmente entre as consultas: perguntar ao Spotify a cada
 * segundo só para mover uma barra seria desperdício de rede e de cota da API.
 */
export function useSpotify(pairing: Pairing, active: boolean) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [now, setNow] = useState<NowPlaying | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const poll = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const status = await callRpc(pairing, 'spotify.status');
      setConnected(status.connected);
      if (!status.connected) { setNow(null); return; }
      const res = await callRpc(pairing, 'spotify.nowPlaying');
      setNow(res.nowPlaying);
      setError(null);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      inFlight.current = false;
    }
  }, [pairing]);

  useEffect(() => {
    if (!active) return;
    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
  }, [active, poll]);

  // Avanço local do progresso, entre uma consulta e outra.
  useEffect(() => {
    if (!active || !now?.isPlaying) return;
    const timer = setInterval(() => {
      setNow(prev => prev && prev.isPlaying
        ? { ...prev, progressMs: Math.min(prev.durationMs, prev.progressMs + 1000) }
        : prev);
    }, 1000);
    return () => clearInterval(timer);
  }, [active, now?.isPlaying]);

  const send = useCallback(async (
    method: 'spotify.command' | 'spotify.volume' | 'spotify.seek' | 'spotify.shuffle' | 'spotify.repeat',
    params: Record<string, unknown>,
  ) => {
    try {
      await callRpc(pairing, method as never, params);
      // O Spotify demora um instante para refletir a mudança; sem a pausa a consulta
      // devolveria o estado anterior.
      setTimeout(poll, 400);
    } catch (err) {
      setError(errMessage(err));
    }
  }, [pairing, poll]);

  return { connected, now, error, poll, send, setNow };
}

/** Barra compacta: o que está tocando, com play/pause e atalho para a tela cheia. */
export function SpotifyBar({
  pairing,
  onOpen,
  semCard,
}: {
  pairing: Pairing;
  onOpen: () => void;
  /**
   * Dentro de um card da tela Início: o card já desenha a superfície, e um estado vazio
   * silencioso deixaria um card em branco. Fora dele a barra some quando nada toca, que é
   * o comportamento certo para um item flutuando na tela.
   */
  semCard?: boolean;
}) {
  const { palette, tokens } = useTheme();
  const { connected, now, send, setNow } = useSpotify(pairing, true);

  if (connected === false || !now) {
    if (!semCard) return null;
    return (
      <Text variant="caption" color={palette.textMuted}>
        {connected === false ? "Spotify não conectado no PC." : "Nada tocando."}
      </Text>
    );
  }

  function togglePlay() {
    const wasPlaying = now!.isPlaying;
    // Reflete na hora: esperar a próxima consulta faz o botão parecer travado.
    setNow(prev => prev ? { ...prev, isPlaying: !wasPlaying } : prev);
    send('spotify.command', { operation: wasPlaying ? 'pause' : 'play' });
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      style={[styles.bar, semCard
        ? { paddingHorizontal: 0, paddingVertical: 0 }
        : { backgroundColor: palette.surfaceRaised, borderRadius: tokens.radii.md }]}
    >
      {now.albumArt
        ? <Image source={{ uri: now.albumArt }} style={{ width: 44, height: 44, borderRadius: tokens.radii.sm }} />
        : <View style={[styles.barArtFallback, { backgroundColor: palette.primarySoft, borderRadius: tokens.radii.sm }]}>
            <Icone name="music" size={18} color={palette.primary} />
          </View>}

      <View style={{ flex: 1 }}>
        <Text variant="body" numberOfLines={1}>{now.track}</Text>
        <Text variant="caption" color={palette.textMuted} numberOfLines={1}>{now.artist}</Text>
      </View>

      <Pressable onPress={togglePlay} hitSlop={10} accessibilityRole="button" accessibilityLabel={now.isPlaying ? 'Pausar' : 'Tocar'} style={[styles.barPlay, { backgroundColor: SPOTIFY_GREEN }]}>
        <Icone name={now.isPlaying ? 'pause' : 'play'} size={16} color="#fff" />
      </Pressable>
    </Pressable>
  );
}

/** Player em tela cheia — capa grande, progresso arrastável, volume e modos. */
export default function SpotifyPlayer({
  pairing,
  visible,
  onClose,
}: {
  pairing: Pairing;
  visible: boolean;
  onClose: () => void;
}) {
  const { palette: doTema, tokens, name, familia } = useTheme();
  const insets = useSafeAreaInsets();
  const { connected, now, error, poll, send, setNow } = useSpotify(pairing, visible);
  const [connecting, setConnecting] = useState(false);
  const [folha, setFolha] = useState(false);
  // 02/12 (o dono: "às vezes funciona, às vezes não; foque no Spotify"): a tela completa da conta
  // Spotify (pelo PC) manda sempre que existe; a leitura do celular só entra sem ela (PC fora,
  // Spotify não conectado) — antes as duas se revezavam e a tela pulava.
  const { cel, controlar } = useMidiaDoCelular(visible);
  const doCelular = !!cel && !now;

  async function connect() {
    setConnecting(true);
    try {
      await callRpc(pairing, 'spotify.login');
      // O login termina no navegador do PC; reconsultar depois evita obrigar o
      // usuário a fechar e reabrir a tela.
      setTimeout(poll, 8000);
    } finally {
      setConnecting(false);
    }
  }

  function togglePlay() {
    if (!now) return;
    const wasPlaying = now.isPlaying;
    setNow(prev => prev ? { ...prev, isPlaying: !wasPlaying } : prev);
    send('spotify.command', { operation: wasPlaying ? 'pause' : 'play' });
  }

  function seekTo(target: number) {
    setNow(prev => prev ? { ...prev, progressMs: target } : prev);
    send('spotify.seek', { positionMs: target });
  }

  function cycleRepeat() {
    const order = ['off', 'context', 'track'] as const;
    const next = order[(order.indexOf(now?.repeat ?? 'off') + 1) % order.length];
    send('spotify.repeat', { state: next });
  }

  // 01/12: a cor da capa pinta o fundo e os destaques (PC 2.71.0+; antes, o verde de sempre).
  // 09/12: e agora várias cores da capa, num fundo que vai e volta devagar enquanto toca.
  const corDaVez = doCelular ? cel?.cor : now?.cor;
  const coresDaVez = doCelular ? cel?.cores : now?.cores;
  const cores = corDaVez || coresDaVez?.length ? paletaViva(coresDaVez?.length ? coresDaVez : [corDaVez], SPOTIFY_GREEN) : null;
  const tocandoAgora = doCelular ? !!cel?.tocando : !!now?.isPlaying;
  const destaque = cores?.fundo[0] ?? SPOTIFY_GREEN;
  // Com a cor da capa no fundo, a letra é sempre clara: no tema claro o cinza sumia em cima dela.
  const palette = cores ? { ...getPalette(name, familia, false), fontes: doTema.fontes, textMuted: '#FFFFFFC7' } : doTema;

  const tela = (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* O Modal é outra janela no Android: sem esta raiz, a barra não sente o dedo. */}
      <GestureHandlerRootView
        style={[
          styles.root,
          {
            backgroundColor: palette.background,
            paddingTop: insets.top,
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        {cores && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <GradienteVivo fundo={cores.fundo} brilho={cores.brilho} ativo={visible && tocandoAgora} style={StyleSheet.absoluteFill} />
            <LinearGradient
              colors={['transparent', `${palette.background}99`, palette.background]}
              locations={[0.35, 0.72, 1]}
              style={StyleSheet.absoluteFill}
            />
          </View>
        )}
        <View style={[styles.header, { paddingHorizontal: tokens.spacing.lg }]}>
          <Icone name="music" size={18} color={cores ? palette.text : SPOTIFY_GREEN} />
          <Text variant="label" style={{ flex: 1 }}>{doCelular ? cel!.app : 'Spotify'}</Text>
          <Pressable accessibilityLabel="Sugestões e meus gostos" accessibilityRole="button" onPress={() => setFolha(true)} hitSlop={10} style={{ marginRight: 14 }}>
            <Icone name="compass" size={22} color={palette.text} />
          </Pressable>
          <Pressable accessibilityLabel="Fechar o player" accessibilityRole="button" onPress={onClose} hitSlop={12}>
            <Icone name="chevron-down" size={26} color={palette.text} />
          </Pressable>
        </View>

        {doCelular ? (
          <PainelCelular cel={cel!} controlar={controlar} onIr={(ms) => { if (!controlar(`ir:${ms}`)) send('spotify.seek', { positionMs: ms }); }} destaque={destaque} raio={tokens.radii.lg} />
        ) : connected === null && error ? (
          <View style={styles.center}><EmptyState icone="wifi-off" texto="O PC não respondeu." acao={{ rotulo: 'Tentar de novo', onPress: () => void poll() }} /></View>
        ) : connected === null ? (
          <View style={styles.center}><ActivityIndicator color={palette.primary} /></View>
        ) : connected === false ? (
          <View style={styles.center}>
            <Icone name="music" size={40} color={palette.textMuted} />
            <Text variant="body" color={palette.textMuted} style={{ textAlign: 'center' }}>
              Conecte sua conta para ver o que está tocando e controlar a faixa.
            </Text>
            <Text variant="caption" color={palette.textMuted} style={{ textAlign: 'center' }}>
              A autorização acontece no navegador do PC.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={connect}
              style={[styles.connectBtn, { backgroundColor: SPOTIFY_GREEN, borderRadius: tokens.radii.full }]}
            >
              {connecting
                ? <ActivityIndicator size="small" color="#0B2B16" />
                : <Text variant="label" color="#0B2B16">Conectar Spotify</Text>}
            </Pressable>
          </View>
        ) : !now ? (
          <View style={styles.center}>
            <Icone name="pause-circle" size={40} color={palette.textMuted} />
            <Text variant="body" color={palette.textMuted} style={{ textAlign: 'center' }}>
              Nada tocando. Abra o Spotify em algum dispositivo e dê play.
            </Text>
            {error && <Text variant="caption" color={palette.error}>{error}</Text>}
          </View>
        ) : (
          <View style={{ flex: 1, paddingHorizontal: tokens.spacing.xl, justifyContent: 'center', gap: tokens.spacing.xl }}>
            {now.albumArt ? (
              <CapaViva uri={now.albumArt} tocando={now.isPlaying} raio={tokens.radii.lg} sombra={destaque} />
            ) : (
              <View style={[styles.artFallback, { backgroundColor: palette.primarySoft, borderRadius: tokens.radii.lg }]}>
                <Icone name="music" size={56} color={palette.primary} />
              </View>
            )}

            <View style={{ gap: 2 }}>
              <Text variant="heading" numberOfLines={2}>{now.track}</Text>
              <Text variant="body" color={palette.textMuted} numberOfLines={1}>{now.artist}</Text>
              <Text variant="caption" color={palette.textMuted} numberOfLines={1}>{now.album}</Text>
            </View>

            {now.durationMs > 0 && <Barra posMs={now.progressMs} durMs={now.durationMs} cor={cores?.acento ?? SPOTIFY_GREEN} onIr={seekTo} />}

            <View style={styles.controls}>
              <Pressable accessibilityLabel="Aleatório" accessibilityRole="button" onPress={() => send('spotify.shuffle', { on: !now.shuffle })} hitSlop={8}>
                <Icone name="shuffle" size={20} color={now.shuffle ? (cores?.acento ?? SPOTIFY_GREEN) : palette.textMuted} aceso={!!now.shuffle} />
              </Pressable>

              <Pressable accessibilityLabel="Faixa anterior" accessibilityRole="button" onPress={() => send('spotify.command', { operation: 'previous' })} hitSlop={8}>
                <Icone name="skip-back" size={26} color={palette.text} />
              </Pressable>

              <Pressable onPress={togglePlay} accessibilityRole="button" accessibilityLabel={now.isPlaying ? 'Pausar' : 'Tocar'} style={[styles.playBtn, { backgroundColor: destaque }]}>
                <Icone name={now.isPlaying ? 'pause' : 'play'} size={26} color="#fff" />
              </Pressable>

              <Pressable accessibilityLabel="Próxima faixa" accessibilityRole="button" onPress={() => send('spotify.command', { operation: 'next' })} hitSlop={8}>
                <Icone name="skip-forward" size={26} color={palette.text} />
              </Pressable>

              <Pressable onPress={cycleRepeat} hitSlop={12} accessibilityRole="button" accessibilityLabel={now.repeat === 'off' ? 'Repetir: desligado' : now.repeat === 'track' ? 'Repetir esta faixa' : 'Repetir a lista'}>
                <Icone
                  name={now.repeat === 'track' ? 'repeat' : 'repeat'}
                  size={20}
                  color={now.repeat !== 'off' ? SPOTIFY_GREEN : palette.textMuted}
                />
                {/* O ícone é o mesmo nos dois modos; o "1" é o que diferencia repetir
                    a faixa de repetir a lista. */}
                {now.repeat === 'track' && (
                  <Text variant="caption" color={SPOTIFY_GREEN} style={styles.repeatOne}>1</Text>
                )}
              </Pressable>
            </View>

            {now.volumePercent !== null && (
              <View style={styles.volRow}>
                <Icone name="volume-1" size={16} color={palette.textMuted} />
                {[0, 25, 50, 75, 100].map(level => (
                  <Pressable
                    key={level}
                    onPress={() => send('spotify.volume', { percent: level })}
                    accessibilityRole="button" accessibilityLabel={`Volume em ${level}%`} hitSlop={{ top: 20, bottom: 20 }}
                    style={[
                      styles.volStep,
                      {
                        borderRadius: tokens.radii.full,
                        backgroundColor: now.volumePercent! >= level ? SPOTIFY_GREEN : palette.border,
                      },
                    ]}
                  />
                ))}
                <Text variant="caption" color={palette.textMuted}>{now.volumePercent}%</Text>
              </View>
            )}

            {now.device && (
              <View style={styles.aparelho}>
                <Text variant="caption" color={palette.textMuted}>Tocando em {now.device}</Text>
                <Pressable onPress={() => { void passarPara(pairing, 'celular').then(() => setTimeout(poll, 800)); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Continuar neste celular">
                  <Icone name="smartphone" size={16} color={palette.textMuted} />
                </Pressable>
                <Pressable onPress={() => { void passarPara(pairing, 'pc').then(() => setTimeout(poll, 800)); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Continuar no PC">
                  <Icone name="monitor" size={16} color={palette.textMuted} />
                </Pressable>
              </View>
            )}
          </View>
        )}
        {folha ? <FolhaMusica pairing={pairing} onFechar={() => setFolha(false)} /> : null}
      </GestureHandlerRootView>
    </Modal>
  );
  return <TemaEscuro cor={cores?.acento ?? null}>{tela}</TemaEscuro>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 },
  connectBtn: { paddingHorizontal: 28, paddingVertical: 14, marginTop: 8 },
  artFallback: { width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  seekToque: { height: 32, justifyContent: 'center' },
  seekPonta: { position: 'absolute', top: 9, width: 14, height: 14, marginLeft: -7, borderRadius: 7 },
  seekTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  seekFill: { height: '100%', borderRadius: 3 },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  playBtn: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  repeatOne: { position: 'absolute', top: -4, right: -6, fontSize: 11, fontWeight: '700' },
  aparelho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  volRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  volStep: { flex: 1, height: 5 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8 },
  barArtFallback: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  barPlay: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
