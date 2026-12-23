import Feather from '@expo/vector-icons/Feather';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from '../../theme';
import { Button } from './Button';
import { Text } from './Text';

/** 20/12 (sistema de design) — lista vazia: desenho (ou ícone), uma frase e (opcional) um botão. */
export function EmptyState({ icone, figura, texto, acao }: { icone: keyof typeof Feather.glyphMap; figura?: ReactNode; texto: string; acao?: { rotulo: string; onPress: () => void } }) {
  const { palette } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 12, paddingVertical: 28, paddingHorizontal: 24 }}>
      {figura ?? (
        <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.selecao }}>
          <Feather name={icone} size={22} color={palette.textMuted} />
        </View>
      )}
      <Text variant="body" color={palette.textMuted} style={{ textAlign: 'center' }}>{texto}</Text>
      {acao && <Button title={acao.rotulo} variant="secondary" size="p" onPress={acao.onPress} />}
    </View>
  );
}
