import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import type { Pairing } from '../lib/pairing';
import { sincronizarHoje, textoDaPilula, useHoje } from '../lib/hojeOffline';
import { haptica } from '../lib/haptica';
import { useTheme } from '../theme';
import { Text } from './ui';

/**
 * 16/12: a pílula do topo do Hoje — "Sem conexão · 3 mudanças esperando" → "Sincronizando…" →
 * "Sincronizado". Tocar tenta agora. Com tudo em dia, some.
 */
export default function SincroniaDoHoje({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const { estado, fila, em } = useHoje();
  // O "atualizado há X" anda sozinho.
  const [, setTique] = useState(0);
  useEffect(() => { const t = setInterval(() => setTique((n) => n + 1), 60_000); return () => clearInterval(t); }, []);
  const texto = textoDaPilula(estado, fila, em);
  if (!texto) return null;
  const ok = estado === 'sincronizado';
  const cor = ok ? palette.success : estado === 'sincronizando' ? palette.primary : palette.textMuted;
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut}>
      <Pressable onPress={() => { void haptica.leve(); void sincronizarHoje(pairing); }} disabled={estado === 'sincronizando'} accessibilityRole="button" accessibilityLabel={`${texto}. Toque para sincronizar agora`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 14, borderRadius: tokens.radii.lg, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface, alignSelf: 'flex-start' }}>
        {estado === 'sincronizando' ? <ActivityIndicator size="small" color={cor} /> : <Feather name={ok ? 'check' : 'cloud-off'} size={15} color={cor} />}
        <Text variant="caption" color={cor}>{texto}</Text>
      </Pressable>
    </Animated.View>
  );
}
