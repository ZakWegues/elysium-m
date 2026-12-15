import { useState } from 'react';
import { Image, LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

/**
 * 14/12 — a tela do PC ao vivo na faixa do trackpad. Dois <Image> empilhados: o quadro novo
 * carrega no de trás e só troca quando terminou de decodificar (sem piscar preto); `fadeDuration`
 * 0 tira o esmaecer de 300 ms do Android. O cursor é desenhado por cima, nas coordenadas 0–1 que o
 * trackpad mantém (previstas pelo dedo na hora e corrigidas pelo PC).
 */

/** O retângulo da imagem dentro da caixa (resizeMode contain). Pura. */
export function retanguloContain(caixa: { w: number; h: number }, img: { w: number; h: number }): { x: number; y: number; w: number; h: number } {
  if (!caixa.w || !caixa.h || !img.w || !img.h) return { x: 0, y: 0, w: caixa.w, h: caixa.h };
  const escala = Math.min(caixa.w / img.w, caixa.h / img.h);
  const w = img.w * escala, h = img.h * escala;
  return { x: (caixa.w - w) / 2, y: (caixa.h - h) / 2, w, h };
}

export function QuadroAoVivo({ uri, w, h, cx, cy }: { uri: string; w: number; h: number; cx: SharedValue<number>; cy: SharedValue<number> }) {
  const [bufs, setBufs] = useState<[string, string]>([uri, uri]);
  const [ativo, setAtivo] = useState(0);
  const [caixa, setCaixa] = useState({ w: 0, h: 0 });
  // Quadro novo vai para o buffer de trás.
  const tras = 1 - ativo;
  if (uri !== bufs[ativo] && uri !== bufs[tras]) {
    const n: [string, string] = [...bufs];
    n[tras] = uri;
    setBufs(n);
  }
  const r = retanguloContain(caixa, { w, h });
  const cursor = useAnimatedStyle(() => ({ transform: [{ translateX: r.x + cx.value * r.w - 2 }, { translateY: r.y + cy.value * r.h - 1 }] }));
  const aoMedir = (e: LayoutChangeEvent) => setCaixa({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  return (
    <View onLayout={aoMedir} style={{ flex: 1, backgroundColor: '#000', overflow: 'hidden' }}>
      {[0, 1].map((i) => (
        <Image key={i} source={{ uri: bufs[i] }} fadeDuration={0} resizeMode="contain"
          onLoad={() => { if (i !== ativo && bufs[i] === uri) setAtivo(i); }}
          style={[StyleSheet.absoluteFill, { opacity: i === ativo ? 1 : 0 }]} />
      ))}
      {/* A seta do mouse (o quadro já traz o cursor do Windows; esta anda antes dele chegar). */}
      <Animated.View pointerEvents="none" style={[styles.cursor, cursor]}>
        <View style={styles.seta} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  cursor: { position: 'absolute', left: 0, top: 0, width: 14, height: 14 },
  seta: {
    width: 0, height: 0, borderLeftWidth: 0, borderRightWidth: 9, borderTopWidth: 14, borderRightColor: 'transparent',
    borderTopColor: '#FFFFFF', transform: [{ rotate: '-20deg' }],
    shadowColor: '#000', shadowOpacity: 0.8, shadowRadius: 2, shadowOffset: { width: 0, height: 0 }, elevation: 3,
  },
});
