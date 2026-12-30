import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SvgXml } from 'react-native-svg';
import { haptica } from '../../lib/haptica';
import { CORES_TECLA, teclaDe, type CorTecla } from '../../lib/teclas';
import { useDesign } from '../../lib/designs';
import { comAlfa, useTheme } from '../../theme';
import { Text } from '../ui';

/** 23/12 — um bloco colorido da aba PC: o desenho, o número grande e o que ele é. */
export function BlocoDoPc({ icone, imagem, cor, titulo, valor, emPe, onPress, children }: {
  icone: string; /** O ícone do próprio programa, no lugar do desenho. */ imagem?: ImageSourcePropType; cor: CorTecla; titulo: string; valor?: string; /** Meia largura: o desenho em cima, para o número caber inteiro. */ emPe?: boolean; onPress: () => void; children?: ReactNode;
}) {
  const cores = CORES_TECLA[cor], { palette } = useTheme(), basico = useDesign('mesa') === 'basico';
  return (
    <Pressable onPress={() => { void haptica.leve(); onPress(); }} accessibilityRole="button" accessibilityLabel={valor ? `${titulo}, ${valor}` : titulo}
      style={({ pressed }) => [styles.bloco, { backgroundColor: basico ? palette.surfaceRaised : cores[1], transform: [{ scale: pressed ? 0.98 : 1 }] }, emPe && styles.emPe]}>
      {basico ? null : <LinearGradient colors={cores} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />}
      {imagem ? <Image source={imagem} style={basico ? styles.chip : styles.imagem} /> : <View style={basico && styles.chip}>
        {basico ? <LinearGradient colors={cores} style={StyleSheet.absoluteFill} /> : null}
        <View><SvgXml xml={teclaDe(icone).xml} width={basico ? 34 : 50} height={basico ? 34 : 50} /></View>
      </View>}
      <View style={emPe ? { alignSelf: 'stretch' } : { flex: 1, minWidth: 0 }}>
        {children ?? (
          <>
            <Text variant="subheading" color={basico ? palette.text : '#fff'} numberOfLines={1} style={styles.valor}>{valor ?? titulo}</Text>
            {valor ? <Text variant="caption" color={basico ? palette.textMuted : '#FFFFFFE0'} numberOfLines={1}>{titulo}</Text> : null}
          </>
        )}
      </View>
    </Pressable>
  );
}

/** CPU ou RAM dentro do bloco do Monitor: nome, barra branca e número. */
export function MedidaDoPc({ nome, valor }: { nome: string; valor: number | null }) {
  const { palette } = useTheme(), basico = useDesign('mesa') === 'basico', forte = basico ? palette.text : '#fff';
  return (
    <View style={styles.medida}>
      <Text variant="label" color={forte} style={{ width: 36 }}>{nome}</Text>
      <View style={[styles.trilho, basico && { backgroundColor: comAlfa(palette.text, 0.1) }]}><View style={{ width: `${Math.max(0, Math.min(100, valor ?? 0))}%`, height: '100%', backgroundColor: basico ? palette.primary : '#fff', borderRadius: 5 }} /></View>
      <Text variant="label" color={forte} style={styles.pct}>{valor === null ? '–' : `${Math.round(valor)}%`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bloco: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 82, borderRadius: 20, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 14 },
  chip: { width: 46, height: 46, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  imagem: { width: 50, height: 50, borderRadius: 13 },
  emPe: { flex: 1, flexDirection: 'column', alignItems: 'flex-start', gap: 6, paddingVertical: 12 },
  valor: { fontSize: 19, lineHeight: 25, fontWeight: '800', fontVariant: ['tabular-nums'] },
  medida: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  trilho: { flex: 1, height: 10, borderRadius: 5, backgroundColor: 'rgba(0,0,0,0.28)', overflow: 'hidden' },
  pct: { width: 40, textAlign: 'right', fontVariant: ['tabular-nums'], fontWeight: '700' },
});
