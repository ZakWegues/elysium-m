import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { SvgXml } from 'react-native-svg';
import { useDesign } from '../lib/designs';
import { CORES_TECLA, teclaDe, type CorTecla } from '../lib/teclas';
import { comAlfa, useTheme } from '../theme';
import { Text } from './ui';

/**
 * 23/12 — a tecla colorida, com espessura: a base escura embaixo é a borda dela, e apertar afunda.
 * Desenho em cima, um nome curto embaixo. `luz` é a lâmpada do canto: acesa quando aquilo está
 * ligado, apagada quando dá para ligar; sem ela, é um botão comum.
 * 24/12: no Básico, a tecla é lisa, na superfície do tema, e só o desenho tem cor.
 */
export const TeclaColorida = React.memo(function TeclaColorida({ icone, rotulo, valor, detalhe, cor, alto, luz, cortado, fazendo, feito, onPress, onLongPress, nome, dica }: {
  icone: string; rotulo: string;
  /** Um número no lugar do nome (o tempo que falta, o quanto está cheio). */
  valor?: string;
  /** Uma linha miúda embaixo do nome, só nas teclas altas. */
  detalhe?: string;
  cor?: CorTecla; alto: number; luz?: boolean;
  /** O risco por cima do desenho (microfone mudo). */
  cortado?: boolean;
  fazendo?: boolean; feito?: boolean;
  onPress: () => void; onLongPress?: () => void;
  /** O nome inteiro, para o leitor de tela. */
  nome?: string; dica?: string;
}) {
  const t = teclaDe(icone), cores = cor ? CORES_TECLA[cor] : t.cores;
  const { palette } = useTheme(), basico = useDesign('mesa') === 'basico';
  const baixa = alto < 60, lado = Math.round(Math.min(basico ? 38 : 46, alto * (baixa ? 0.46 : basico ? 0.42 : 0.5)));
  const letra = basico ? palette.text : '#fff', miolo = basico ? Math.round(lado * 0.76) : lado;
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={380} accessibilityRole="button"
      accessibilityLabel={`${nome ?? rotulo}${valor ?? detalhe ? `, ${valor ?? detalhe}` : ''}`} accessibilityHint={dica} accessibilityState={luz === undefined ? undefined : { selected: luz }}
      style={[styles.base, { height: alto, backgroundColor: basico ? palette.border : cores[1] }]}>
      {({ pressed }) => (
        <>
          {basico ? null : <View style={[StyleSheet.absoluteFill, styles.sombra]} />}
          <View style={[styles.cima, { bottom: pressed ? 1 : basico ? 3 : 4, top: pressed ? 3 : 0 }, basico && { backgroundColor: palette.surfaceRaised }]}>
            {basico ? null : <LinearGradient colors={cores} style={StyleSheet.absoluteFill} />}
            {basico ? null : <View style={styles.fio} />}
            <View style={{ width: lado, height: lado, borderRadius: lado * 0.3, overflow: basico ? 'hidden' : 'visible', alignItems: 'center', justifyContent: 'center' }}>
              {basico ? <LinearGradient colors={cores} style={StyleSheet.absoluteFill} /> : null}
              {fazendo ? <ActivityIndicator color="#fff" />
                : feito ? <Animated.View entering={ZoomIn.springify().damping(14)}><Feather name="check" size={miolo * 0.7} color="#fff" /></Animated.View>
                : <View><SvgXml xml={t.xml} width={miolo} height={miolo} /></View>}
              {cortado && !fazendo && !feito ? <View style={[styles.risco, { width: lado * 1.15 }]} /> : null}
            </View>
            <Text variant="caption" color={letra} numberOfLines={1} style={[styles.rotulo, baixa && { fontSize: 11, lineHeight: 14 }]}>{valor ?? rotulo}</Text>
            {detalhe ? <Text variant="caption" color={basico ? palette.textMuted : '#FFFFFFDE'} numberOfLines={1} style={styles.detalhe}>{detalhe}</Text> : null}
          </View>
          {luz !== undefined ? <View style={[styles.lampada, basico && { backgroundColor: comAlfa(palette.text, 0.18) }, luz && (basico ? { backgroundColor: palette.primary } : styles.acesa)]} /> : null}
        </>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  base: { borderRadius: 18, overflow: 'hidden' },
  sombra: { backgroundColor: 'rgba(0,0,0,0.32)' },
  cima: { position: 'absolute', left: 0, right: 0, borderRadius: 17, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 4 },
  fio: { position: 'absolute', left: 14, right: 14, top: 1, height: 1.5, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.4)' },
  rotulo: { fontSize: 12, lineHeight: 15, fontWeight: '700', textAlign: 'center' },
  detalhe: { fontSize: 11, lineHeight: 14, textAlign: 'center' },
  risco: { position: 'absolute', height: 5, borderRadius: 3, backgroundColor: '#fff', borderWidth: 1, borderColor: '#96241F', transform: [{ rotate: '-45deg' }] },
  lampada: { position: 'absolute', right: 8, top: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(0,0,0,0.35)' },
  acesa: { backgroundColor: '#D8FFB0', shadowColor: '#C8FF8A', shadowOpacity: 1, shadowRadius: 6, elevation: 4 },
});
