import { Image, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '../ui';
import { useTheme } from '../../theme';
import type { Clima } from '../../lib/rpc';
import { condicaoDoTempo, coresDaCapa, iconeTempo, visualDoTempo } from '../../widgets/icones';

/**
 * 02/12 — a linha do topo da Hoje (o dono: "a música que está tocando à esquerda e, à direita, um
 * cartãozinho com o clima"). Os dois são cartões na cor do que mostram, com a seta "›" dizendo que
 * abrem uma página (o player e a página de clima) e um leve afundar ao tocar.
 */

export type MusicaAgora = { fonte: 'celular' | 'pc'; faixa: string; artista: string; tocando: boolean; arte?: string | null; cor?: string | null };

const afunda = ({ pressed }: { pressed: boolean }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }], opacity: pressed ? 0.92 : 1 });

export function MiniPlayer({ m, onAbrir, onPlay }: { m: MusicaAgora | null; onAbrir: () => void; onPlay: () => void }) {
  const { palette } = useTheme();
  const cores = coresDaCapa(m?.cor ?? palette.primary);
  return (
    <Animated.View entering={FadeIn.duration(260)} style={{ flex: 1 }}>
      <Pressable onPress={onAbrir} accessibilityRole="button" accessibilityLabel="Abrir o player de música" style={afunda}>
        <LinearGradient colors={[cores.de, cores.para]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cartao}>
          <View style={styles.topo}>
            {m?.arte
              ? <Image source={{ uri: m.arte }} style={styles.capa} />
              : <View style={[styles.capa, styles.semCapa]}><Feather name="music" size={18} color="#fff" /></View>}
            <View style={{ flex: 1 }} />
            <Feather name="chevron-right" size={18} color="#ffffffcc" />
          </View>
          <View style={styles.base}>
            <View style={{ flex: 1 }}>
              <Text variant="label" color="#fff" numberOfLines={1}>{m?.faixa ?? 'Nada tocando'}</Text>
              <Text variant="caption" color={`${cores.acento}E6`} numberOfLines={1}>
                {m ? `${m.artista}${m.fonte === 'pc' ? ' · no PC' : ''}` : 'toque para abrir o player'}
              </Text>
            </View>
            {m && (
              <Pressable onPress={onPlay} hitSlop={10} accessibilityRole="button" accessibilityLabel={m.tocando ? 'Pausar' : 'Tocar'} style={styles.play}>
                <Feather name={m.tocando ? 'pause' : 'play'} size={15} color={cores.para} />
              </Pressable>
            )}
          </View>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

export function CartaoClima({ c, onAbrir }: { c: Clima | null; onAbrir: () => void }) {
  const { palette } = useTheme();
  if (!c) {
    return (
      <Pressable onPress={onAbrir} accessibilityRole="button" accessibilityLabel="Abrir a previsão do tempo" style={(e) => [{ flex: 1 }, afunda(e)]}>
        <View style={[styles.cartao, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: StyleSheet.hairlineWidth }]}>
          <Feather name="cloud" size={22} color={palette.textMuted} />
          <Text variant="caption" color={palette.textMuted}>Tempo indisponível</Text>
        </View>
      </Pressable>
    );
  }
  const cond = condicaoDoTempo(c.icone, c.descricao, new Date().getHours());
  const v = visualDoTempo(cond, c.temperatura);
  return (
    <Animated.View entering={FadeIn.duration(260).delay(60)} style={{ flex: 1 }}>
      <Pressable onPress={onAbrir} accessibilityRole="button" accessibilityLabel={`Tempo: ${Math.round(c.temperatura)} graus, ${c.descricao}. Abrir a previsão`} style={afunda}>
        <LinearGradient colors={[v.de, v.para]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cartao}>
          <View style={styles.topo}>
            <SvgXml xml={iconeTempo(cond, v.texto)} width={30} height={30} />
            <View style={{ flex: 1 }} />
            <Feather name="chevron-right" size={18} color={v.suave} />
          </View>
          <View>
            <Text variant="display" color={v.texto} style={{ fontSize: 26, lineHeight: 30 }}>{Math.round(c.temperatura)}°</Text>
            <Text variant="caption" color={v.suave} numberOfLines={1}>
              {c.descricao.charAt(0).toUpperCase() + c.descricao.slice(1)} · {Math.round(c.max)}°/{Math.round(c.min)}°
            </Text>
          </View>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cartao: { borderRadius: 22, padding: 12, minHeight: 112, justifyContent: 'space-between', gap: 8, overflow: 'hidden' },
  topo: { flexDirection: 'row', alignItems: 'flex-start' },
  base: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  capa: { width: 40, height: 40, borderRadius: 10 },
  semCapa: { backgroundColor: '#ffffff26', alignItems: 'center', justifyContent: 'center' },
  play: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
