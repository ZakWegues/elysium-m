import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, { Easing, runOnJS, useAnimatedProps, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../theme';
import { Text } from '../ui';
import { reduzirUI } from '../../lib/motion';
import { OURO, meiaElipse } from '../Planeta';

/**
 * A abertura. 26/10: os pontos da esfera vinham de longe e se juntavam. 13/12 (o dono: "ajuste a
 * animação ao entrar no app para combinar" com o planeta): a poeira dourada vem de longe e cai no
 * planeta, que se acende; o anel se DESENHA em volta (as duas metades, a de trás por baixo da
 * esfera); no fim o planeta encolhe e o app aparece por baixo. Teto de 2,5 s como antes. Com
 * "reduzir movimento", só um fade.
 */

const N = 90;
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** De onde vem e para onde vai cada grão (dentro do disco do planeta). Pura. */
function graos(): number[] {
  const g: number[] = [];
  const ouro = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const a = ouro * i * 7.3, dist = 1.6 + ((i * 37) % 13) / 8;
    const ra = Math.sqrt((i + 0.5) / N) * 0.9, aa = ouro * i;
    g.push(Math.cos(a) * dist, Math.sin(a) * dist, Math.cos(aa) * ra, Math.sin(aa) * ra);
  }
  return g;
}

export function Abertura({ pronto, aoSumir }: { pronto: boolean; aoSumir: () => void }) {
  const { palette } = useTheme();
  const { width, height } = useWindowDimensions();
  const S = Math.min(width, height) * 0.56;
  const c = S / 2, rEsfera = S * 0.3, rx = S * 0.46, ry = S * 0.065;
  // Meio perímetro da elipse (Ramanujan), para o traço do anel se desenhar.
  const meioAnel = (Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)))) / 2;
  const g = useMemo(graos, []);
  const juntar = useSharedValue(0);
  const anel = useSharedValue(0);
  const saida = useSharedValue(0);
  const [tetoPassou, setTetoPassou] = useState(false);

  useEffect(() => {
    const rapido = reduzirUI.value;
    juntar.value = withTiming(1, { duration: rapido ? 0 : 900, easing: Easing.out(Easing.cubic) });
    anel.value = withDelay(rapido ? 0 : 650, withTiming(1, { duration: rapido ? 0 : 700, easing: Easing.inOut(Easing.cubic) }));
    const teto = setTimeout(() => setTetoPassou(true), 2500);
    return () => clearTimeout(teto);
  }, [juntar, anel]);

  // Sai quando a conexão está de pé (depois do anel fechar) ou no teto.
  useEffect(() => {
    if (!pronto && !tetoPassou) return;
    const espera = setTimeout(() => {
      saida.value = withTiming(1, { duration: reduzirUI.value ? 160 : 480, easing: Easing.inOut(Easing.cubic) }, (fim) => {
        if (fim) runOnJS(aoSumir)();
      });
    }, pronto ? 900 : 0);
    return () => clearTimeout(espera);
  }, [pronto, tetoPassou, saida, aoSumir]);

  const r1 = (v: number) => { 'worklet'; return Math.round(v * 10) / 10; };
  const poeira = useDerivedValue(() => {
    const k = juntar.value;
    let d = '';
    for (let i = 0; i < N; i++) {
      const x = c + (g[i * 4] + (g[i * 4 + 2] - g[i * 4]) * k) * rEsfera;
      const y = c + (g[i * 4 + 1] + (g[i * 4 + 3] - g[i * 4 + 1]) * k) * rEsfera;
      const rr = r1(1 + (i % 3) * 0.6);
      d += `M${r1(x - rr)} ${r1(y)}a${rr} ${rr} 0 1 0 ${r1(2 * rr)} 0a${rr} ${rr} 0 1 0 ${r1(-2 * rr)} 0`;
    }
    return d;
  });
  const poeiraProps = useAnimatedProps(() => ({ d: poeira.value, opacity: 0.9 * (1 - Math.max(0, juntar.value - 0.7) / 0.3) }));
  const tracoTras = useAnimatedProps(() => ({ strokeDashoffset: meioAnel * (1 - anel.value) }));
  const tracoFrente = useAnimatedProps(() => ({ strokeDashoffset: meioAnel * (1 - anel.value) }));
  const corpo = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, (juntar.value - 0.35) / 0.5)),
    transform: [{ scale: 0.82 + 0.18 * juntar.value }],
  }));
  const camada = useAnimatedStyle(() => ({ opacity: 1 - saida.value }));
  const planeta = useAnimatedStyle(() => ({ transform: [{ scale: 1 - saida.value * 0.45 }, { rotate: `${-6 * (1 - anel.value)}deg` }] }));
  const nome = useAnimatedStyle(() => ({ opacity: anel.value * (1 - saida.value), transform: [{ translateY: (1 - anel.value) * 8 }] }));

  const corAnel = palette.claro ? OURO.anelNoClaro : OURO.anel;
  const traco = Math.max(2, S * 0.018);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.caixa, { backgroundColor: palette.background }, camada]} pointerEvents="none">
      <Animated.View style={[{ width: S, height: S }, planeta]}>
        <Svg width={S} height={S} style={StyleSheet.absoluteFill}>
          <AnimatedPath fill="none" stroke={corAnel} strokeWidth={traco} strokeLinecap="round" d={meiaElipse(c, rx, ry, 18, true)}
            strokeDasharray={`${meioAnel} ${meioAnel}`} animatedProps={tracoTras} />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, corpo]}>
          <Svg width={S} height={S}>
            <Defs>
              <RadialGradient id="aberturaCorpo" cx="38%" cy="32%" r="72%">
                <Stop offset="0" stopColor={OURO.claro} />
                <Stop offset="0.45" stopColor={OURO.meio} />
                <Stop offset="1" stopColor={OURO.fundo} />
              </RadialGradient>
            </Defs>
            <Circle cx={c} cy={c} r={rEsfera} fill="url(#aberturaCorpo)" />
          </Svg>
        </Animated.View>
        <Svg width={S} height={S} style={StyleSheet.absoluteFill}>
          <AnimatedPath fill={OURO.meio} animatedProps={poeiraProps} />
          <AnimatedPath fill="none" stroke={corAnel} strokeWidth={traco} strokeLinecap="round" d={meiaElipse(c, rx, ry, 18, false)}
            strokeDasharray={`${meioAnel} ${meioAnel}`} animatedProps={tracoFrente} />
        </Svg>
      </Animated.View>
      <Animated.View style={nome}>
        <Text variant="label" color={palette.textMuted} style={styles.nome}>ELYSIUM</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  caixa: { alignItems: 'center', justifyContent: 'center', zIndex: 50, gap: 8 },
  nome: { letterSpacing: 6, fontSize: 13 },
});
