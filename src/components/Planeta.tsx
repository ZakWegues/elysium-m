import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { reduzirUI } from '../lib/motion';
import { HALO, INCLINACAO, LUZ, MANCHAS, RAIO_DO_ANEL, RAIO_DO_CORPO, SOMBRA, VOLTA_DAS_MANCHAS, planetaArte } from '../lib/planetaArte';

/**
 * O planeta da Ely. 23/12: o MESMO do ícone (faixas, sombra e anel largo de metal), em camadas; até
 * aqui era uma bola lisa com um fio em volta, e na abertura os dois apareciam em seguida.
 *
 * Estados:
 *  - dormindo: respira devagar, as nuvens correm pelo corpo, o anel balança e a luz passeia;
 *  - ouvindo: o halo acende com o volume dele (`nivel`);
 *  - pensando: o anel "precessa" (abre e fecha, como girando em 3D) mais rápido;
 *  - falando: o halo e o anel pulsam com a fala.
 *
 * Nada de redesenhar SVG por quadro (13/12: "o tema novo está pesado"): os desenhos são parados e só
 * as TRANSFORMAÇÕES mexem. `giro` (arrastar) e `energia` (digitar) vêm de fora; `volta` e `brilho`
 * são da abertura. "Reduzir movimento": parado.
 */
export type EstadoPlaneta = 'dormindo' | 'ouvindo' | 'pensando' | 'falando';

/** O ouro da marca, para quem combina com o planeta (as faíscas das novidades). */
export const OURO = { claro: '#f7ecd2', meio: '#dcb77a', anel: '#f3d58f' } as const;

