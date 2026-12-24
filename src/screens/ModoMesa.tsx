import { avisar } from '../lib/aviso';
import { erroDe } from '../lib/textos';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, FadeIn, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useRef } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Brightness from 'expo-brightness';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Feather from '@expo/vector-icons/Feather';
import { comAlfa, useTheme } from '../theme';
import { Text } from '../components/ui';
import { useDesign } from '../lib/designs';
import { haptica } from '../lib/haptica';
import { errMessage } from '../lib/errors';
import { AuthError } from '../lib/http';
import { avisarTokenRecusado } from '../lib/erroRpc';
import type { Pairing } from '../lib/pairing';
import { IP_DA_PONTE } from '../lib/ponte';
import { layoutDaMesa, teclaQueCabe, useDescanso, useMesaAoVivo, type MidiaMesa } from '../lib/mesa';
import { barrasDoSistema, useBateria, type Bateria } from '../lib/mesaNativo';
import { CartaoDaMusica, useCorDaMusica } from '../components/mesa/CartaoDaMusica';
import { FaixaDoAndamento, useFocoETimer } from '../components/mesa/Andamento';
import { Descanso, useClimaDaMesa, useHora } from '../components/mesa/Descanso';
import { GradeAtalhos } from '../components/mesa/GradeAtalhos';
import { Bancada, PorNoPc, type AbaBancada } from '../components/mesa/Bancada';

export type Origem = { x: number; y: number; w: number; h: number };
const DESCANSO_MS = 20_000;
const CHAVE_KEEP_AWAKE = 'modo-mesa';

/**
 * Modo Mesa (25/11): o celular apoiado ao lado do PC vira a central de controle. Abre crescendo a
 * partir do botão embaixo do preview; em pé ou deitado, o layout acompanha e tudo cabe na tela, sem
 * rolar (25/11 noite: sem as barras do Android, só a seta e a pílula no alto). A tela fica acesa e,
 * 20 s sem toque, escurece para o relógio e a música (um toque volta).
 */
export function ModoMesa({ pairing, visivel, origem, aoFechar }: { pairing: Pairing; visivel: boolean; origem: Origem | null; aoFechar: () => void }) {
  const [montado, setMontado] = useState(visivel);
  useEffect(() => { if (visivel) setMontado(true); }, [visivel]);
  if (!montado) return null;
  return <Conteudo pairing={pairing} visivel={visivel} origem={origem} aoFechar={aoFechar} aoSumir={() => setMontado(false)} />;
}

