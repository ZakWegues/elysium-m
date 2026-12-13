import { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Text } from './ui';
import Animated, { FadeIn, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useFala } from '../lib/falar';
import { useTheme } from '../theme';
import { envelopeDoTrecho, estadoDaBolota, nivelDaBolota, palavrasDoTrecho, useFaseDaBolota } from '../lib/bolota';
import { useAbaAtiva } from './AbaViva';
import { Planeta } from './Planeta';

/**
 * O planeta no fundo do Chat. Era a esfera 3D de pontos (fase 21); 13/12 (o dono: "muda a bolota
 * da Ely para um planeta igual o da logo") virou o planeta da logo, que reage do mesmo jeito: ouve
 * com o volume dele, pensa com o anel girando e fala com a voz dela. Com o chat vazio fica no
 * meio, com a saudação embaixo; com conversa, menor e apagado atrás do texto.
 */
/** A caixa do planeta no Chat e os textos de boas-vindas. */
export function Esfera3D({ vazio, titulo, dica, giro, energia, aoPosicionar }: {
  vazio: boolean; titulo?: string; dica?: string;
  /** 13/12 noite: o dedo girando o planeta e ele digitando (ChatScreen). */
  giro?: SharedValue<number>; energia?: SharedValue<number>;
  /** Onde o planeta está (para o Chat pôr a área de arrastar por cima da lista). */
  aoPosicionar?: (r: { top: number; left: number; tamanho: number }) => void;
}) {
  const [caixa, setCaixa] = useState({ w: 0, h: 0 });
  const { palette } = useTheme();
  const tamanho = Math.max(1, Math.min(caixa.w, caixa.h) * (vazio ? 0.62 : 0.7));
  const aoMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== caixa.w || height !== caixa.h) setCaixa({ w: width, h: height });
  };
  // Vazio: um pouco acima do meio (o campo de texto ocupa o rodapé). Com conversa: no meio.
  const topo = caixa.h * (vazio ? 0.4 : 0.5) - tamanho / 2;
  const esquerda = (caixa.w - tamanho) / 2;
  useEffect(() => { if (caixa.h > 0) aoPosicionar?.({ top: topo, left: esquerda, tamanho }); }, [topo, esquerda, tamanho, caixa.h, aoPosicionar]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.caixa]} onLayout={aoMedir}>
      {caixa.h > 0 && (
        <View style={{ position: 'absolute', top: topo, left: esquerda, width: tamanho, height: tamanho }}>
          <PlanetaDoChat vazio={vazio} tamanho={tamanho} giro={giro} energia={energia} />
        </View>
      )}
      {caixa.h > 0 && vazio && titulo ? (
        <Animated.View entering={FadeIn.duration(500)} style={{ position: 'absolute', left: 24, right: 24, top: topo + tamanho * 0.9, alignItems: 'center', gap: 6 }}>
          {/* 13/12: no Básico a saudação é serifada, como o "Vamos matutar" do Claude. */}
          <Text variant="heading" style={[{ textAlign: 'center' }, palette.familia === 'dark' && { fontFamily: 'serif', fontWeight: '400', fontSize: 30 }]}>{titulo}</Text>
          {dica ? <Text variant="caption" color={palette.textMuted} style={{ textAlign: 'center' }}>{dica}</Text> : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

function PlanetaDoChat({ vazio, tamanho, giro, energia }: { vazio: boolean; tamanho: number; giro?: SharedValue<number>; energia?: SharedValue<number> }) {
  const fala = useFala();
  const fase = useFaseDaBolota();
  const estado = estadoDaBolota(fase, fala.falando);
  const { palette } = useTheme();
  const ativa = useAbaAtiva();
  // O nível que o planeta segue: o volume dele (ouvindo) ou o envelope da fala dela (falando).
  const nivel = useSharedValue(0);
  useEffect(() => {
    if (estado !== 'ouvindo') return;
    const id = setInterval(() => { nivel.value = nivelDaBolota.value; }, 50);
    return () => { clearInterval(id); nivel.value = 0; };
  }, [estado, nivel]);
  useEffect(() => {
    if (!fala.falando || fala.pausada || !fala.trecho || !ativa) return;
    const { palavras, durMs } = palavrasDoTrecho(fala.trecho);
    const env = envelopeDoTrecho(palavras, durMs, 50);
    let i = 0;
    const id = setInterval(() => { nivel.value = env[i % env.length] ?? 0; i++; }, 50);
    return () => { clearInterval(id); nivel.value = withTiming(0, { duration: 200 }); };
  }, [fala.falando, fala.pausada, fala.trecho, ativa, nivel]);
  return (
    <Planeta tamanho={tamanho} estado={estado === 'dormindo' ? 'dormindo' : estado} nivel={nivel}
      opacidade={vazio ? 1 : 0.14} claro={palette.claro} ativo={ativa} giro={giro} energia={energia} lua />
  );
}

const styles = StyleSheet.create({
  caixa: { zIndex: 0 },
});
