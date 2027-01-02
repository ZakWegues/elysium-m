import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';
import { luminancia } from '../../widgets/icones';
import { useAVista } from '../AbaViva';
import { useOcioso } from '../../lib/ritmo';

/**
 * 09/12 — o gradiente vivo (o dono: "um gradiente indo e voltando, como na Hyper Island, na música
 * e no clima — mais presença, mas maduro").
 *
 * Três camadas: o fundo em diagonal com os tons fundos, duas faixas de brilho largas (220% da
 * largura) que vão e voltam em sentidos opostos devagar (~10 s), e uma sombra embaixo que dá
 * profundidade e segura o texto. Só transform e opacidade, na thread de UI — nada de shader nem
 * blur. Para fora da tela, com "reduzir movimento" com a economia de bateria e depois de 20 s sem toque, ele para.
 */
export function GradienteVivo({ fundo, brilho, style, children, duracaoMs = 10_000, forca = 1, ativo = true }: {
  fundo: readonly [string, string, string, string];
  brilho: readonly [string, string];
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  duracaoMs?: number;
  /** 0–1: quanto o brilho aparece (o clima usa menos que a música). */
  forca?: number;
  /** false para o vai-e-volta (o clima para depois de 20 s sem toque). */
  ativo?: boolean;
}) {
  const aVista = useAVista();
  const ocioso = useOcioso();
  const reduzir = useReducedMotion();
  const fase = useSharedValue(0);
  const [largura, setLargura] = useState(0);
  const anda = ativo && aVista && !ocioso && !reduzir;

  useEffect(() => {
    if (!anda) { cancelAnimation(fase); return; }
    fase.value = withRepeat(withTiming(1, { duration: duracaoMs, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(fase);
  }, [anda, duracaoMs, fase]);

  const faixaA = useAnimatedStyle(() => ({ transform: [{ translateX: -largura * 1.2 * fase.value }] }));
  const faixaB = useAnimatedStyle(() => ({
    transform: [{ translateX: -largura * 1.2 * (1 - fase.value) }],
    opacity: 0.55 + 0.45 * fase.value,
  }));

  // Em fundo claro a letra é escura: a sombra embaixo só acinzentaria o cartão.
  const claro = luminancia(fundo[0]) > 0.42;
  const a = (hex: string, alfa: number) => `${hex}${Math.round(Math.max(0, Math.min(1, alfa * forca)) * 255).toString(16).padStart(2, '0')}`;

  return (
    <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={[styles.raiz, style]}>
      <LinearGradient colors={[fundo[0], fundo[1], fundo[3]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Animated.View pointerEvents="none" style={[styles.faixa, faixaA]}>
        <LinearGradient
          colors={['transparent', a(brilho[0], 0.42), 'transparent', a(fundo[2], 0.7), 'transparent']}
          start={{ x: 0, y: 0.15 }} end={{ x: 1, y: 0.85 }} style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.faixa, faixaB]}>
        <LinearGradient
          colors={['transparent', a(fundo[2], 0.55), 'transparent', a(brilho[1], 0.32), 'transparent']}
          start={{ x: 0, y: 0.9 }} end={{ x: 1, y: 0.1 }} style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', claro ? 'rgba(0,0,0,0.03)' : 'rgba(0,0,0,0.3)']} start={{ x: 0.5, y: 0.35 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { overflow: 'hidden' },
  faixa: { position: 'absolute', top: '-25%', bottom: '-25%', left: 0, width: '220%' },
});
