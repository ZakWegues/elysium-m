import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useDesign } from '../../lib/designs';
import type { Parte } from '../../lib/partesDoCorpo';
import { useTheme } from '../../theme';
import { Text } from '../ui';

/** 22/12 — as peças dos cards da Início: a superfície, a linha que mede e o corpo solto. */

type Tres = readonly [string, string, string];
/** 24/12 — a pele: Colorido é cor cheia com letra branca; Básico é a superfície do tema, com o destaque só no botão. */
export interface Pele { basico: boolean; forte: string; fraco: string; trilho: string; meio: string; fio: string; cores: (c: Tres) => Tres; luz: (l: string) => string; sobreLuz: string }
export function usePele(): Pele {
  const { palette: p } = useTheme();
  if (useDesign('inicio') === 'colorido') return { basico: false, forte: '#FFFFFF', fraco: '#FFFFFFD6', trilho: '#FFFFFF38', meio: '#FFFFFF8C', fio: '#FFFFFF24', cores: (c) => c, luz: (l) => l, sobreLuz: '#16181D' };
  return { basico: true, forte: p.text, fraco: p.textMuted, trilho: `${p.text}26`, meio: `${p.text}66`, fio: p.glassBorder, cores: () => [p.surface, p.surface, p.surface], luz: () => p.primary, sobreLuz: p.onPrimary };
}

const CORPO: Record<Parte, ImageSourcePropType> = {
  peito: require('../../../assets/corpo/solto/peito.webp'),
  costas: require('../../../assets/corpo/solto/costas.webp'),
  trapezio: require('../../../assets/corpo/solto/trapezio.webp'),
  ombros: require('../../../assets/corpo/solto/ombros.webp'),
  biceps: require('../../../assets/corpo/solto/biceps.webp'),
  triceps: require('../../../assets/corpo/solto/triceps.webp'),
  abdomen: require('../../../assets/corpo/solto/abdomen.webp'),
  gluteos: require('../../../assets/corpo/solto/gluteos.webp'),
  quadriceps: require('../../../assets/corpo/solto/quadriceps.webp'),
  posteriores: require('../../../assets/corpo/solto/posteriores.webp'),
  adutores: require('../../../assets/corpo/solto/adutores.webp'),
  panturrilhas: require('../../../assets/corpo/solto/panturrilhas.webp'),
  cardio: require('../../../assets/corpo/solto/cardio.webp'),
};

/** O corpo já vem no verde do card e some nas bordas: não tem moldura nem quadrado. */
export function CorpoSolto({ parte, lado, style }: { parte: Parte; lado: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: lado, height: lado }, style]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Image source={CORPO[parte]} style={{ width: lado, height: lado }} resizeMode="cover" fadeDuration={0} />
    </View>
  );
}

/** A borda do card. Com `medida` (0 a 1) ela anda e mostra quanto; sem, é só um fio claro. */
export function LinhaQueMede({ medida, cor, raio }: { medida?: number; cor: string; raio: number }) {
  const { fio } = usePele();
  const [t, setT] = useState({ w: 0, h: 0 });
  const w = t.w - 3, h = t.h - 3, r = raio - 1.5;
  const volta = 2 * (w + h) - (8 - 2 * Math.PI) * r;
  const foi = medida === undefined ? 0 : Math.min(1, Math.max(0, medida)) * volta;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setT((a) => (Math.abs(a.w - width) < 1 && Math.abs(a.h - height) < 1 ? a : { w: width, h: height })); }}>
      {t.w > 0 && (
        <Svg width={t.w} height={t.h}>
          <Rect x={1.5} y={1.5} width={w} height={h} rx={r} fill="none" stroke={fio} strokeWidth={1} />
          {foi > 1 && <Rect x={1.5} y={1.5} width={w} height={h} rx={r} fill="none" stroke={cor} strokeWidth={3} strokeLinecap="round" strokeDasharray={[foi, volta]} />}
        </Svg>
      )}
    </View>
  );
}

/** Um card até a borda: cor cheia no Colorido, superfície do tema no Básico. */
export function Colorido({ cores, luz, medida, onPress, rotulo, fundo, children, style }: {
  cores: readonly [string, string, string]; luz: string; medida?: number; onPress?: () => void; rotulo?: string; fundo?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const pele = usePele();
  const corpo = (
    <View style={[styles.cartao, style]}>
      <LinearGradient colors={pele.cores(cores)} locations={[0, 0.55, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.75, y: 1 }} style={StyleSheet.absoluteFill} />
      {fundo}
      {children}
      <LinhaQueMede medida={medida} cor={pele.luz(luz)} raio={RAIO} />
    </View>
  );
  if (!onPress) return corpo;
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo} style={({ pressed }) => ({ flex: 1, transform: [{ scale: pressed ? 0.98 : 1 }], opacity: pressed ? 0.94 : 1 })}>{corpo}</Pressable>;
}

export function Titulo({ texto, direita, cor, corDireita }: { texto: string; direita?: string; cor?: string; corDireita?: string }) {
  return (
    <View style={styles.titulo}>
      <Text variant="label" color={cor} style={{ flex: 1 }}>{texto}</Text>
      {direita ? <Text variant="caption" color={corDireita ?? cor} numberOfLines={1} style={{ flexShrink: 1 }}>{direita}</Text> : null}
    </View>
  );
}

export const RAIO = 24;
const styles = StyleSheet.create({
  cartao: { flexGrow: 1, borderRadius: RAIO, padding: 15, gap: 10, overflow: 'hidden', backgroundColor: '#16181D' },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
