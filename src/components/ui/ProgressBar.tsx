import { View } from 'react-native';
import { corDaArea, useTheme, type Area } from '../../theme';

/** 20/12 (sistema de design) — progresso de 0 a 1, na cor da área (ou dourado). */
export function ProgressBar({ valor, area, altura = 6, rotulo }: { valor: number; area?: Area; altura?: number; rotulo?: string }) {
  const { palette } = useTheme();
  const cor = area ? corDaArea(area, palette).cor : palette.primary;
  const p = Math.max(0, Math.min(1, Number.isFinite(valor) ? valor : 0));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={rotulo} accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}
      style={{ height: altura, borderRadius: altura / 2, backgroundColor: palette.selecao, overflow: 'hidden' }}>
      <View style={{ width: `${p * 100}%`, height: '100%', borderRadius: altura / 2, backgroundColor: cor }} />
    </View>
  );
}
