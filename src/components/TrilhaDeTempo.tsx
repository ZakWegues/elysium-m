import { useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { haptica } from '../lib/haptica';
import { fracaoDoDedo, minutos, msDoDedo } from '../lib/tempoDaFaixa';

const PULO = 15_000;

/**
 * 23/12 — a barra da música que dá para arrastar ou tocar em qualquer ponto. Quem usa desenha a
 * barra (`children` recebe a fração a mostrar e se o dedo está nela); aqui mora só o gesto.
 *
 * Só o movimento para o lado pega: rolar a tela por cima não muda a música, e segurar parado
 * continua arrumando a grade da Início. O toque não passa para o cartão que está atrás.
 */
export function TrilhaDeTempo({ foi, durMs, onIr, onProva, style, children }: {
  foi: number; durMs: number; onIr: (ms: number) => void;
  /** O tempo debaixo do dedo enquanto arrasta; nulo ao soltar. */
  onProva?: (ms: number | null) => void;
  style?: StyleProp<ViewStyle>; children: (foi: number, segurando: boolean) => ReactNode;
}) {
  const [largura, setLargura] = useState(0);
  const [dedo, setDedo] = useState<number | null>(null);
  const provar = (f: number | null) => { setDedo(f); onProva?.(f === null ? null : msDoDedo(f, durMs)); };
  const ir = (f: number) => { haptica.leve(); onIr(msDoDedo(f, durMs)); };

  const arrastar = Gesture.Pan().runOnJS(true).activeOffsetX([-3, 3]).failOffsetY([-14, 14])
    .onStart((e) => { haptica.tique(); provar(fracaoDoDedo(e.x, largura)); })
    .onUpdate((e) => provar(fracaoDoDedo(e.x, largura)))
    .onEnd((e) => ir(fracaoDoDedo(e.x, largura)))
    .onFinalize(() => provar(null));
  const tocar = Gesture.Tap().runOnJS(true).maxDuration(280).onEnd((e, ok) => { if (ok) ir(fracaoDoDedo(e.x, largura)); });

  const agora = foi * durMs;
  return (
    <GestureDetector gesture={Gesture.Exclusive(arrastar, tocar)}>
      <View style={style} onLayout={(e) => setLargura(e.nativeEvent.layout.width)} onStartShouldSetResponder={() => true}
        accessible accessibilityRole="adjustable" accessibilityLabel="Tempo da música" accessibilityValue={{ text: `${minutos(agora)} de ${minutos(durMs)}` }}
        accessibilityActions={[{ name: 'increment', label: 'Avançar 15 segundos' }, { name: 'decrement', label: 'Voltar 15 segundos' }]}
        onAccessibilityAction={(e) => onIr(msDoDedo((agora + (e.nativeEvent.actionName === 'increment' ? PULO : -PULO)) / durMs, durMs))}>
        {children(dedo ?? foi, dedo !== null)}
      </View>
    </GestureDetector>
  );
}
