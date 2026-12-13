import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { reduzirUI } from '../lib/motion';

/**
 * 13/12 — o planeta da logo no lugar das esferas da Ely (o dono: "muda a bolota da Ely para um
 * planeta igual o da logo, mas mantendo a interatividade"). Esfera dourada e o anel inclinado: a
 * metade de trás passa ATRÁS da esfera, a da frente na frente.
 *
 * Estados (os mesmos da esfera de antes):
 *  - dormindo: respira devagar, o anel balança e a luz passeia;
 *  - ouvindo: o halo acende com o volume dele (`nivel`);
 *  - pensando: o anel "precessa" (abre e fecha, como girando em 3D) mais rápido;
 *  - falando: o halo e o anel pulsam com a fala.
 *
 * 13/12 noite (o dono: "o tema novo está pesado" e "o planeta mexe muito pouco… uma iluminação que
 * se move, como um sol, e o disco mexendo mais"): nada de redesenhar SVG por quadro — os desenhos
 * são parados e só as TRANSFORMAÇÕES mexem (girar, achatar, mover, opacidade), que o Android faz
 * sem recalcular nada. O anel é desenhado reto e a view dele gira e achata (precessão); a luz é
 * um brilho grande dentro de um círculo recortado, andando numa órbita (o sol passando); a lua
 * (opcional) dá a volta e some atrás do planeta. `giro` (arrastar) e `energia` (digitar) vêm de fora.
 * "Reduzir movimento": parado.
 */
export type EstadoPlaneta = 'dormindo' | 'ouvindo' | 'pensando' | 'falando';

/** As cores da logo. */
export const OURO = { claro: '#f7ecd2', meio: '#dcb77a', fundo: '#ad7a30', sombra: '#6e4a1a', anel: '#f3d58f', anelNoClaro: '#b8893a' } as const;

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

