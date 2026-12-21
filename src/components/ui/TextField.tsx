import { TextInput, TextInputProps, View } from 'react-native';
import { useTheme } from '../../theme';
import { altura, raioDe } from '../../theme/tokens';
import { Text } from './Text';

/** 20/12 (sistema de design) — campo de texto: rótulo em cima, ajuda ou erro embaixo, 48 px. */
export function TextField({ rotulo, ajuda, erro, multiline, style, ...rest }: TextInputProps & { rotulo?: string; ajuda?: string; erro?: string | null }) {
  const { palette } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {rotulo ? <Text variant="label" color={palette.textMuted}>{rotulo}</Text> : null}
      <TextInput placeholderTextColor={palette.textFaint} accessibilityLabel={rotulo} multiline={multiline} {...rest}
        style={[{ minHeight: multiline ? 96 : altura.campo, borderRadius: raioDe.campo, borderWidth: 1, borderColor: erro ? palette.error : palette.border, backgroundColor: palette.surface, color: palette.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: multiline ? 12 : 0, textAlignVertical: multiline ? 'top' : 'center' }, style]} />
      {erro ? <Text variant="micro" color={palette.error}>{erro}</Text> : ajuda ? <Text variant="micro">{ajuda}</Text> : null}
    </View>
  );
}
