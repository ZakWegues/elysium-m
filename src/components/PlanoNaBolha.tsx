import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import type { PlanoDaBolha } from '../lib/planoDaBolha';
import { irPara } from '../lib/irPara';
import { haptica } from '../lib/haptica';
import { useTheme } from '../theme';
import { Text } from './ui';
import { Desenho } from './Desenho';

/**
 * 15/12: o cartão do plano embaixo da resposta ("Xbox e Compras · Baixar 3 · Comprar 2 · Fazer 1 ·
 * R$ 149") com "Abrir", que leva direto ao plano na aba Hoje.
 */
export default function PlanoNaBolha({ plano }: { plano: PlanoDaBolha }) {
  const { palette, tokens } = useTheme();
  const linha = plano.secoes.length
    ? plano.secoes.map((s) => `${s.nome} ${s.n}`).join(' · ')
    : `${plano.feitos} de ${plano.total}`;
  return (
    <Animated.View entering={FadeIn.duration(200)}>
      <Pressable onPress={() => { void haptica.leve(); irPara(`plano/${plano.id}`); }} accessibilityRole="button" accessibilityLabel={`Abrir o plano ${plano.titulo}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.lg }}>
        <Desenho emoji={plano.emoji} lado={36} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="label" numberOfLines={1}>{plano.titulo}</Text>
          <Text variant="caption" color={palette.textMuted} numberOfLines={1}>{linha}</Text>
          {plano.linhaDoTotal ? <Text variant="caption" color={palette.primary} numberOfLines={1}>{plano.linhaDoTotal}</Text> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text variant="label" color={palette.primary}>Abrir</Text>
          <Feather name="chevron-right" size={16} color={palette.primary} />
        </View>
      </Pressable>
    </Animated.View>
  );
}
