import { View, StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../../theme';
import { Text } from './Text';

/**
 * 20/12 (sistema de design) — um número com rótulo (Duração, Volume, Acerto). `variacao` mostra
 * ▲ verde ou ▼ vermelho; `destaque` pinta o número de dourado (só no que importa).
 */
export function StatTile({ valor, rotulo, variacao, destaque, grande, style }: {
  valor: string;
  rotulo: string;
  variacao?: { texto: string; boa: boolean } | null;
  destaque?: boolean;
  grande?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useTheme();
  return (
    <View style={[{ gap: 2, flex: 1, minWidth: 0 }, style]} accessible accessibilityLabel={`${rotulo}: ${valor}${variacao ? `, ${variacao.texto}` : ''}`}>
      <Text variant="numero" color={destaque ? palette.primary : palette.text} numberOfLines={1} style={grande ? { fontSize: 34 } : undefined}>{valor}</Text>
      <Text variant="overline" numberOfLines={1} style={{ fontSize: 10.5 }}>{rotulo}</Text>
      {variacao ? <Text variant="micro" color={variacao.boa ? palette.success : palette.error}>{variacao.boa ? '▲' : '▼'} {variacao.texto}</Text> : null}
    </View>
  );
}
