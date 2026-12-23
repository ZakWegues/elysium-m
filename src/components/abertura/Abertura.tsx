import { useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { reduzirUI } from '../../lib/motion';
import { alvoDaBolota } from '../../lib/bolotaDoApp';
import { useAjusteDaBolota } from '../../lib/bolotaAjuste';
import { Planeta } from '../Planeta';

/**
 * A abertura. 23/12: a tela do Android já mostra o planeta do ícone, e a de antes apagava ele para
 * montar outro com poeira. Agora é um planeta só: começa no lugar, no tamanho e no fundo da tela do
 * Android (200 dp, #0a0c14), acorda (o anel dá uma volta e um risco de luz atravessa o corpo) e voa
 * em arco até a bolota, enquanto o céu se abre para a Início. 1,2 s, sem esperar a conexão: a Início
 * já tem o que mostrar. Sem bolota na tela, ele mergulha para dentro. "Reduzir movimento": só um fade.
 */
/** O `splash-icon.png` tem 200 dp e desenha 200 unidades; o quadro do Planeta tem 184 delas. */
export const TAM_ABERTURA = 184;
const FUNDO = '#0a0c14';
const ACORDA = 640, VOA = 560;

const ESTRELAS = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 75.49 + 7) % 100, y: (i * 56.98 + 11) % 100, t: 1.5 + (i % 3) * 0.8, o: 0.25 + ((i * 7) % 5) * 0.13,
}));

export function Abertura({ comBolota, aoSumir }: { comBolota: boolean; aoSumir: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const ajuste = useAjusteDaBolota();
  const alvo = comBolota ? alvoDaBolota(ajuste, W, H, insets.top) : null;
  const ax = useSharedValue(0), ay = useSharedValue(0), ae = useSharedValue(2.4), some = useSharedValue(1);
  useEffect(() => {
    ax.value = alvo ? alvo.x - W / 2 : 0;
    ay.value = alvo ? alvo.y - H / 2 : 0;
    ae.value = alvo ? alvo.tam / TAM_ABERTURA : 2.4;
    some.value = alvo ? 0 : 1;
  }, [alvo?.x, alvo?.y, alvo?.tam, W, H]); // eslint-disable-line react-hooks/exhaustive-deps

  const acorda = useSharedValue(0);
  const volta = useSharedValue(0);
  const brilho = useSharedValue(0);
  const voo = useSharedValue(0);
  useEffect(() => {
    if (reduzirUI.value) {
      voo.value = withDelay(200, withTiming(1, { duration: 180 }, (fim) => { if (fim) runOnJS(aoSumir)(); }));
      return;
    }
    acorda.value = withDelay(80, withTiming(1, { duration: ACORDA, easing: Easing.linear }));
    volta.value = withDelay(80, withTiming(360, { duration: ACORDA + 260, easing: Easing.bezier(0.5, 0, 0.15, 1) }));
    brilho.value = withDelay(180, withTiming(1, { duration: ACORDA, easing: Easing.inOut(Easing.quad) }));
    voo.value = withDelay(ACORDA, withTiming(1, { duration: VOA, easing: Easing.linear }, (fim) => { if (fim) runOnJS(aoSumir)(); }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ceu = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, voo.value * 1.25) }));
  const estrelas = useAnimatedStyle(() => ({ opacity: Math.min(1, acorda.value * 2.5), transform: [{ scale: 1 + 0.05 * acorda.value + 0.5 * voo.value * voo.value }] }));
  // Em arco: para os lados sai devagar, para baixo cai logo. Encolhe junto e assenta no tamanho da bolota.
  const planeta = useAnimatedStyle(() => {
    if (reduzirUI.value) return { opacity: 1 - voo.value, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    const k = voo.value;
    const vx = k * k * (3 - 2 * k), vy = 1 - (1 - k) * (1 - k) * (1 - k);
    const pulo = Math.sin(Math.min(1, acorda.value * 1.15) * Math.PI) * 0.09;
    return {
      opacity: some.value ? 1 - Math.min(1, k * 1.6) : 1,
      transform: [{ translateX: ax.value * vx }, { translateY: ay.value * vy }, { scale: (1 + pulo) * (1 + (ae.value - 1) * (some.value ? k * k : vy)) }],
    };
  });
  const pontos = useMemo(() => ESTRELAS.map((e, i) => (
    <View key={i} style={{ position: 'absolute', left: `${e.x}%`, top: `${e.y}%`, width: e.t, height: e.t, borderRadius: e.t, backgroundColor: '#fff', opacity: e.o }} />
  )), []);

  return (
    <View style={[StyleSheet.absoluteFill, styles.caixa]} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: FUNDO }, ceu]}>
        <Animated.View style={[StyleSheet.absoluteFill, estrelas]}>{pontos}</Animated.View>
      </Animated.View>
      <Animated.View style={planeta}>
        <Planeta tamanho={TAM_ABERTURA} volta={volta} brilho={brilho} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  caixa: { alignItems: 'center', justifyContent: 'center', zIndex: 50 },
});
