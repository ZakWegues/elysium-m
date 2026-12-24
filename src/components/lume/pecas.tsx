import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient as Grad, Path, Stop } from 'react-native-svg';
import { reduzirUI } from '../../lib/motion';
import { peleDoLume, type PeleDoLume } from '../../lib/lumeRegras';
import { useDesign } from '../../lib/designs';
import { useTheme } from '../../theme';

export function usePeleDoLume(): PeleDoLume {
  const { palette } = useTheme();
  return peleDoLume(useDesign('lume'), palette);
}

/** O ícone do Lume: a seta no disco. Trabalhando, uma cauda de cometa dá a volta nele. */
export function Selo({ tamanho, pele, ativo = false }: { tamanho: number; pele: PeleDoLume; ativo?: boolean }) {
  const giro = useSharedValue(0), disco = `disco${pele.selo[0].slice(1)}`;
  useEffect(() => {
    if (ativo && !reduzirUI.value) giro.value = withRepeat(withTiming(360, { duration: 1500, easing: Easing.linear }), -1);
    else { cancelAnimation(giro); giro.value = 0; }
  }, [ativo, giro]);
  const cauda = useAnimatedStyle(() => ({ transform: [{ rotate: `${giro.value}deg` }] }));
  return (
    <View style={{ width: tamanho, height: tamanho }}>
      <Svg width={tamanho} height={tamanho} viewBox="0 0 48 48">
        <Defs><Grad id={disco} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={pele.selo[0]} /><Stop offset="1" stopColor={pele.selo[1]} /></Grad></Defs>
        <Circle cx={24} cy={24} r={21} fill={`url(#${disco})`} stroke={pele.borda} strokeWidth={1.2} />
        {pele.estrelas ? <><Circle cx={35} cy={14} r={1.5} fill="#fff" opacity={0.9} /><Circle cx={12} cy={33} r={1.1} fill="#fff" opacity={0.7} /></> : null}
        <Path d="M4 3l16 7-7 2.5L10 20z" transform="translate(11.4 12) scale(1.08)" fill={pele.seta} stroke={pele.seta} strokeWidth={1.6} strokeLinejoin="round" />
      </Svg>
      {ativo ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, cauda]}>
          <Svg width={tamanho} height={tamanho} viewBox="0 0 48 48">
            <Path d="M24 1.8A22.2 22.2 0 0 1 46.2 24" stroke={pele.destaque} strokeWidth={3} strokeLinecap="round" fill="none" />
            <Path d="M4.8 12.9A22.2 22.2 0 0 1 24 1.8" stroke={pele.destaque} strokeWidth={1.6} strokeLinecap="round" fill="none" opacity={0.4} />
            <Circle cx={46.2} cy={24} r={2.6} fill={pele.destaque} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

const ESTRELAS = [[3, 8, 2], [62, 7, 2.6], [97, 47, 1.8], [2, 58, 1.6], [96, 93, 2], [44, 94, 1.6]] as const;
/** O fundo: o céu do design, com poucas estrelas grandes nas beiradas, longe do texto. */
export function Ceu({ pele, style }: { pele: PeleDoLume; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <LinearGradient colors={pele.ceu} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      {pele.estrelas ? ESTRELAS.map(([x, y, r]) => (
        <View key={`${x}-${y}`} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: pele.estrelas, opacity: 0.55 }} />
      )) : null}
    </View>
  );
}
