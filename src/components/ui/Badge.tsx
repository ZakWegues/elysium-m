import { View } from 'react-native';
import { useTheme } from '../../theme';
import { Text } from './Text';

/** 20/12 (sistema de design) — contagem ou ponto de estado. Sem `n`, é só o pontinho. */
export function Badge({ n, tom = 'destaque' }: { n?: number; tom?: 'destaque' | 'erro' | 'aviso' | 'sucesso' | 'neutro' }) {
  const { palette } = useTheme();
  const cor = { destaque: palette.primary, erro: palette.error, aviso: palette.warning, sucesso: palette.success, neutro: palette.textMuted }[tom];
  if (n === undefined) return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cor }} />;
  return (
    <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: cor }}>
      <Text variant="micro" color={tom === 'neutro' ? palette.background : palette.onPrimary} style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{n > 99 ? '99+' : n}</Text>
    </View>
  );
}