export function Planeta({ tamanho, estado = 'dormindo', nivel, opacidade = 1, claro = false, ativo = true, giro, energia, volta, brilho, lua = false }: {
  tamanho: number;
  estado?: EstadoPlaneta;
  /** 0–1: a voz dele (ouvindo) ou a da Ely (falando). Sem ele, o planeta só respira. */
  nivel?: SharedValue<number>;
  opacidade?: number;
  /** No tema claro o anel fica mais escuro, senão some no fundo creme. */
  claro?: boolean;
  /** Fora da tela: para de mexer. */
  ativo?: boolean;
  /** Graus a mais, vindos do dedo (arrastar gira o anel, corre as nuvens e leva a luz junto). */
  giro?: SharedValue<number>;
  /** 0–1: ele digitando (o anel acelera e a luz acorda). */
  energia?: SharedValue<number>;
  /** Graus somados direto ao anel (a volta que ele dá na abertura). */
  volta?: SharedValue<number>;
  /** 0–1: o risco de luz atravessando o corpo. */
  brilho?: SharedValue<number>;
  /** Uma luazinha dando a volta. */
  lua?: boolean;
}) {
  const t = useSharedValue(0);
  const fase = useSharedValue(0);
  const nuvens = useSharedValue(0);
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
    // A precessão e as nuvens andam mais rápido pensando ou com ele digitando.
    fase.value += dt * (modo.value === 2 ? 2.6 : 0.7) * (1 + e * 2.2);
    nuvens.value += dt * (modo.value === 2 ? 0.16 : 0.045) * (1 + e * 3);
    const alvo = modo.value === 1 || modo.value === 3 ? Math.min(1, (nivel?.value ?? 0) * 1.3) : modo.value === 2 ? 0.25 + 0.15 * Math.sin(t.value * 4) : e * 0.35;
    n.value += (alvo - n.value) * (alvo > n.value ? 0.35 : 0.08);
  });
  useEffect(() => { quadro.setActive(ativo); }, [ativo, quadro]);

  const S = tamanho, c = S / 2;
  const R = S * RAIO_DO_CORPO, rx = S * RAIO_DO_ANEL, ry = rx * 0.284;
  const miudo = S < 44;
  const arte = useMemo(() => planetaArte({ miudo, claro }), [miudo, claro]);
  const tamLua = Math.max(3, S * 0.045);
  const passo = (VOLTA_DAS_MANCHAS / 49) * R;

  // O anel: inclinação que balança ±5° (+ o dedo) e achatamento que respira (precessão). Em repouso
  // é igual ao do ícone: a abertura começa exatamente onde a tela do Android parou.
  const estiloAnel = useAnimatedStyle(() => {
    const ang = INCLINACAO + Math.sin(t.value * 0.45) * 5 + (giro?.value ?? 0) * 0.35 + (volta?.value ?? 0);
    const k = 1 + 0.24 * Math.sin(fase.value) + n.value * 0.25;
    return { opacity: opac.value, transform: [{ rotate: `${ang}deg` }, { scaleY: k }] };
  });
  const estiloHalo = useAnimatedStyle(() => ({
    opacity: opac.value * Math.min(1, 0.5 + n.value * 0.5 + (energia?.value ?? 0) * 0.2),
    transform: [{ scale: 1 + n.value * 0.16 + 0.03 * Math.sin(t.value * 1.1) }],
  }));
  const estiloCorpo = useAnimatedStyle(() => ({ opacity: opac.value, transform: [{ scale: 1 + 0.014 * Math.sin(t.value * 1.2) + n.value * 0.05 }] }));
  const estiloNuvens = useAnimatedStyle(() => {
    const v = nuvens.value + (giro?.value ?? 0) / 360;
    return { transform: [{ translateX: -(1 - (v - Math.floor(v))) * passo }] };
  });
  // A luz do "sol": passeia pelo lado iluminado em ~24 s (o dedo leva junto).
  const estiloLuz = useAnimatedStyle(() => {
    const a = t.value * 0.26 + ((giro?.value ?? 0) * Math.PI) / 180;
    return {
      opacity: 0.7 + 0.3 * (energia?.value ?? 0),
      transform: [{ translateX: R * (-0.3 + 0.32 * Math.sin(a)) }, { translateY: R * (-0.42 + 0.14 * Math.cos(a)) }],
    };
  });
  const estiloBrilho = useAnimatedStyle(() => {
    const b = brilho?.value ?? 0;
    return { opacity: b > 0 && b < 1 ? 0.85 * Math.sin(b * Math.PI) : 0, transform: [{ rotate: '24deg' }, { translateX: (-1.6 + 3.2 * b) * R }] };
  });
  // A lua: órbita no plano do anel, um pouco maior; na frente na metade de baixo, atrás na de cima.
  // (Escrita duas vezes de propósito: dentro de useAnimatedStyle não se chama função de fora.)
  const luaTras = useAnimatedStyle(() => {
    const a = t.value * 0.5 + ((giro?.value ?? 0) * Math.PI) / 180;
    const inc = ((INCLINACAO + Math.sin(t.value * 0.45) * 5) * Math.PI) / 180;
    const x = Math.cos(a) * rx * 1.04, y = Math.sin(a) * ry * 1.3;
    return {
      opacity: Math.sin(a) < 0 ? opac.value * 0.6 : 0,
      transform: [{ translateX: x * Math.cos(inc) - y * Math.sin(inc) }, { translateY: x * Math.sin(inc) + y * Math.cos(inc) }],
    };
  });
  const luaFrente = useAnimatedStyle(() => {
    const a = t.value * 0.5 + ((giro?.value ?? 0) * Math.PI) / 180;
    const inc = ((INCLINACAO + Math.sin(t.value * 0.45) * 5) * Math.PI) / 180;
    const x = Math.cos(a) * rx * 1.04, y = Math.sin(a) * ry * 1.3;
    return {
      opacity: Math.sin(a) >= 0 ? opac.value : 0,
      transform: [{ translateX: x * Math.cos(inc) - y * Math.sin(inc) }, { translateY: x * Math.sin(inc) + y * Math.cos(inc) }],
    };
  });
  const formaLua = { left: c - tamLua / 2, top: c - tamLua / 2, width: tamLua, height: tamLua, borderRadius: tamLua / 2, backgroundColor: claro ? '#c89a4e' : OURO.claro };
  const naBola = { left: c - R, top: c - R, width: 2 * R, height: 2 * R, borderRadius: R };

  return (
    <View style={{ width: S, height: S }} pointerEvents="none">
      <Animated.View style={[styles.solto, { left: S * 0.02, top: S * 0.02 }, estiloHalo]}><SvgXml xml={HALO} width={S * 0.96} height={S * 0.96} /></Animated.View>
      {lua && <Animated.View style={[styles.solto, formaLua, luaTras]} />}
      <Animated.View style={[StyleSheet.absoluteFill, estiloAnel]}><SvgXml xml={arte.tras} width={S} height={S} /></Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, estiloCorpo]}>
        <SvgXml xml={arte.corpo} width={S} height={S} />
        <View style={[styles.solto, styles.recorte, naBola]}>
          {!miudo && (
            <View style={[styles.solto, { width: 2 * R, height: 2 * R, transform: [{ rotate: `${INCLINACAO}deg` }] }]}>
              <Animated.View style={[styles.solto, { width: passo * 1.5, height: 2 * R }, estiloNuvens]}><SvgXml xml={MANCHAS} width={passo * 1.5} height={2 * R} /></Animated.View>
            </View>
          )}
          <Animated.View style={[styles.solto, { width: 2 * R, height: 2 * R }, estiloLuz]}><SvgXml xml={LUZ} width={2 * R} height={2 * R} /></Animated.View>
          <Animated.View style={[styles.solto, { left: R - c, top: R - c, width: S, height: S }, estiloAnel]}><SvgXml xml={arte.sombraDoAnel} width={S} height={S} /></Animated.View>
          <View style={styles.solto}><SvgXml xml={SOMBRA} width={2 * R} height={2 * R} /></View>
          {brilho && (
            <Animated.View style={[styles.solto, { left: R * 0.6, top: -R, width: R * 0.8, height: R * 4 }, estiloBrilho]}>
              <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,252,238,0.95)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
            </Animated.View>
          )}
        </View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, estiloAnel]}><SvgXml xml={arte.frente} width={S} height={S} /></Animated.View>
      {lua && <Animated.View style={[styles.solto, formaLua, luaFrente]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  solto: { position: 'absolute' },
  recorte: { overflow: 'hidden' },
});