function Conteudo({ pairing, visivel, origem, aoFechar, aoSumir }: { pairing: Pairing; visivel: boolean; origem: Origem | null; aoFechar: () => void; aoSumir: () => void }) {
  const { palette, tokens } = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { deitado } = layoutDaMesa(W, H);
  const [naFrente, setNaFrente] = useState(AppState.currentState === 'active');
  useEffect(() => { const s = AppState.addEventListener('change', (a) => setNaFrente(a === 'active')); return () => s.remove(); }, []);
  const vivo = useMesaAoVivo(pairing, visivel && naFrente);
  const { descansando, tocou } = useDescanso(DESCANSO_MS, visivel && naFrente);
  const [aba, setAba] = useState<AbaBancada>('atalhos');
  const [pedirNovo, setPedirNovo] = useState(0);
  const bateria = useBateria(visivel && naFrente);
  const midia = vivo.estado?.midia ?? null;
  const { acento, viva } = useCorDaMusica(midia);
  const pc = useFocoETimer(pairing, visivel && naFrente);
  const clima = useClimaDaMesa(pairing, visivel && naFrente);

  const aoErro = useCallback((e: unknown) => {
    if (e instanceof AuthError) { avisarTokenRecusado(); return; }
    void haptica.erro();
    avisar(erroDe('mudar o Modo Mesa', errMessage(e)));
  }, []);

  // Entrar: libera o giro e segura a tela acesa. Sair: tudo de volta como estava.
  useEffect(() => {
    if (!visivel) return;
    ScreenOrientation.unlockAsync().catch(() => {});
    activateKeepAwakeAsync(CHAVE_KEEP_AWAKE).catch(() => {});
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      deactivateKeepAwake(CHAVE_KEEP_AWAKE).catch(() => {});
      Brightness.restoreSystemBrightnessAsync().catch(() => {});
      barrasDoSistema(true);
    };
  }, [visivel]);

  // As barras do Android somem no modo; girar ou voltar ao app pode trazê-las: some de novo.
  useEffect(() => { if (visivel && naFrente) barrasDoSistema(false); }, [visivel, naFrente, deitado]);

  // Descansando: o brilho cai (só nesta janela); acordou, volta ao do sistema.
  useEffect(() => {
    if (!visivel) return;
    if (descansando) Brightness.setBrightnessAsync(0.06).catch(() => {});
    else Brightness.restoreSystemBrightnessAsync().catch(() => {});
  }, [descansando, visivel]);

  // Abre crescendo a partir do botão; fecha voltando para ele (deitado: só encolhe e some).
  // 26/11: tombar o celular gira o conteúdo de leve para o lugar novo (mola macia), com um tique.
  const giro = useSharedValue(1);
  const deitadoAntes = useRef(deitado);
  useEffect(() => {
    if (deitadoAntes.current === deitado) return;
    deitadoAntes.current = deitado;
    giro.value = 0;
    giro.value = withSpring(1, { damping: 18, stiffness: 170 });
    void haptica.leve();
  }, [deitado]); // eslint-disable-line react-hooks/exhaustive-deps
  const sentido = deitado ? -1 : 1;
  const girando = useAnimatedStyle(() => ({
    flex: 1,
    opacity: 0.25 + 0.75 * Math.min(1, giro.value),
    transform: [{ rotate: `${(1 - giro.value) * 8 * sentido}deg` }, { scale: 0.94 + 0.06 * giro.value }],
  }));
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(visivel ? 1 : 0, { duration: visivel ? 320 : 220, easing: Easing.bezier(0.22, 1, 0.36, 1) }, (fim) => { if (fim && !visivel) runOnJS(aoSumir)(); });
  }, [visivel]); // eslint-disable-line react-hooks/exhaustive-deps
  const o = origem && !deitado ? origem : { x: W * 0.1, y: H * 0.3, w: W * 0.8, h: H * 0.4 };
  const entrada = useAnimatedStyle(() => {
    const q = p.value;
    return {
      opacity: Math.min(1, q * 2.5),
      borderRadius: 18 * (1 - q),
      transform: [
        { translateX: (o.x + o.w / 2 - W / 2) * (1 - q) },
        { translateY: (o.y + o.h / 2 - H / 2) * (1 - q) },
        { scaleX: o.w / W + (1 - o.w / W) * q },
        { scaleY: o.h / H + (1 - o.h / H) * q },
      ],
    };
  });

  const ondeEsta = pairing.activeIp === IP_DA_PONTE ? 'fora de casa' : /^100\./.test(pairing.activeIp) ? 'pelo túnel' : 'em casa';
  const cpu = Number(vivo.telemetria?.cpu_pct);
  const ram = Number(vivo.telemetria?.ram_pct);
  // Sem as barras do Android, só a câmera (recorte) ainda pede margem.
  const pad = { paddingTop: Math.max(insets.top, 10), paddingBottom: Math.max(insets.bottom, 10), paddingLeft: insets.left + 14, paddingRight: insets.right + 14 };
  const gap = 10;
  // Em pé, o painel tem a altura da página de 4 × 4 (abas 36 + espaço + teclas); o player fica com o resto.
  const painelEmPe = 36 + gap + teclaQueCabe(W - pad.paddingLeft - pad.paddingRight, 0, 8).alto * 4 + 8 * 3;

  const fechar = (
    <Pressable onPress={() => { void haptica.leve(); aoFechar(); }} accessibilityRole="button" accessibilityLabel="Fechar o Modo Mesa" hitSlop={10}
      style={[styles.fechar, { backgroundColor: comAlfa(palette.text, 0.08), borderColor: comAlfa(palette.text, 0.10) }]}>
      <Feather name="chevron-down" size={22} color={palette.text} />
    </Pressable>
  );
  const pilula = <Pilula conectado={vivo.status === 'open'} ondeEsta={ondeEsta} cpu={cpu} ram={ram} bateria={bateria} />;
  const blocoMusica = <CartaoDaMusica pairing={pairing} estado={vivo.estado} parado={descansando} aoErro={aoErro} style={{ flex: 1 }} />;
  const faixa = <FaixaDoAndamento pc={pc} ligado={visivel && naFrente} baixa={deitado} />;
  const painel = (
    <Bancada pairing={pairing} aba={aba} setAba={setAba} aoErro={aoErro} estreito={deitado} direita={deitado ? pilula : undefined}
      aoNovoAtalho={() => setPedirNovo((n) => n + 1)}
      atalhos={<GradeAtalhos pairing={pairing} som={vivo.estado?.som ?? null} midia={midia} pc={pc} aoUsar={pc.reler} pedirNovo={pedirNovo} aoErro={aoErro} aoAbrirJanelas={() => setAba('janelas')} />} />
  );

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={aoFechar} supportedOrientations={['portrait', 'landscape']}
      onShow={() => barrasDoSistema(false)}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: palette.background }, entrada]}
          onTouchStart={tocou}>
          <Fundo midia={midia} acento={acento} fundo={palette.background} />
          <Animated.View style={girando}>
          {deitado ? (
            <View style={[styles.deitado, pad, { gap: 14 }]}>
              <View style={{ flex: 1, gap }}>
                <View style={styles.linhaTopo}>
                  {fechar}
                  <View style={{ flex: 1 }}><PorNoPc pairing={pairing} aoErro={aoErro} /></View>
                </View>
                {faixa}
                {blocoMusica}
              </View>
              <View style={{ flex: 1.15 }}>{painel}</View>
            </View>
          ) : (
            <View style={[{ flex: 1, gap }, pad]}>
              <View style={styles.linhaTopo}>
                {fechar}
                <View style={{ flex: 1 }} />
                {pilula}
              </View>
              {faixa}
              {blocoMusica}
              <PorNoPc pairing={pairing} aoErro={aoErro} />
              <View style={{ height: painelEmPe }}>{painel}</View>
            </View>
          )}
          </Animated.View>

          {descansando ? <Descanso midia={midia} acento={viva.brilho[0]} deitado={deitado} aoAcordar={tocou} bateria={bateria} conectado={vivo.status === 'open'} clima={clima} pc={pc} /> : null}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** A capa desfocada atrás de tudo, escurecida; sem capa, um brilho da cor do tema. */
