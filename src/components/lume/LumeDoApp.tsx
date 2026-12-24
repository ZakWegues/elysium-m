import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated as RNAnimated, BackHandler, Keyboard, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptica } from '../../lib/haptica';
import { mudarLume, useAjusteDoLume } from '../../lib/lume';
import { lugarPadrao, naBorda, TAM } from '../../lib/lumeRegras';
import type { Pairing } from '../../lib/pairing';
import { Text } from '../ui';
import { Controles, Redondo } from './Controles';
import { Ceu, Selo, usePeleDoLume } from './pecas';
import { TelaDoLume } from './TelaDoLume';
import { useConversaDoLume } from './useConversaDoLume';

/**
 * O Lume no celular (24/12), no lugar das bolotas: um botão na borda, por cima das abas.
 *  - tocar abre a cápsula já ouvindo; segurar abre para escrever; arrastar muda de lugar;
 *  - na cápsula: o que ele faz no PC, Sim/Não, correção no meio e Parar; abrir mostra a tela do PC.
 */
export function LumeDoApp({ pairing, visivel }: { pairing: Pairing; visivel: boolean }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pele = usePeleDoLume();
  const { ligado, pos: guardado } = useAjusteDoLume();
  const [modo, setModo] = useState<'botao' | 'voz' | 'texto' | 'tela'>('botao');
  const aberto = modo !== 'botao' && visivel;
  const c = useConversaDoLume(pairing, aberto);
  const [teclado, setTeclado] = useState(0);

  const lugar = naBorda(guardado ?? lugarPadrao(width, height), width, height);
  const pos = useRef(new RNAnimated.ValueXY(lugar)).current;
  const ultimo = useRef(lugar);
  useEffect(() => {
    if (ultimo.current.x === lugar.x && ultimo.current.y === lugar.y) return;
    ultimo.current = lugar;
    pos.setValue(lugar);
  }, [lugar.x, lugar.y]); // eslint-disable-line react-hooks/exhaustive-deps

  const pan = useMemo(() => {
    const soltar = (dx: number, dy: number) => {
      const alvo = naBorda({ x: ultimo.current.x + dx, y: ultimo.current.y + dy }, width, height);
      ultimo.current = alvo;
      RNAnimated.spring(pos, { toValue: alvo, useNativeDriver: false, friction: 7 }).start();
      mudarLume({ pos: alvo });
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.hypot(g.dx, g.dy) > 6,
      onPanResponderGrant: () => pos.stopAnimation(),
      onPanResponderMove: (_e, g) => pos.setValue({ x: ultimo.current.x + g.dx, y: ultimo.current.y + g.dy }),
      onPanResponderRelease: (_e, g) => soltar(g.dx, g.dy),
      onPanResponderTerminate: (_e, g) => soltar(g.dx, g.dy),
    });
  }, [pos, width, height]);

  const fechar = () => { Keyboard.dismiss(); setModo('botao'); };
  useEffect(() => {
    if (!aberto || modo === 'tela') return;
    const volta = BackHandler.addEventListener('hardwareBackPress', () => { fechar(); return true; });
    const sobe = Keyboard.addListener('keyboardDidShow', (e) => setTeclado(e.endCoordinates.height)), desce = Keyboard.addListener('keyboardDidHide', () => setTeclado(0));
    return () => { volta.remove(); sobe.remove(); desce.remove(); setTeclado(0); };
  }, [aberto, modo]);
  useEffect(() => { if (modo === 'voz' && c.fase === 'parada' && !c.trabalhando && !c.falas.length) c.microfone(); }, [modo]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!visivel || !ligado) return null;
  if (modo === 'tela') return <TelaDoLume pairing={pairing} c={c} pele={pele} onRecolher={() => setModo('texto')} onFechar={fechar} />;
  if (modo === 'botao') {
    return (
      <RNAnimated.View style={[styles.camada, { transform: pos.getTranslateTransform() }]} {...pan.panHandlers}>
        <Pressable onPress={() => { void haptica.leve(); c.limpar(); setModo('voz'); }} onLongPress={() => { void haptica.medio(); c.limpar(); setModo('texto'); }} delayLongPress={350}
          accessibilityRole="button" accessibilityLabel="Lume. Toque para falar, segure para escrever" style={({ pressed }) => [styles.sombra, { transform: [{ scale: pressed ? 0.93 : 1 }] }]}>
          <Selo tamanho={TAM} pele={pele} ativo={c.trabalhando} />
        </Pressable>
      </RNAnimated.View>
    );
  }
  const ultimaFala = c.falas[c.falas.length - 1];
  return (
    <Animated.View entering={SlideInDown.duration(240).reduceMotion(ReduceMotion.System)} exiting={FadeOut.duration(120)}
      style={[styles.capsula, { bottom: teclado ? teclado + 10 : insets.bottom + 92, borderColor: pele.borda }]}>
      <Ceu pele={pele} />
      <View style={styles.topo}>
        <Selo tamanho={38} pele={pele} ativo={c.trabalhando || c.fase !== 'parada'} />
        <Text variant="subheading" color={pele.texto} style={{ flex: 1 }}>Lume</Text>
        <Redondo icone="maximize-2" rotulo="Abrir com a tela do PC" pele={pele} tamanho={38} onPress={() => { Keyboard.dismiss(); setModo('tela'); }} />
        <Redondo icone="x" rotulo="Fechar" pele={pele} tamanho={38} onPress={fechar} />
      </View>
      {c.linha ? <Animated.View key={c.linha} entering={FadeIn.duration(140)}><Text color={pele.texto} numberOfLines={3} style={{ fontWeight: '600' }}>{c.linha}</Text></Animated.View> : null}
      {ultimaFala && !c.trabalhando ? (
        <ScrollView style={{ maxHeight: 150 }} keyboardShouldPersistTaps="handled">
          <Text color={ultimaFala.de === 'eu' ? pele.fraco : pele.texto} selectable>{ultimaFala.texto}</Text>
        </ScrollView>
      ) : null}
      <Controles c={c} pele={pele} focar={modo === 'texto'} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  camada: { position: 'absolute', left: 0, top: 0, zIndex: 40 },
  sombra: { borderRadius: TAM / 2, elevation: 6, backgroundColor: 'transparent' },
  capsula: { position: 'absolute', left: 12, right: 12, zIndex: 41, borderRadius: 28, borderWidth: 1, padding: 14, gap: 12, overflow: 'hidden', elevation: 14 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
