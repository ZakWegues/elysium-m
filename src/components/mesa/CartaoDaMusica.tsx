import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { mistura } from '../../lib/ceu';
import { acentoDaCapa, type EstadoMesa, type MidiaMesa } from '../../lib/mesa';
import type { Pairing } from '../../lib/pairing';
import { TemaEscuro, useTheme } from '../../theme';
import { paletaViva } from '../../widgets/icones';
import { SomDaMesa } from './SomMesa';
import { TocandoAgora } from './TocandoAgora';

/** As cores do que toca: a da capa; sem capa, a do tema. */
export function useCorDaMusica(midia: MidiaMesa | null) {
  const { palette } = useTheme();
  const acento = acentoDaCapa(midia?.cor, palette.primary);
  return { acento, viva: paletaViva([midia?.cor || acento], palette.primary) };
}

/** O que toca no PC, com o volume, num cartão da cor da capa (Modo Mesa e aba PC). */
export function CartaoDaMusica({ pairing, estado, parado, aoErro, style, children }: {
  pairing: Pairing; estado: EstadoMesa | null; parado: boolean; aoErro: (e: unknown) => void; style?: StyleProp<ViewStyle>; children?: ReactNode;
}) {
  const midia = estado?.midia ?? null;
  const { viva } = useCorDaMusica(midia);
  return (
    <TemaEscuro cor="#FFFFFF">
      <View style={[styles.cartao, style]}>
        {/* Escurecida até o branco ler bem em cima. */}
        <LinearGradient colors={[viva.fundo[0], mistura(viva.fundo[0], '#08070C', 0.55)]} start={{ x: 0.1, y: 0 }} end={{ x: 0.75, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 24 }]} />
        <TocandoAgora pairing={pairing} midia={midia} acento={viva.brilho[0]} escuro={viva.fundo[0]} parado={parado} aoErro={aoErro} />
        <SomDaMesa pairing={pairing} som={estado?.som ?? null} aoErro={aoErro} />
        {children}
      </View>
    </TemaEscuro>
  );
}

const styles = StyleSheet.create({
  cartao: { padding: 14, gap: 12, borderRadius: 24 },
});