export function Planeta({ tamanho, estado = 'dormindo', nivel, opacidade = 1, claro = false, ativo = true, giro, energia, lua = false }: {
  tamanho: number;
  estado?: EstadoPlaneta;
  /** 0–1: a voz dele (ouvindo) ou a da Ely (falando). Sem ele, o planeta só respira. */
  nivel?: SharedValue<number>;
  opacidade?: number;
  /** No tema claro o anel fica mais escuro, senão some no fundo creme. */
  claro?: boolean;
  /** Fora da tela: para de mexer. */
  ativo?: boolean;
  /** Graus a mais, vindos do dedo (arrastar gira o anel e leva a luz junto). */
  giro?: SharedValue<number>;
  /** 0–1: ele digitando (o anel acelera e a luz acorda). */
  energia?: SharedValue<number>;
  /** Uma luazinha dando a volta. */
  lua?: boolean;
}) {
  const t = useSharedValue(0);
  const fase = useSharedValue(0);
  const n = useSharedValue(0);
  const modo = useSharedValue(0);
  const opac = useSharedValue(opacidade);
  useEffect(() => { modo.value = estado === 'ouvindo' ? 1 : estado === 'pensando' ? 2 : estado === 'falando' ? 3 : 0; }, [estado, modo]);
  useEffect(() => { opac.value = opacidade; }, [opacidade, opac]);

  const quadro = useFrameCallback((f) => {
    const dt = Math.min(0.05, (f.timeSincePreviousFrame ?? 16) / 1000);
    if (reduzirUI.value) { n.value = 0; return; }
    const e = energia?.value ?? 0;
    t.value += dt;
    // A precessão anda mais rápido pensando ou com ele digitando.
    fase.value += dt * (modo.value === 2 ? 2.6 : 0.7) * (1 + e * 2.2);
    const alvo = modo.value === 1 || modo.value === 3 ? Math.min(1, (nivel?.value ?? 0) * 1.3) : modo.value === 2 ? 0.25 + 0.15 * Math.sin(t.value * 4) : e * 0.35;
    n.value += (alvo - n.value) * (alvo > n.value ? 0.35 : 0.08);
  });
  useEffect(() => { quadro.setActive(ativo); }, [ativo, quadro]);

  const S = tamanho, c = S / 2;
  const rEsfera = S * 0.3;
  const rx = S * 0.46, ryBase = S * 0.075;
  const anel = claro ? OURO.anelNoClaro : OURO.anel;
  const traco = Math.max(1.2, S * 0.018);
  const tamLua = Math.max(3, S * 0.045);

  // O anel: inclinação que balança ±7° (+ o dedo) e achatamento que respira (precessão).
  const estiloAnel = useAnimatedStyle(() => {
    const ang = 18 + Math.sin(t.value * 0.45) * 7 + (giro?.value ?? 0) * 0.35;
    const k = 0.95 + 0.42 * Math.sin(fase.value) + n.value * 0.25;
    return { opacity: opac.value * (0.85 + n.value * 0.15), transform: [{ rotate: `${ang}deg` }, { scaleY: Math.max(0.25, k) }] };
  });
  const estiloHalo = useAnimatedStyle(() => ({
    opacity: opac.value * Math.min(1, 0.45 + n.value * 0.55 + (energia?.value ?? 0) * 0.2),
    transform: [{ scale: 1 + n.value * 0.14 + 0.03 * Math.sin(t.value * 1.1) }],
  }));
  const estiloCorpo = useAnimatedStyle(() => ({ opacity: opac.value, transform: [{ scale: 1 + 0.018 * Math.sin(t.value * 1.2) + n.value * 0.05 }] }));
  // A luz do "sol": dá a volta pelo planeta em ~24 s (o dedo leva junto).
  const estiloLuz = useAnimatedStyle(() => {
    const a = t.value * 0.26 + ((giro?.value ?? 0) * Math.PI) / 180;
    return {
      opacity: 0.75 + 0.25 * (energia?.value ?? 0),
      transform: [{ translateX: Math.cos(a) * rEsfera * 0.75 }, { translateY: Math.sin(a) * rEsfera * 0.45 - rEsfera * 0.15 }],
    };
  });
  // A lua: órbita no plano do anel, um pouco maior; na frente na metade de baixo, atrás na de cima.
  // (Escrita duas vezes de propósito: dentro de useAnimatedStyle não se chama função de fora.)
  const luaTras = useAnimatedStyle(() => {
    const a = t.value * 0.5 + ((giro?.value ?? 0) * Math.PI) / 180;
    const inc = ((18 + Math.sin(t.value * 0.45) * 7) * Math.PI) / 180;
    const x = Math.cos(a) * rx * 1.08, y = Math.sin(a) * ryBase * 1.6;
    return {
      opacity: Math.sin(a) < 0 ? opac.value * 0.6 : 0,
      transform: [{ translateX: x * Math.cos(inc) - y * Math.sin(inc) }, { translateY: x * Math.sin(inc) + y * Math.cos(inc) }],
    };
  });
  const luaFrente = useAnimatedStyle(() => {
    const a = t.value * 0.5 + ((giro?.value ?? 0) * Math.PI) / 180;
    const inc = ((18 + Math.sin(t.value * 0.45) * 7) * Math.PI) / 180;
    const x = Math.cos(a) * rx * 1.08, y = Math.sin(a) * ryBase * 1.6;
    return {
      opacity: Math.sin(a) >= 0 ? opac.value : 0,
      transform: [{ translateX: x * Math.cos(inc) - y * Math.sin(inc) }, { translateY: x * Math.sin(inc) + y * Math.cos(inc) }],
    };
  });
  const formaLua = { left: c - tamLua / 2, top: c - tamLua / 2, width: tamLua, height: tamLua, borderRadius: tamLua / 2, backgroundColor: OURO.claro };

  // A metade do anel, reta (a view é que gira e achata).
  const meia = (tras: boolean) => `M${c - rx} ${c}A${rx} ${ryBase} 0 0 ${tras ? 1 : 0} ${c + rx} ${c}`;

  return (
    <View style={{ width: S, height: S }} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, estiloHalo]}>
        <Svg width={S} height={S}>
          <Defs>
            <RadialGradient id="haloPlaneta" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={OURO.meio} stopOpacity={0.32} />
              <Stop offset="0.6" stopColor={OURO.meio} stopOpacity={0.08} />
              <Stop offset="1" stopColor={OURO.meio} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={S * 0.42} fill="url(#haloPlaneta)" />
        </Svg>
      </Animated.View>
      {lua && <Animated.View style={[styles.solto, formaLua, luaTras]} />}
      <Animated.View style={[StyleSheet.absoluteFill, estiloAnel]}>
        <Svg width={S} height={S}><Path d={meia(true)} fill="none" stroke={anel} strokeWidth={traco} strokeLinecap="round" /></Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, estiloCorpo]}>
        {/* O corpo, mais sombreado; a luz por cima dá o lado iluminado. */}
        <Svg width={S} height={S} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="corpoPlaneta" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={OURO.meio} />
              <Stop offset="0.7" stopColor={OURO.fundo} />
              <Stop offset="1" stopColor={OURO.sombra} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={rEsfera} fill="url(#corpoPlaneta)" />
        </Svg>
        <View style={[styles.solto, { left: c - rEsfera, top: c - rEsfera, width: rEsfera * 2, height: rEsfera * 2, borderRadius: rEsfera, overflow: 'hidden' }]}>
          <Animated.View style={[styles.solto, { left: -rEsfera * 0.6, top: -rEsfera * 0.6, width: rEsfera * 3.2, height: rEsfera * 3.2 }, estiloLuz]}>
            <Svg width={rEsfera * 3.2} height={rEsfera * 3.2}>
              <Defs>
                <RadialGradient id="luzPlaneta" cx="50%" cy="50%" r="50%">
                  <Stop offset="0" stopColor={OURO.claro} stopOpacity={0.95} />
                  <Stop offset="0.35" stopColor={OURO.claro} stopOpacity={0.45} />
                  <Stop offset="0.7" stopColor={OURO.meio} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Circle cx={rEsfera * 1.6} cy={rEsfera * 1.6} r={rEsfera * 1.6} fill="url(#luzPlaneta)" />
            </Svg>
          </Animated.View>
        </View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, estiloAnel]}>
        <Svg width={S} height={S}><Path d={meia(false)} fill="none" stroke={anel} strokeWidth={traco} strokeLinecap="round" /></Svg>
      </Animated.View>
      {lua && <Animated.View style={[styles.solto, formaLua, luaFrente]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  solto: { position: 'absolute' },
});
