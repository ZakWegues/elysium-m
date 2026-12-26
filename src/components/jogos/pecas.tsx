import { useEffect, useState, type ReactNode } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { arteDeJogos } from '../../lib/jogosArte';
import { tempo } from '../../lib/motion';
import { comAlfa, useTheme, type Palette } from '../../theme';
import { Icone, useColorido, type NomeDeIcone } from '../Icone';
import { Text, Toque } from '../ui';

/** 25/12 — as peças da tela Jogos. Básico: cinza com relevo leve e o dourado só na ação. Colorido: cor cheia. */

/** A luz no alto e a sombra no pé, para nada ficar chapado. */
export const relevo = (p: Palette): ViewStyle => ({ borderWidth: 1, borderColor: p.divisor, borderTopColor: comAlfa('#ffffff', p.claro ? 0.9 : 0.13), borderBottomColor: comAlfa('#000000', p.claro ? 0.12 : 0.35) });

export function Cartao({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { palette } = useTheme();
  return <View style={[{ borderRadius: 20, backgroundColor: palette.surface, padding: 14 }, relevo(palette), style]}>{children}</View>;
}

export const Arte = ({ nome, lado }: { nome: Parameters<typeof arteDeJogos>[0]; lado: number }) => {
  const xml = arteDeJogos(nome, useColorido());
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><SvgXml xml={xml} width={lado} height={lado} /></View>;
};

/** O botão grande. O ícone tem uma cor só, a do texto. `branco`: em cima da cor cheia da capa, combina com qualquer jogo. */
export function Grande({ titulo, icone, onPress, desligado = false, neutro = false, branco = false, rotulo, style }: {
  titulo: string; icone?: NomeDeIcone; onPress: () => void; desligado?: boolean; neutro?: boolean; branco?: boolean; rotulo?: string; style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useTheme();
  const fundo = desligado && branco ? '#FFFFFF2E' : desligado || neutro ? palette.selecao : branco ? '#fff' : palette.primary, tinta = desligado ? (branco ? '#FFFFFFD9' : palette.textMuted) : neutro ? palette.text : branco ? '#14101a' : palette.onPrimary;
  return (
    <Toque onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityLabel={rotulo ?? titulo} accessibilityState={{ disabled: desligado }}
      style={[styles.grande, { backgroundColor: fundo, borderTopColor: comAlfa('#ffffff', desligado ? 0.06 : neutro ? (palette.claro ? 0.9 : 0.12) : 0.45), borderBottomColor: comAlfa('#000000', desligado ? 0.06 : 0.22) }, style]}>
      {icone ? <Icone name={icone} size={19} color={tinta} aceso={false} /> : null}
      <Text variant="label" color={tinta} style={styles.grandeTexto}>{titulo}</Text>
    </Toque>
  );
}

/** Com um jogo aberto no PC, o celular fica do lado: som, botões da tela, aviso de partida e pausa (26/12). */
export function Companheira({ onSom, onTela, onAvisar, onPausa }: { onSom: () => void; onTela: () => void; onAvisar: () => void; onPausa: () => void }) {
  const { palette } = useTheme();
  const l = [['music', 'Som', 'Som e música do PC', onSom], ['mouse-pointer', 'Botões', 'Botões da tela do PC', onTela], ['bell', 'Partida', 'Avisar quando achar a partida', onAvisar], ['clock', 'Pausa 1 h', 'Lembrar de dar uma pausa em 1 hora', onPausa]] as const;
  return (
    <View style={styles.quatro}>
      {l.map(([icone, nome, rotulo, onPress]) => (
        <Toque key={nome} onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo} style={[styles.quadro, { backgroundColor: palette.surface }, relevo(palette)]}>
          <Icone name={icone} size={24} color={palette.text} />
          <Text variant="caption" color={palette.text} numberOfLines={1} style={{ fontWeight: '600' }}>{nome}</Text>
        </Toque>
      ))}
    </View>
  );
}

/** Escolher um de dois ou três: a parte clara desliza até o escolhido. */
export function Barra<T extends string>({ opcoes, valor, onChange, rotulo }: { opcoes: readonly { id: T; nome: string }[]; valor: T; onChange: (id: T) => void; rotulo: string }) {
  const { palette } = useTheme();
  const i = Math.max(0, opcoes.findIndex((o) => o.id === valor)), [largura, setLargura] = useState(0), x = useSharedValue(i), cada = (largura - 8) / opcoes.length;
  useEffect(() => { x.value = tempo(i, 220); }, [i, x]);
  const desliza = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * cada }] }));
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={rotulo} onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={[styles.barra, { backgroundColor: palette.selecao }]}>
      {largura ? (
        <Animated.View style={[styles.dedo, { width: cada, backgroundColor: palette.claro ? '#fff' : palette.surface3 }, relevo(palette), desliza]} />
      ) : null}
      {opcoes.map((o) => (
        <Toque key={o.id} haptico="tique" onPress={() => onChange(o.id)} accessibilityRole="radio" accessibilityState={{ selected: o.id === valor }} style={styles.opcao}>
          <Text variant="label" color={o.id !== valor ? palette.textMuted : palette.text} style={{ textAlign: 'center' }}>{o.nome}</Text>
        </Toque>
      ))}
    </View>
  );
}

