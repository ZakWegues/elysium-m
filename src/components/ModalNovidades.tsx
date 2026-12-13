import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { Easing, FadeIn, FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Text } from './ui';
import { Planeta, OURO } from './Planeta';
import { lerNotas, type Novidade } from '../lib/novidades';
import { haptica } from '../lib/haptica';

/**
 * 13/12 — o pop-up da versão nova (o dono: "quando a atualização vier, deve aparecer num pop-up na
 * tela, de preferência com uma animação… quase como se eu fosse obrigado a ter certeza do que veio,
 * mostrando em tópicos certinhos cada coisa nova, o que mudou").
 *
 * No topo, a animação em código: o planeta nasce, solta poeira dourada e o número da versão sobe.
 * Embaixo, os tópicos do celular e do PC (lib/novidades.ts). "Entendi" só libera depois de rolar
 * até o fim; "Ver depois" fecha e ele volta na próxima abertura.
 */
const GRAOS = 16;

function Grao({ i, p }: { i: number; p: SharedValue<number> }) {
  const ang = (i / GRAOS) * Math.PI * 2 + (i % 3) * 0.2;
  const longe = 70 + (i % 4) * 14;
  const tam = 3 + (i % 3);
  const estilo = useAnimatedStyle(() => ({
    opacity: p.value < 0.05 ? 0 : 1 - p.value,
    transform: [{ translateX: Math.cos(ang) * longe * p.value }, { translateY: Math.sin(ang) * longe * p.value }],
  }));
  return <Animated.View style={[styles.grao, { width: tam, height: tam, borderRadius: tam / 2, backgroundColor: i % 2 ? OURO.anel : OURO.meio }, estilo]} />;
}