function Fundo({ midia, acento, fundo }: { midia: MidiaMesa | null; acento: string; fundo: string }) {
  const basico = useDesign('mesa') === 'basico';
  const capa = midia?.capa ? `data:image/jpeg;base64,${midia.capa}` : midia?.capaUrl || '';
  if (basico) return null;   // 24/12: no Básico, o fundo liso do tema
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {capa ? (
        <Animated.Image key={capa.slice(-40)} entering={FadeIn.duration(600)} source={{ uri: capa }} blurRadius={40} resizeMode="cover"
          style={[StyleSheet.absoluteFill, { opacity: 0.55, transform: [{ scale: 1.3 }] }]} />
      ) : null}
      <LinearGradient colors={[`${acento}33`, `${fundo}cc`, fundo]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** A pílula do canto: PC (CPU, RAM), a hora e a bateria do celular. O ponto diz se o PC responde. */
/** Tocar na pílula alterna para o modo enxuto (só hora e bateria); vale até fechar o app. */
let pilulaEnxuta = false;
function Pilula({ conectado, ondeEsta, cpu, ram, bateria }: { conectado: boolean; ondeEsta: string; cpu: number; ram: number; bateria: Bateria | null }) {
  const [enxuta, setEnxuta] = useState(pilulaEnxuta);
  const { palette, tokens } = useTheme();
  const agora = useHora();
  const hora = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
  const corDe = (v: number) => (v >= 90 ? palette.error : v >= 70 ? palette.accent : palette.text);
  const fraca = !!bateria && !bateria.carregando && bateria.nivel < 20;
  const corBateria = bateria?.carregando ? palette.success : fraca ? palette.error : palette.text;
  const sep = <View style={[styles.sep, { backgroundColor: comAlfa(palette.text, 0.14) }]} />;
  const rotulo = [
    conectado ? `PC ligado, ${ondeEsta}` : 'Conectando ao PC',
    Number.isFinite(cpu) ? `CPU ${Math.round(cpu)} por cento` : '',
    Number.isFinite(ram) ? `RAM ${Math.round(ram)} por cento` : '',
    hora,
    bateria ? `bateria ${bateria.nivel} por cento${bateria.carregando ? ', carregando' : ''}` : '',
  ].filter(Boolean).join(', ');
  return (
    <Pressable accessible accessibilityLabel={rotulo} accessibilityHint="Toque para mostrar menos ou mais" accessibilityRole="button"
      onPress={() => { void haptica.tique(); pilulaEnxuta = !enxuta; setEnxuta(!enxuta); }}
      style={[styles.pilula, { borderRadius: tokens.radii.full, backgroundColor: comAlfa(palette.text, 0.07), borderColor: comAlfa(palette.text, 0.10) }]}>
      <View style={[styles.ponto, { backgroundColor: conectado ? palette.success : palette.textMuted }]} />
      {!enxuta && Number.isFinite(cpu) ? <Medida rotulo="CPU" valor={`${Math.round(cpu)}%`} cor={corDe(cpu)} /> : null}
      {!enxuta && Number.isFinite(ram) ? <Medida rotulo="RAM" valor={`${Math.round(ram)}%`} cor={corDe(ram)} /> : null}
      {!enxuta ? sep : null}
      <Text variant="label" style={styles.numero}>{hora}</Text>
      {bateria ? (
        <>
          {sep}
          <View style={styles.bateria}>
            <Feather name={bateria.carregando ? 'battery-charging' : 'battery'} size={15} color={corBateria} />
            <Text variant="caption" color={corBateria} style={styles.numero}>{bateria.nivel}%</Text>
          </View>
        </>
      ) : null}
    </Pressable>
  );
}

function Medida({ rotulo, valor, cor }: { rotulo: string; valor: string; cor: string }) {
  const { palette } = useTheme();
  return (
    <View style={styles.medida}>
      <Text variant="caption" color={palette.textMuted} style={styles.mini}>{rotulo}</Text>
      <Text variant="caption" color={cor} style={styles.numero}>{valor}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  linhaTopo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fechar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  pilula: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 40, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth },
  sep: { width: StyleSheet.hairlineWidth, height: 18 },
  bateria: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ponto: { width: 7, height: 7, borderRadius: 4 },
  medida: { alignItems: 'center' },
  mini: { fontSize: 11, lineHeight: 13 },
  numero: { fontVariant: ['tabular-nums'] },
  deitado: { flex: 1, flexDirection: 'row' },
});