export function Titulo({ texto, numero }: { texto: string; numero?: number }) {
  const { palette } = useTheme();
  return <Text variant="heading" accessibilityRole="header">{texto}{numero === undefined ? null : <Text variant="body" color={palette.textMuted}>{`  ${numero}`}</Text>}</Text>;
}

export function Vazio({ arte, titulo, texto, children }: { arte: ReactNode; titulo: string; texto: string; children?: ReactNode }) {
  const { palette } = useTheme();
  return (
    <View style={styles.vazio}>
      {arte}
      <Text variant="subheading" style={{ textAlign: 'center' }}>{titulo}</Text>
      <Text variant="body" color={palette.textMuted} style={{ textAlign: 'center' }}>{texto}</Text>
      {children}
    </View>
  );
}

/** Uma linha de situação (sem PC, loja fora do ar): o que é e, embaixo, o que fazer. */
export function Situacao({ icone, titulo, texto, children }: { icone: NomeDeIcone; titulo: string; texto: string; children?: ReactNode }) {
  const { palette } = useTheme();
  return (
    <Cartao style={{ gap: 12 }}>
      <View style={styles.linha} accessible accessibilityRole="text">
        <Icone name={icone} size={24} color={palette.textMuted} />
        <View style={{ flex: 1, gap: 2 }}><Text variant="bodyStrong">{titulo}</Text><Text variant="caption">{texto}</Text></View>
      </View>
      {children}
    </Cartao>
  );
}

/** A imagem da loja; a que não chega deixa o controle no lugar. */
export function FotoDaLoja({ url, style }: { url: string | null | undefined; style: StyleProp<ViewStyle> }) {
  const { palette } = useTheme(), [falhou, setFalhou] = useState<string | null>(null);
  return (
    <View style={[{ backgroundColor: palette.surface3, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
      {url && falhou !== url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFalhou(url)} /> : <Arte nome="controle" lado={48} />}
    </View>
  );
}

/** Pôr e tirar da minha lista. */
export function Coracao({ ligado, onPress, nome }: { ligado: boolean; onPress: () => void; nome: string }) {
  const { palette } = useTheme(), colorido = useColorido();
  return (
    <Toque onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: ligado }} accessibilityLabel={ligado ? `Tirar ${nome} da minha lista` : `Pôr ${nome} na minha lista`}
      style={[styles.coracao, { backgroundColor: ligado && colorido ? '#C93B80' : palette.surface }, relevo(palette)]}>
      <Icone name="heart" size={21} color={!ligado ? palette.textMuted : colorido ? '#fff' : palette.primary} aceso={false} />
    </Toque>
  );
}

const styles = StyleSheet.create({
  quatro: { flexDirection: 'row', gap: 10 },
  quadro: { flex: 1, minHeight: 78, borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 7 },
  grande: { minHeight: 54, borderRadius: 17, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  grandeTexto: { fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  barra: { flexDirection: 'row', padding: 4, borderRadius: 17 },
  dedo: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 13, overflow: 'hidden' },
  opcao: { flex: 1, minHeight: 44, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  vazio: { alignItems: 'center', gap: 10, paddingVertical: 20, paddingHorizontal: 12 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  coracao: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
