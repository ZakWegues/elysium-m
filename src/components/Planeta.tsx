import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { reduzirUI } from '../lib/motion';

/**
 * 13/12 — o planeta da logo no lugar das esferas da Ely (o dono: "muda a bolota da Ely para um
 * planeta igual o da logo, mas mantendo a interatividade"). Esfera dourada com luz no alto à
 * esquerda e o anel inclinado: a metade de trás passa ATRÁS da esfera, a da frente na frente.
 *
 * Estados (os mesmos da esfera de antes):
 *  - dormindo: respira devagar e o anel balança de leve;
 *  - ouvindo: o halo acende com o volume dele (`nivel`);
 *  - pensando: o anel "precessa" (abre e fecha, como girando em 3D) mais rápido;
 *  - falando: o halo e o anel pulsam com a fala.
 * Tudo num worklet (thread de UI), dois Paths e três círculos — barato. "Reduzir movimento": parado.
 */
export type EstadoPlaneta = 'dormindo' | 'ouvindo' | 'pensando' | 'falando';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** As cores da logo. */
export const OURO = { claro: '#f7ecd2', meio: '#dcb77a', fundo: '#ad7a30', anel: '#f3d58f', anelNoClaro: '#b8893a' } as const;

/** Metade de uma elipse centrada em (c,c), girada `ang` graus. `tras` = a metade de cima (atrás). Pura. */
export function meiaElipse(c: number, rx: number, ry: number, ang: number, tras: boolean): string {
  'worklet';
  const a = (ang * Math.PI) / 180;
  const cos = Math.cos(a), sin = Math.sin(a);
  const x1 = c - rx * cos, y1 = c - rx * sin;
  const x2 = c + rx * cos, y2 = c + rx * sin;
  const r = (v: number) => Math.round(v * 10) / 10;
  return `M${r(x1)} ${r(y1)}A${r(rx)} ${r(Math.max(0.5, ry))} ${r(ang)} 0 ${tras ? 1 : 0} ${r(x2)} ${r(y2)}`;
}

export function Planeta({ tamanho, estado = 'dormindo', nivel, opacidade = 1, claro = false, ativo = true }: {
  tamanho: number;
  estado?: EstadoPlaneta;
  /** 0–1: a voz dele (ouvindo) ou a da Ely (falando). Sem ele, o planeta só respira. */
  nivel?: SharedValue<number>;
  opacidade?: number;
  /** No tema claro o anel fica mais escuro, senão some no fundo creme. */
  claro?: boolean;
  /** Fora da tela: para de redesenhar. */
  ativo?: boolean;
}) {
  const t = useSharedValue(0);
  const n = useSharedValue(0);
  const modo = useSharedValue(0);
  const opac = useSharedValue(opacidade);
  useEffect(() => { modo.value = estado === 'ouvindo' ? 1 : estado === 'pensando' ? 2 : estado === 'falando' ? 3 : 0; }, [estado, modo]);
  useEffect(() => { opac.value = opacidade; }, [opacidade, opac]);

  const quadro = useFrameCallback((f) => {
    const dt = Math.min(0.05, (f.timeSincePreviousFrame ?? 16) / 1000);
    if (reduzirUI.value) { n.value = 0; return; }
    t.value += dt;
    const alvo = modo.value === 1 || modo.value === 3 ? Math.min(1, (nivel?.value ?? 0) * 1.3) : modo.value === 2 ? 0.25 + 0.15 * Math.sin(t.value * 4) : 0;
    n.value += (alvo - n.value) * (alvo > n.value ? 0.35 : 0.08);
  });
  useEffect(() => { quadro.setActive(ativo); }, [ativo, quadro]);

  const S = tamanho, c = S / 2;
  // As proporções da logo: esfera r 0,3; anel 1,53× o raio, fino, inclinado ~18°.
  const rEsfera = S * 0.3;
  const anelProps = (tras: boolean) => () => {
    'worklet';
    const rapido = modo.value === 2 ? 2.6 : 0.5;
    const ang = 18 + Math.sin(t.value * 0.35) * 2.5;
    const ry = S * (0.065 + 0.02 * Math.sin(t.value * rapido) + n.value * 0.015);
    return { d: meiaElipse(c, S * 0.46, ry, ang, tras), strokeOpacity: opac.value * (0.85 + n.value * 0.15) };
  };
  const tras = useAnimatedProps(anelProps(true));
  const frente = useAnimatedProps(anelProps(false));
  const halo = useAnimatedProps(() => ({ r: S * 0.42 * (1 + n.value * 0.14), opacity: opac.value * (0.45 + n.value * 0.55) }));
  const corpo = useAnimatedStyle(() => ({ opacity: opac.value, transform: [{ scale: 1 + 0.018 * Math.sin(t.value * 1.2) + n.value * 0.05 }] }));

  const anel = claro ? OURO.anelNoClaro : OURO.anel;
  const traco = Math.max(1.2, S * 0.018);
  return (
    <View style={{ width: S, height: S }} pointerEvents="none">
      <Svg width={S} height={S} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="haloPlaneta" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={OURO.meio} stopOpacity={0.32} />
            <Stop offset="0.6" stopColor={OURO.meio} stopOpacity={0.08} />
            <Stop offset="1" stopColor={OURO.meio} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <AnimatedCircle cx={c} cy={c} fill="url(#haloPlaneta)" animatedProps={halo} />
        <AnimatedPath fill="none" stroke={anel} strokeWidth={traco} strokeLinecap="round" animatedProps={tras} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, corpo]}>
        <Svg width={S} height={S}>
          <Defs>
            <RadialGradient id="corpoPlaneta" cx="38%" cy="32%" r="72%">
              <Stop offset="0" stopColor={OURO.claro} />
              <Stop offset="0.45" stopColor={OURO.meio} />
              <Stop offset="1" stopColor={OURO.fundo} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={rEsfera} fill="url(#corpoPlaneta)" />
        </Svg>
      </Animated.View>
      <Svg width={S} height={S} style={StyleSheet.absoluteFill}>
        <AnimatedPath fill="none" stroke={anel} strokeWidth={traco} strokeLinecap="round" animatedProps={frente} />
      </Svg>
    </View>
  );
}
