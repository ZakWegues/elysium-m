import { Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { Icone } from '../Icone';
import { GradienteVivo, Text } from '../ui';
import { ceuDaHora } from '../../lib/ceu';
import { useTheme } from '../../theme';
import type { Clima } from '../../lib/rpc';
import { condicaoDoTempo, iconeTempo, paletaViva } from '../../widgets/icones';

/**
 * 02/12 — a linha do topo da Hoje (o dono: "a música que está tocando à esquerda e, à direita, um
 * cartãozinho com o clima"). Os dois são cartões na cor do que mostram, com a seta "›" dizendo que
 * abrem uma página (o player e a página de clima) e um leve afundar ao tocar.
 */

export type MusicaAgora = { fonte: 'celular' | 'pc'; faixa: string; artista: string; tocando: boolean; arte?: string | null; cor?: string | null; cores?: string[] | null;
  /** 23/12: onde a faixa está, quando se sabe: posição e duração na hora da leitura. */
  posMs?: number; durMs?: number; lidoEm?: number };

const afunda = ({ pressed }: { pressed: boolean }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }], opacity: pressed ? 0.92 : 1 });

export function MiniPlayer({ m, onAbrir, onPlay }: { m: MusicaAgora | null; onAbrir: () => void; onPlay: () => void }) {
  const { palette } = useTheme();
  // 09/12: o fundo é das cores da capa e vai e volta devagar (components/ui/GradienteVivo).
  const cores = paletaViva(m?.cores?.length ? m.cores : [m?.cor], palette.primary);
  return (
    <Animated.View entering={FadeIn.duration(260)} style={{ flex: 1 }}>
      <Pressable onPress={onAbrir} accessibilityRole="button" accessibilityLabel="Abrir o player de música" style={afunda}>
        <GradienteVivo fundo={cores.fundo} brilho={cores.brilho} ativo={!!m?.tocando} style={styles.cartao}>
          <View style={styles.topo}>
            {m?.arte
              ? <Image source={{ uri: m.arte }} style={styles.capa} />
              : <View style={[styles.capa, styles.semCapa]}><Icone name="music" size={18} color="#fff" /></View>}
            <View style={{ flex: 1 }} />
            <Icone name="chevron-right" size={18} color="#ffffffcc" />
          </View>
          <View style={styles.base}>
            <View style={{ flex: 1 }}>
              <Text variant="label" color="#fff" numberOfLines={1}>{m?.faixa ?? 'Nada tocando'}</Text>
              <Text variant="caption" color="#fff" numberOfLines={1}>
                {m ? `${m.artista}${m.fonte === 'pc' ? ' · no PC' : ''}` : 'toque para abrir o player'}
              </Text>
            </View>
            {m && (
              <Pressable onPress={onPlay} hitSlop={10} accessibilityRole="button" accessibilityLabel={m.tocando ? 'Pausar' : 'Tocar'} style={styles.play}>
                <Icone name={m.tocando ? 'pause' : 'play'} size={15} color={cores.fundo[0]} />
              </Pressable>
            )}
          </View>
        </GradienteVivo>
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
          <Icone name="cloud" size={22} color={palette.textMuted} />
          <Text variant="caption" color={palette.textMuted}>Toque para ver o tempo</Text>
        </View>
      </Pressable>
    );
  }
  const cond = condicaoDoTempo(c.icone, c.descricao, new Date().getHours());
  const agora = new Date();
  const ceu = ceuDaHora(agora.getHours() * 60 + agora.getMinutes(), c.nascer, c.porDoSol, cond, c.temperatura);
  const v = { texto: ceu.texto, suave: ceu.suave };
  return (
    <Animated.View entering={FadeIn.duration(260).delay(60)} style={{ flex: 1 }}>
      <Pressable onPress={onAbrir} accessibilityRole="button" accessibilityLabel={`Tempo: ${Math.round(c.temperatura)} graus, ${c.descricao}. Abrir a previsão`} style={afunda}>
        <GradienteVivo fundo={ceu.fundo} brilho={ceu.brilho} forca={0.55} duracaoMs={12_000} style={styles.cartao}>
          <View style={styles.topo}>
            <SvgXml xml={iconeTempo(cond, v.texto)} width={30} height={30} />
            <View style={{ flex: 1 }} />
            <Icone name="chevron-right" size={18} color={v.suave} />
          </View>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text variant="display" color={v.texto} style={{ fontSize: 26, lineHeight: 30 }}>{Math.round(c.temperatura)}°</Text>
              <Text variant="caption" color={v.texto} numberOfLines={1} style={{ flexShrink: 1 }}>{Math.round(c.max)}° · {Math.round(c.min)}°</Text>
            </View>
            <Text variant="caption" color={v.texto} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{c.descricao.charAt(0).toUpperCase() + c.descricao.slice(1)}</Text>
          </View>
        </GradienteVivo>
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
