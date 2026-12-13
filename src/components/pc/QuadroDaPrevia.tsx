import { ActivityIndicator, Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import { Text } from '../ui';
import type { Previa } from './usePrevia';
import { useEstadoPc } from '../../lib/estadoPc';

/**
 * 09/12 — o quadro da prévia, igual nos três lugares (aba PC, tela cheia, faixa do trackpad).
 * Pausada, o último quadro fica apagado com "Prévia pausada" e o botão de iniciar por cima.
 */
export function QuadroDaPrevia({ previa, style, compacto, encher }: {
  previa: Previa;
  style?: StyleProp<ViewStyle>;
  /** Faixa pequena: aviso mais curto. */
  compacto?: boolean;
  /** Ocupa a altura do pai (tela cheia, faixa) em vez de seguir a proporção da tela. */
  encher?: boolean;
}) {
  const { palette } = useTheme();
  // 13/12: com o PC fora, "Capturando…" girando para sempre não dizia nada.
  const pcFora = useEstadoPc().online === false;
  const f = previa.frame;
  const aspect = f ? f.width / Math.max(1, f.height) : 16 / 9;
  return (
    <View style={[{ backgroundColor: '#000', overflow: 'hidden' }, encher ? { flex: 1 } : { width: '100%', aspectRatio: aspect }, style]}>
      {f ? (
        <Image
          source={{ uri: `data:image/jpeg;base64,${f.base64}` }}
          style={[StyleSheet.absoluteFill, previa.pausada && { opacity: 0.35 }]}
          resizeMode="contain"
        />
      ) : !previa.pausada && pcFora ? (
        <View style={styles.centro}>
          <Feather name="power" size={18} color="#FFFFFF99" />
          {!compacto && <Text variant="caption" color="#FFFFFFB3">O PC está fora. A prévia volta quando ele ligar.</Text>}
        </View>
      ) : !previa.pausada ? (
        <View style={styles.centro}>
          <ActivityIndicator color={palette.primary} />
          {!compacto && <Text variant="caption" color="#FFFFFFB3">Capturando a tela do PC…</Text>}
        </View>
      ) : null}
      {previa.pausada && (
        <View style={styles.centro}>
          <Text variant="caption" color="#FFFFFFCC">
            {previa.pausouSozinha ? 'Pausei pra economizar' : 'Prévia pausada'}
          </Text>
          <Pressable onPress={previa.iniciar} accessibilityRole="button" accessibilityLabel="Iniciar prévia" hitSlop={8}
            style={({ pressed }) => [styles.iniciar, { opacity: pressed ? 0.8 : 1 }]}>
            <Feather name="play" size={14} color="#fff" />
            <Text variant="label" color="#fff">Iniciar prévia</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 10 },
  iniciar: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 9,
    borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.35)',
  },
});
