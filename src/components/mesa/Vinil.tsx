import { useEffect } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Animated, { useAnimatedStyle, useFrameCallback, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { reduzirUI } from '../../lib/motion';

/**
 * 23/12 — o disco do Modo Mesa: a capa no selo, os sulcos em volta e a agulha. Gira tocando; ao
 * pausar, perde velocidade como um toca-discos e a agulha levanta. O brilho é da luz da sala: fica
 * parado enquanto o disco passa por baixo.
 */
export function Vinil({ lado, capa, acento, escuro, tocando }: { lado: number; capa: ImageSourcePropType | null; acento: string; escuro: string; tocando: boolean }) {
  const ang = useSharedValue(0), vel = useSharedValue(0), alvo = useSharedValue(0), agulha = useSharedValue(tocando ? 1 : 0);
  const quadro = useFrameCallback((f) => {
    const dt = Math.min(0.05, (f.timeSincePreviousFrame ?? 16) / 1000);
    vel.value += (alvo.value - vel.value) * Math.min(1, dt * 2.6);
    if (!reduzirUI.value) ang.value = (ang.value + vel.value * 42 * dt) % 360;
  }, false);
  useEffect(() => {
    alvo.value = tocando ? 1 : 0;
    agulha.value = withTiming(tocando ? 1 : 0, { duration: 420 });
    if (tocando) { quadro.setActive(true); return; }
    // Parou: dá tempo de o disco perder velocidade e desliga o relógio.
    const t = setTimeout(() => quadro.setActive(false), 2200);
    return () => clearTimeout(t);
  }, [tocando]); // eslint-disable-line react-hooks/exhaustive-deps
  const gira = useAnimatedStyle(() => ({ transform: [{ rotate: `${ang.value}deg` }] }));
  const braco = useAnimatedStyle(() => ({ transform: [{ rotate: `${-24 + 24 * agulha.value}deg` }] }));
  const selo = lado * 0.58, a = lado * 0.5;
  return (
    <View style={{ width: lado, height: lado }} pointerEvents="none">
      <View style={[styles.sombra, { borderRadius: lado / 2 }]} />
      <Animated.View style={[StyleSheet.absoluteFill, gira]}>
        <Svg width={lado} height={lado} viewBox="0 0 200 200">
          <Defs>
            <RadialGradient id="viA" cx="0.5" cy="0.5" r="0.5"><Stop offset="0.55" stopColor="#2A2730" /><Stop offset="0.93" stopColor="#141218" /><Stop offset="1" stopColor="#3A3642" /></RadialGradient>
            <LinearGradient id="viB" x1="0" y1="0" x2="0.7" y2="1"><Stop offset="0" stopColor={acento} /><Stop offset="1" stopColor={escuro} /></LinearGradient>
          </Defs>
          <Circle cx={100} cy={100} r={99} fill="url(#viA)" />
          {[93, 87, 81, 75, 69, 63].map((r) => <Circle key={r} cx={100} cy={100} r={r} fill="none" stroke="#fff" strokeOpacity={r % 2 ? 0.07 : 0.12} strokeWidth={1} />)}
          <Circle cx={100} cy={100} r={59} fill="url(#viB)" />
          {!capa && <><Circle cx={100} cy={100} r={40} fill="none" stroke="#fff" strokeOpacity={0.4} strokeWidth={3} strokeDasharray="42 21" /><Circle cx={100} cy={64} r={7} fill="#fff" fillOpacity={0.85} /></>}
        </Svg>
        {capa && <Image source={capa} style={{ position: 'absolute', left: (lado - selo) / 2, top: (lado - selo) / 2, width: selo, height: selo, borderRadius: selo / 2 }} resizeMode="cover" fadeDuration={200} />}
      </Animated.View>
      <Svg width={lado} height={lado} viewBox="0 0 200 200" style={StyleSheet.absoluteFill}>
        <Path d="M100 100L150 15A99 99 0 0 1 189 56zM100 100L50 185A99 99 0 0 1 11 144z" fill="#fff" opacity={0.1} />
        <Circle cx={100} cy={100} r={9} fill="#0d0c11" /><Circle cx={98} cy={98} r={3.500} fill="#fff" opacity={0.5} />
      </Svg>
      {/* A agulha: gira em volta do pino, no canto de cima. */}
      <Animated.View style={[{ position: 'absolute', right: -lado * 0.05, top: -lado * 0.03, width: a, height: a, transformOrigin: ['82%', '18%', 0] }, braco]}>
        <Svg width={a} height={a} viewBox="0 0 100 100">
          <Defs><LinearGradient id="viC" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFFFFF" /><Stop offset="1" stopColor="#9AA3B8" /></LinearGradient></Defs>
          <Path d="M82 22L74 60L44 84" fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" transform="translate(2 3)" />
          <Path d="M82 18L74 58L44 82" fill="none" stroke="url(#viC)" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          <Rect x={31} y={76} width={19} height={12} rx={4} fill="#2B2833" stroke="#C9CFDD" strokeWidth={1.500} transform="rotate(-39 44 82)" />
          <Circle cx={82} cy={18} r={13} fill="url(#viC)" /><Circle cx={82} cy={18} r={6} fill="#4A4654" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  sombra: { position: 'absolute', left: 0, right: 0, top: 6, bottom: -6, backgroundColor: 'rgba(0,0,0,0.28)' },
});
