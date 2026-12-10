import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import * as ScreenOrientation from 'expo-screen-orientation';
import Feather from '@expo/vector-icons/Feather';
import { ORDEM_QUALIDADE, QUALIDADES } from '../../lib/previa';
import { Text } from '../ui';
import { QuadroDaPrevia } from './QuadroDaPrevia';
import type { Previa } from './usePrevia';

/**
 * 09/12 — a prévia em tela cheia (o dono: "um preview pequeno, que não dá para expandir").
 * Gira para deitado; pinça dá zoom (até 4×), arrastar anda com o zoom, dois toques voltam ao
 * normal. A barra de cima some depois de 3 s e volta com um toque.
 */
export function PreviaTelaCheia({ previa, visivel, aoFechar, aoPrint }: {
  previa: Previa;
  visivel: boolean;
  aoFechar: () => void;
  aoPrint: () => void;
}) {
  const [barra, setBarra] = useState(true);

  useEffect(() => {
    if (!visivel) return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    return () => { ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {}); };
  }, [visivel]);

  useEffect(() => {
    if (!visivel || !barra) return;
    const t = setTimeout(() => setBarra(false), 3000);
    return () => clearTimeout(t);
  }, [visivel, barra]);

  const escala = useSharedValue(1), base = useSharedValue(1);
  const x = useSharedValue(0), y = useSharedValue(0), x0 = useSharedValue(0), y0 = useSharedValue(0);

  useEffect(() => { if (!visivel) { escala.value = 1; base.value = 1; x.value = 0; y.value = 0; } }, [visivel, escala, base, x, y]);

  const pinca = Gesture.Pinch()
    .onStart(() => { base.value = escala.value; })
    .onUpdate((e) => { escala.value = Math.min(4, Math.max(1, base.value * e.scale)); })
    .onEnd(() => { if (escala.value <= 1.02) { escala.value = withTiming(1); x.value = withTiming(0); y.value = withTiming(0); } });
  const arrastar = Gesture.Pan().minPointers(1).maxPointers(2)
    .onStart(() => { x0.value = x.value; y0.value = y.value; })
    .onUpdate((e) => {
      if (escala.value <= 1) return;
      x.value = x0.value + e.translationX / escala.value;
      y.value = y0.value + e.translationY / escala.value;
    });
  const doisToques = Gesture.Tap().numberOfTaps(2)
    .onEnd(() => { escala.value = withTiming(1); x.value = withTiming(0); y.value = withTiming(0); });
  const umToque = Gesture.Tap().numberOfTaps(1)
    .onEnd(() => { runOnJS(setBarra)(true); runOnJS(previa.tocou)(); });
  const gestos = Gesture.Simultaneous(pinca, arrastar, Gesture.Exclusive(doisToques, umToque));

  const estilo = useAnimatedStyle(() => ({
    transform: [{ scale: escala.value }, { translateX: x.value }, { translateY: y.value }],
  }));

  const q = QUALIDADES[previa.qualidade];
  const proxima = ORDEM_QUALIDADE[(ORDEM_QUALIDADE.indexOf(previa.qualidade) + 1) % ORDEM_QUALIDADE.length];

  return (
    <Modal visible={visivel} onRequestClose={aoFechar} animationType="fade" supportedOrientations={['landscape', 'portrait']} statusBarTranslucent>
      <GestureHandlerRootView style={styles.raiz}>
        <GestureDetector gesture={gestos}>
          <Animated.View style={[styles.raiz, estilo]}>
            <QuadroDaPrevia previa={previa} encher />
          </Animated.View>
        </GestureDetector>
        {barra && (
          <View style={styles.barra}>
            <Botao icone={previa.pausada ? 'play' : 'pause'} rotulo={previa.pausada ? 'Iniciar prévia' : 'Pausar prévia'}
              aoTocar={() => { previa.pausada ? previa.iniciar() : previa.pausar(); setBarra(true); }} />
            <Botao icone="sliders" rotulo={q.rotulo} aoTocar={() => { previa.mudarQualidade(proxima); setBarra(true); }} />
            <Botao icone="camera" rotulo="Print" aoTocar={aoPrint} />
            <View style={{ flex: 1 }} />
            <Botao icone="minimize-2" rotulo="Fechar" aoTocar={aoFechar} />
          </View>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}

function Botao({ icone, rotulo, aoTocar }: { icone: keyof typeof Feather.glyphMap; rotulo: string; aoTocar: () => void }) {
  return (
    <Pressable onPress={aoTocar} accessibilityRole="button" accessibilityLabel={rotulo} hitSlop={6}
      style={({ pressed }) => [styles.botao, { opacity: pressed ? 0.75 : 1 }]}>
      <Feather name={icone} size={14} color="#fff" />
      <Text variant="caption" color="#fff">{rotulo}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: '#000' },
  barra: { position: 'absolute', top: 12, left: 16, right: 16, flexDirection: 'row', gap: 8, alignItems: 'center' },
  botao: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.25)',
  },
});
