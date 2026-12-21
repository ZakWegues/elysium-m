import Feather from '@expo/vector-icons/Feather';
import { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../../theme';
import { altura } from '../../theme/tokens';
import { Toque } from './Toque';

/**
 * 20/12 (sistema de design) — ação só com ícone. 44 px de toque sempre; o rótulo de
 * acessibilidade é obrigatório (é o que o leitor de tela fala). `tom`: `neutro` (padrão),
 * `destaque` (dourado) ou `perigo`. `fundo` dá o círculo suave atrás.
 */
export function IconButton({ icone, rotulo, onPress, tom = 'neutro', fundo = false, tamanho = 20, desligado, style }: {
  icone: keyof typeof Feather.glyphMap;
  rotulo: string;
  onPress: () => void;
  tom?: 'neutro' | 'destaque' | 'perigo';
  fundo?: boolean;
  tamanho?: number;
  desligado?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useTheme();
  const cor = tom === 'destaque' ? palette.primary : tom === 'perigo' ? palette.error : palette.text;
  return (
    <Toque onPress={onPress} disabled={desligado} haptico="tique" accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{ disabled: !!desligado }}
      style={[{ width: altura.toqueMin, height: altura.toqueMin, borderRadius: altura.toqueMin / 2, alignItems: 'center', justifyContent: 'center', opacity: desligado ? 0.4 : 1, backgroundColor: fundo ? palette.selecao : 'transparent' }, style]}>
      <Feather name={icone} size={tamanho} color={cor} />
    </Toque>
  );
}
