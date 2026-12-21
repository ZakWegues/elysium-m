import { View } from 'react-native';
import { useTheme } from '../../theme';
import { Text } from './Text';
import { Toque } from './Toque';

/** 20/12 (sistema de design) — título de seção: overline à esquerda, ação leve opcional à direita. */
export function SectionHeader({ titulo, acao }: { titulo: string; acao?: { rotulo: string; onPress: () => void } }) {
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32, marginTop: 4 }}>
      <Text variant="overline" accessibilityRole="header">{titulo}</Text>
      {acao && (
        <Toque onPress={acao.onPress} haptico="tique" accessibilityRole="button" hitSlop={10} style={{ minHeight: 32, justifyContent: 'center', paddingLeft: 12 }}>
          <Text variant="label" color={palette.primary}>{acao.rotulo}</Text>
        </Toque>
      )}
    </View>
  );
}
