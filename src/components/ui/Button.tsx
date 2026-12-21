import { useState } from 'react';
import { ActivityIndicator, Pressable, PressableProps, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useTheme } from '../../theme';
import { altura, raioDe } from '../../theme/tokens';
import { GlassFill } from './GlassSurface';
import { FundoVidro } from './FundoVidro';
import { useAperto } from './aperto';
import { Text } from './Text';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Variant = 'primary' | 'secondary' | 'destructive' | 'perigo' | 'ghost' | 'glass';
type Tamanho = 'g' | 'm' | 'p';

/**
 * 20/12 (sistema de design) — o botão, com um papel por variante:
 * · `primary` — a ação principal da tela (uma por tela): dourado cheio;
 * · `secondary` — ação alternativa: contorno neutro (na Glass, pílula de vidro);
 * · `ghost` — ação leve, só texto dourado;
 * · `destructive` — apagar/descartar: só texto vermelho (a confirmação vem antes);
 * · `perigo` — o botão vermelho cheio, só dentro da confirmação;
 * · `glass` — sobre fundo vivo.
 * Tamanhos: `g` 52 (rodapé, ação de tela), `m` 44 (padrão), `p` 36 (dentro de cartão).
 */
export function Button({
  title,
  variant = 'primary',
  size = 'm',
  icone,
  largo = false,
  loading = false,
  style,
  disabled,
  ...rest
}: PressableProps & { title: string; variant?: Variant; size?: Tamanho; icone?: keyof typeof Feather.glyphMap; largo?: boolean; loading?: boolean }) {
  const { palette } = useTheme();
  const isDisabled = disabled || loading;
  const isGlass = variant === 'glass';
  const vidroNaFamilia = palette.familia === 'glass';
  const deVidro = isGlass || (variant === 'secondary' && vidroNaFamilia);
  const [largura, setLargura] = useState(120);
  const aperto = useAperto(largura);
  const estiloAperto = useAnimatedStyle(() => ({ transform: [{ scale: 1 + aperto.cresce * aperto.p.value }] }));

  const fundo: Record<Variant, string> = {
    primary: palette.primary,
    secondary: 'transparent',
    destructive: 'transparent',
    perigo: palette.error,
    ghost: 'transparent',
    glass: 'transparent',
  };
  const cor: Record<Variant, string> = {
    primary: palette.onPrimary,
    secondary: palette.text,
    destructive: palette.error,
    perigo: '#ffffff',
    ghost: palette.primary,
    glass: palette.primary,
  };
  const alt = altura.botao[size];

  return (
    <AnimatedPressable
      disabled={isDisabled}
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      accessibilityLabel={title}
      hitSlop={size === 'p' ? 6 : 0}
      style={[
        styles.base,
        {
          backgroundColor: fundo[variant],
          borderRadius: deVidro ? raioDe.pilula : raioDe.botao,
          minHeight: alt,
          paddingHorizontal: size === 'p' ? 12 : variant === 'ghost' || variant === 'destructive' ? 8 : 18,
          opacity: isDisabled ? 0.45 : 1,
          overflow: 'hidden',
          borderWidth: variant === 'secondary' || isGlass ? 1 : 0,
          borderColor: isGlass || deVidro ? palette.glassBorder : palette.selecaoBorda,
          alignSelf: largo ? 'stretch' : undefined,
        },
        typeof style === 'function' ? undefined : style,
        estiloAperto,
      ]}
      {...rest}
      onPressIn={(e) => { aperto.apertar(); rest.onPressIn?.(e); }}
      onPressOut={(e) => { aperto.soltar(); rest.onPressOut?.(e); }}
    >
      {isGlass && <GlassFill intensity={55} />}
      {deVidro && <FundoVidro />}
      {loading ? (
        <ActivityIndicator color={cor[variant]} />
      ) : (
        <>
          {icone && <Feather name={icone} size={size === 'p' ? 15 : 17} color={cor[variant]} />}
          <Text variant="label" color={cor[variant]} style={size === 'g' ? { fontSize: 16 } : undefined}>
            {title}
          </Text>
        </>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
});