export function ModalNovidades({ lista, aoEntender, aoAdiar }: { lista: Novidade[]; aoEntender: () => void; aoAdiar: () => void }) {
  const { palette, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [alturaVista, setAlturaVista] = useState(0);
  const [alturaConteudo, setAlturaConteudo] = useState(0);
  const [rolou, setRolou] = useState(false);
  const lido = rolou || (alturaVista > 0 && alturaConteudo > 0 && alturaConteudo <= alturaVista + 8);
  const blocos = useMemo(() => lista.map((n) => ({ ...n, secoes: lerNotas(n.notas) })).filter((b) => b.secoes.length), [lista]);

  const poeira = useSharedValue(0);
  const numero = useSharedValue(0);
  useEffect(() => {
    poeira.value = withDelay(450, withTiming(1, { duration: 1300, easing: Easing.out(Easing.cubic) }));
    numero.value = withDelay(350, withTiming(1, { duration: 700, easing: Easing.out(Easing.back(1.4)) }));
    haptica.medio();
  }, [poeira, numero]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { aoAdiar(); return true; });
    return () => sub.remove();
  }, [aoAdiar]);
  const estiloNumero = useAnimatedStyle(() => ({ opacity: numero.value, transform: [{ translateY: (1 - numero.value) * 18 }] }));

  if (!blocos.length) return null;
  const titulo = blocos.length > 1 ? 'Tudo novo' : blocos[0].de === 'pc' ? 'O PC atualizou' : 'O ELYSIUM atualizou';
  const versoes = blocos.map((b) => `${b.de === 'pc' ? 'PC' : 'Celular'} ${b.versao}`).join(' · ');

  return (
    <Animated.View entering={FadeIn.duration(220).reduceMotion(ReduceMotion.System)} style={[StyleSheet.absoluteFill, styles.veu, { backgroundColor: palette.glassBackdrop }]}>
      <Animated.View
        entering={FadeInDown.withInitialValues({ transform: [{ translateY: 40 }] }).springify().damping(18).reduceMotion(ReduceMotion.System)}
        style={[styles.cartao, {
          backgroundColor: palette.glassPanel, borderColor: palette.border, borderRadius: tokens.radii['2xl'],
          marginTop: insets.top + 24, marginBottom: insets.bottom + 16, maxHeight: height - insets.top - insets.bottom - 40,
        }]}
      >
        <View style={styles.topo}>
          <View style={styles.palco}>
            {Array.from({ length: GRAOS }, (_, i) => <Grao key={i} i={i} p={poeira} />)}
            <Animated.View entering={FadeIn.duration(500).reduceMotion(ReduceMotion.System)}>
              <Planeta tamanho={112} estado="falando" claro={palette.claro} />
            </Animated.View>
          </View>
          <Animated.View style={[{ alignItems: 'center', gap: 2 }, estiloNumero]}>
            <Text variant="heading" style={palette.familia === 'dark' ? { fontFamily: 'serif', fontWeight: '400', fontSize: 28 } : undefined}>{titulo}</Text>
            <Text variant="caption" color={palette.primary} style={{ letterSpacing: 1 }}>{versoes}</Text>
          </Animated.View>
        </View>

        <ScrollView
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 8, gap: 18 }}
          onLayout={(e) => setAlturaVista(e.nativeEvent.layout.height)}
          onContentSizeChange={(_, h) => setAlturaConteudo(h)}
          scrollEventThrottle={100}
          onScroll={(e) => {
            const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
            if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 24) setRolou(true);
          }}
        >
          {blocos.map((b) => (
            <View key={`${b.de}-${b.versao}`} style={{ gap: 12 }}>
              {blocos.length > 1 && (
                <View style={styles.linha}>
                  <Feather name={b.de === 'pc' ? 'monitor' : 'smartphone'} size={14} color={palette.textMuted} />
                  <Text variant="label" color={palette.textMuted}>{b.de === 'pc' ? 'No PC' : 'No celular'} · {b.versao}</Text>
                </View>
              )}
              {b.secoes.map((s) => (
                <View key={s.titulo} style={{ gap: 8 }}>
                  <Text variant="label" color={palette.textMuted} style={styles.secao}>{s.titulo.toUpperCase()}</Text>
                  {s.itens.map((it, k) => (
                    <Animated.View key={k} entering={FadeInDown.delay(500 + k * 70).duration(320).reduceMotion(ReduceMotion.System)}
                      style={[styles.item, { backgroundColor: palette.surface3, borderRadius: tokens.radii.lg }]}>
                      <View style={[styles.icone, { backgroundColor: palette.primarySoft }]}>
                        <Feather name={it.icone as keyof typeof Feather.glyphMap} size={16} color={palette.primary} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        {it.titulo ? <Text variant="label">{it.titulo}</Text> : null}
                        <Text variant="caption" color={it.titulo ? palette.textMuted : palette.text}>{it.texto}</Text>
                      </View>
                    </Animated.View>
                  ))}
                </View>
              ))}
            </View>
          ))}
        </ScrollView>

        <View style={styles.rodape}>
          <Pressable
            onPress={() => { if (!lido) return; haptica.leve(); aoEntender(); }}
            accessibilityRole="button" accessibilityState={{ disabled: !lido }} accessibilityLabel="Entendi"
            style={({ pressed }) => [styles.botao, { backgroundColor: lido ? palette.botaoForte : palette.surface3, borderRadius: tokens.radii.full, opacity: pressed ? 0.85 : 1 }]}
          >
            <Text variant="label" color={lido ? palette.onBotaoForte : palette.textMuted}>{lido ? 'Entendi' : 'Role até o fim para confirmar'}</Text>
          </Pressable>
          <Pressable onPress={aoAdiar} hitSlop={10} accessibilityRole="button">
            <Text variant="caption" color={palette.textMuted}>Ver depois</Text>
          </Pressable>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  veu: { zIndex: 60, paddingHorizontal: 16, justifyContent: 'center' },
  cartao: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  topo: { alignItems: 'center', paddingTop: 18, paddingBottom: 14, gap: 4 },
  palco: { width: 150, height: 130, alignItems: 'center', justifyContent: 'center' },
  grao: { position: 'absolute' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  secao: { fontSize: 11.5, letterSpacing: 1.2 },
  item: { flexDirection: 'row', gap: 12, padding: 12, alignItems: 'flex-start' },
  icone: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rodape: { padding: 16, gap: 12, alignItems: 'center' },
  botao: { alignSelf: 'stretch', paddingVertical: 14, alignItems: 'center' },
});
