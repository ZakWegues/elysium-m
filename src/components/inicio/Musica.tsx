import { Icone } from '../Icone';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient as Grad, Path, RadialGradient, Stop } from 'react-native-svg';
import type { Tam } from '../../lib/gradeInicio';
import { useOcioso } from '../../lib/ritmo';
import { paletaViva } from '../../widgets/icones';
import { useTheme } from '../../theme';
import { minutos } from '../../lib/tempoDaFaixa';
import { useAVista } from '../AbaViva';
import { TrilhaDeTempo } from '../TrilhaDeTempo';
import type { MusicaAgora } from '../hoje/CartoesAgora';
import { Text } from '../ui';
import { Colorido, usePele } from './pecas';

/**
 * 23/12 — a música na Início, refeita: a capa ocupa o card até a borda e se desfaz na cor dela; por
 * cima, o nome, a onda que anda enquanto toca e botões cheios, grandes. Quatro tamanhos.
 */
export const ANTERIOR = 'M5.5 5a1 1 0 0 1 1 1v4.9l9.9-6.2A1.4 1.4 0 0 1 18.6 6v12a1.4 1.4 0 0 1-2.2 1.2L6.5 13v5a1 1 0 0 1-2 0V6a1 1 0 0 1 1-1z';
export const TOCAR = 'M7.2 4.6a1.5 1.5 0 0 1 2.3-1.3l11 7.4a1.6 1.6 0 0 1 0 2.6l-11 7.4a1.5 1.5 0 0 1-2.3-1.3z';
export const PAUSAR = 'M7.6 4h1.8A1.6 1.6 0 0 1 11 5.6v12.8A1.6 1.6 0 0 1 9.4 20H7.6A1.6 1.6 0 0 1 6 18.4V5.6A1.6 1.6 0 0 1 7.6 4zM14.6 4h1.8A1.6 1.6 0 0 1 18 5.6v12.8a1.6 1.6 0 0 1-1.6 1.6h-1.8a1.6 1.6 0 0 1-1.6-1.6V5.6A1.6 1.6 0 0 1 14.6 4z';
export const Forma = ({ d, cor, lado, espelho }: { d: string; cor: string; lado: number; espelho?: boolean }) => (
  <Svg width={lado} height={lado} viewBox="0 0 24 24" style={espelho ? { transform: [{ scaleX: -1 }] } : undefined}><Path d={d} fill={cor} /></Svg>
);

/** O texto que não cabe anda devagar e volta; o que cabe fica parado. Nada de "…". */
export function Letreiro({ texto, style, cor }: { texto: string; style?: StyleProp<TextStyle>; cor: string }) {
  const [cabe, setCabe] = useState(0), [tem, setTem] = useState(0);
  const x = useSharedValue(0), ativo = useAVista(), ocioso = useOcioso();
  const sobra = Math.max(0, Math.ceil(tem - cabe));
  useEffect(() => {
    cancelAnimation(x);
    x.value = 0;
    if (sobra < 2 || !cabe || !ativo || ocioso) return;
    x.value = withDelay(1600, withRepeat(withTiming(-sobra, { duration: 900 + sobra * 34, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }), -1, true));
    return () => cancelAnimation(x);
  }, [sobra, cabe, texto, ativo, ocioso, x]);
  const anda = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={{ overflow: 'hidden' }} onLayout={(e) => setCabe(e.nativeEvent.layout.width)}>
      {/* A cópia invisível, sem limite de largura, é quem diz o tamanho do texto. */}
      <View style={styles.medida} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View onLayout={(e) => setTem(e.nativeEvent.layout.width)} style={{ alignSelf: 'flex-start' }}><Text variant="label" numberOfLines={1} style={style}>{texto}</Text></View>
      </View>
      <Animated.View style={[{ width: sobra ? tem + 2 : '100%' }, anda]}><Text variant="label" color={cor} numberOfLines={1} ellipsizeMode="clip" style={style}>{texto}</Text></Animated.View>
    </View>
  );
}

const VOLTA = 24;
const onda = (w: number) => Array.from({ length: Math.ceil(w / VOLTA) + 2 }, (_, i) => `${i ? '' : 'M0 7'}q${VOLTA / 4}-8 ${VOLTA / 2} 0t${VOLTA / 2} 0`).join('');
/** A linha da música: ondula tocando, fica reta parada. Com a posição, a parte ondulada é o quanto já tocou. */
function Onda({ cor, tocando, foi, segurando }: { cor: string; tocando: boolean; foi: number | null; segurando?: boolean }) {
  const [w, setW] = useState(0);
  const x = useSharedValue(0), a = useSharedValue(tocando ? 1 : 0), ativo = useAVista(), ocioso = useOcioso();
  const anda = tocando && ativo && !ocioso;
  useEffect(() => { a.value = withTiming(tocando ? 1 : 0, { duration: 320 }); }, [tocando, a]);
  useEffect(() => {
    cancelAnimation(x);
    if (!anda) return;
    x.value = 0;
    x.value = withRepeat(withTiming(-VOLTA, { duration: 1500, easing: Easing.linear, reduceMotion: ReduceMotion.System }), -1);
    return () => cancelAnimation(x);
  }, [anda, x]);
  const ondula = useAnimatedStyle(() => ({ opacity: a.value, transform: [{ translateX: x.value }, { scaleY: 0.2 + 0.8 * a.value }] }));
  const reta = useAnimatedStyle(() => ({ opacity: 1 - a.value }));
  // No comecinho a onda não cabe antes do marcador: só ele, sem um pedaço de curva colado.
  const ponta = foi === null ? w : Math.min(1, foi) * Math.max(0, w - 6), ate = foi === null ? w : ponta - 5;
  return (
    <View style={{ height: 14, justifyContent: 'center' }} onLayout={(e) => setW(e.nativeEvent.layout.width)} pointerEvents="none">
      {w > 0 && <>
        {foi !== null && <View style={[styles.resto, { left: ponta + 11, backgroundColor: `${cor}4D` }]} />}
        {ate >= 8 && <View style={{ width: ate, height: 14, overflow: 'hidden', justifyContent: 'center' }}>
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, ondula]}><Svg width={w + VOLTA * 2} height={14}><Path d={onda(w)} fill="none" stroke={cor} strokeWidth={3} strokeLinecap="round" /></Svg></Animated.View>
          <Animated.View style={[{ height: 3, borderRadius: 2, backgroundColor: cor }, reta]} />
        </View>}
        {foi !== null && <View style={[styles.ponta, { left: ponta, backgroundColor: cor }, segurando && styles.pontaPega]} />}
      </>}
    </View>
  );
}

/** Quanto da faixa já foi, andando sozinho entre uma leitura e outra. */
function useQuantoFoi(m: MusicaAgora | null): number | null {
  const [, tique] = useState(0), vivo = useAVista() && !!m?.tocando && !!m?.durMs;
  useEffect(() => { if (!vivo) return; const t = setInterval(() => tique((n) => n + 1), 3000); return () => clearInterval(t); }, [vivo]);
  if (!m?.durMs || m.posMs === undefined) return null;
  return Math.min(1, (m.posMs + (m.tocando ? Date.now() - (m.lidoEm ?? Date.now()) : 0)) / m.durMs);
}

/** Sem capa: um disco de verdade, com sulcos, brilho e o selo na cor do card. */
function Disco({ lado, claro, escuro, style }: { lado: number; claro: string; escuro: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style} pointerEvents="none">
      <Svg width={lado} height={lado} viewBox="0 0 200 200">
        <Defs>
          <RadialGradient id="diA" cx="0.35" cy="0.3" r="0.9"><Stop offset="0" stopColor="#4A4652" /><Stop offset="0.5" stopColor="#1E1B24" /><Stop offset="1" stopColor="#0B0A0E" /></RadialGradient>
          <Grad id="diB" x1="0" y1="0" x2="0.7" y2="1"><Stop offset="0" stopColor={claro} /><Stop offset="1" stopColor={escuro} /></Grad>
        </Defs>
        <Circle cx={100} cy={106} r={92} fill="#000" opacity={0.25} />
        <Circle cx={100} cy={100} r={92} fill="url(#diA)" />
        {[82, 74, 66, 58, 50].map((r) => <Circle key={r} cx={100} cy={100} r={r} fill="none" stroke="#fff" strokeOpacity={0.07} strokeWidth={1.5} />)}
        <Path d="M100 100L160 30A92 92 0 0 1 184 62zM100 100L40 170A92 92 0 0 1 16 138z" fill="#fff" opacity={0.13} />
        <Circle cx={100} cy={100} r={36} fill="url(#diB)" /><Path d="M76 84a29 29 0 0 1 24-13" fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={4} strokeLinecap="round" />
        <Circle cx={100} cy={100} r={6} fill="#0B0A0E" />
      </Svg>
    </View>
  );
}

export function MusicaColorida({ m, tam, onAbrir, onPlay, onPular, onIr }: { m: MusicaAgora | null; tam: Tam; onAbrir: () => void; onPlay: () => void; onPular: (op: 'skip' | 'previous') => void; onIr: (ms: number) => void }) {
  const [prova, setProva] = useState<number | null>(null);
  const { palette } = useTheme();
  const pv = paletaViva(m?.cores?.length ? m.cores : [m?.cor ?? '#7A4FE0'], palette.primary);
  const { basico, forte, fraco, sobreLuz } = usePele();
  const chao = basico ? palette.surface : pv.fundo[0], fundo = basico ? palette.surface : pv.fundo[1], foi = useQuantoFoi(m);
  const deitado = tam === 'l' || tam === 'g', p = tam === 'p';
  // A capa vai até a borda: em pé, desce do alto; deitada, sai da esquerda.
  const ate = tam === 'g' ? 0.56 : deitado ? 0.3 : 0.66, fim = deitado ? { x: 1, y: 0 } : { x: 0, y: 1 };
  const quadro: ViewStyle = deitado ? { left: 0, top: 0, bottom: 0, width: tam === 'g' ? '56%' : '30%' } : p ? { left: 0, right: 0, top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, height: '66%' };
  const capa = (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {!m?.arte && <LinearGradient colors={[chao, chao, fundo]} locations={[0, 0.6, 1]} start={{ x: 0, y: 0 }} end={fim} style={StyleSheet.absoluteFill} />}
      {m?.arte ? (
        <>
          <View style={[{ position: 'absolute', overflow: 'hidden' }, quadro]}><Image source={{ uri: m.arte }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={200} /></View>
          {/* O véu cobre o card inteiro e já está cheio antes da borda da capa: não sobra emenda. */}
          {p ? <LinearGradient colors={[`${chao}66`, `${chao}F2`]} style={StyleSheet.absoluteFill} />
            : <LinearGradient colors={[`${chao}00`, `${chao}80`, chao, fundo]} locations={[ate * 0.25, ate * 0.65, ate * 0.93, 1]} start={{ x: 0, y: 0 }} end={fim} style={StyleSheet.absoluteFill} />}
        </>
      ) : (
        <Disco lado={tam === 'g' ? 210 : tam === 'm' ? 168 : 124} claro={pv.brilho[0]} escuro={pv.fundo[1]}
          style={{ position: 'absolute', ...(tam === 'g' ? { left: -44, top: 9 } : tam === 'm' ? { right: -34, top: -30 } : tam === 'l' ? { left: -36, top: -8 } : { right: -34, top: -30 }) }} />
      )}
      {/* No Básico a letra pode ser escura: o disco se desfaz na superfície antes dela. */}
      {!m?.arte && basico && !deitado ? <LinearGradient colors={[`${chao}00`, chao]} locations={p ? [0.1, 0.5] : [0.24, 0.52]} style={StyleSheet.absoluteFill} /> : null}
    </View>
  );
  // Nos dois maiores o play estica com o card: as três peças dividem a linha e nunca passam da borda.
  const tocar = (lado: number) => (
    <Pressable onPress={onPlay} accessibilityRole="button" accessibilityLabel={m?.tocando ? 'Pausar' : 'Tocar'} hitSlop={6}
      style={({ pressed }) => [styles.play, tam === 'm' || tam === 'g' ? { flex: 1.5, maxWidth: lado * 1.5 } : { width: lado }, { height: lado, backgroundColor: basico ? palette.primary : '#FFFFFF', borderRadius: m?.tocando ? lado * 0.36 : lado / 2, transform: [{ scale: pressed ? 0.93 : 1 }] }]}>
      <Forma d={m?.tocando ? PAUSAR : TOCAR} cor={basico ? sobreLuz : chao} lado={lado * 0.5} />
    </Pressable>
  );
  const pular = (op: 'skip' | 'previous') => (
    <Pressable onPress={() => onPular(op)} accessibilityRole="button" accessibilityLabel={op === 'skip' ? 'Próxima' : 'Anterior'} hitSlop={4} style={({ pressed }) => [styles.pular, tam === 'l' ? { width: 32 } : { flex: 1 }, { transform: [{ scale: pressed ? 0.88 : 1 }] }]}>
      <Forma d={ANTERIOR} cor={forte} lado={28} espelho={op === 'skip'} />
    </Pressable>
  );
  const rotulo = m ? `${m.tocando ? 'Tocando' : 'Parada'}: ${m.faixa}, ${m.artista}. Abrir o player` : 'Escolher uma música';
  const base = { cores: [chao, chao, fundo] as const, luz: forte, onPress: onAbrir, rotulo, fundo: capa };

  if (!m) {
    return (
      <Colorido {...base} style={[{ justifyContent: 'flex-end' }, deitado && { alignItems: 'flex-end', justifyContent: 'center' }]}>
        <View style={deitado ? { width: tam === 'g' ? '52%' : '64%', gap: 4 } : { gap: 4 }}>
          <Text variant="label" color={forte} style={p ? styles.nomeP : styles.nome}>Bora de música?</Text>
          {!p && <Text variant="caption" color={fraco}>Toque para escolher</Text>}
        </View>
      </Colorido>
    );
  }
  const textos = (grande: boolean) => (
    <View>
      <Letreiro texto={m.faixa} cor={forte} style={grande ? styles.nomeG : p || tam === 'l' ? styles.nomeP : styles.nome} />
      <View style={styles.artista}>
        {m.fonte === 'pc' && <View accessible accessibilityLabel="no PC"><Icone name="monitor" size={12} color={fraco} /></View>}
        <View style={{ flex: 1 }}><Letreiro texto={prova === null ? m.artista : `${minutos(prova)} de ${minutos(m.durMs ?? 0)}`} cor={fraco} style={{ fontSize: p ? 12 : 13.5, lineHeight: p ? 16 : 18, fontWeight: '500' }} /></View>
      </View>
    </View>
  );

  const barra = foi === null || !m.durMs ? <Onda cor={forte} tocando={m.tocando} foi={foi} /> : (
    <TrilhaDeTempo foi={foi} durMs={m.durMs} onIr={onIr} onProva={setProva} style={styles.trilha}>
      {(f, segurando) => <Onda cor={forte} tocando={m.tocando && !segurando} foi={f} segurando={segurando} />}
    </TrilhaDeTempo>
  );

  if (p) {
    return <Colorido {...base} style={{ justifyContent: 'space-between', gap: 4, padding: 12 }}><View style={{ alignSelf: 'flex-end' }}>{tocar(40)}</View>{textos(false)}</Colorido>;
  }
  if (tam === 'l') {
    return (
      <Colorido {...base} style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: '24%', gap: 2 }}>
        <View style={{ flex: 1, gap: 6, marginRight: 4 }}>{textos(false)}{barra}</View>
        {pular('previous')}{tocar(44)}{pular('skip')}
      </Colorido>
    );
  }
  return (
    <Colorido {...base} style={tam === 'g' ? { paddingLeft: '45%', justifyContent: 'center', gap: 12 } : { justifyContent: 'flex-end', gap: 6 }}>
      {textos(tam === 'g')}
      {barra}
      <View style={styles.controles}>{pular('previous')}{tocar(tam === 'g' ? 60 : 48)}{pular('skip')}</View>
    </Colorido>
  );
}

const styles = StyleSheet.create({
  medida: { position: 'absolute', left: 0, top: 0, width: 4000, opacity: 0 },
  resto: { position: 'absolute', right: 0, height: 3, borderRadius: 2 },
  ponta: { position: 'absolute', top: 1, width: 6, height: 12, borderRadius: 3 },
  pontaPega: { transform: [{ scaleX: 1.6 }, { scaleY: 1.6 }] },
  // O dedo pega numa faixa mais alta que o desenho, sem mudar os espaços.
  trilha: { height: 34, marginVertical: -10, justifyContent: 'center' },
  artista: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nome: { fontSize: 17, lineHeight: 22, fontWeight: '700' },
  nomeP: { fontSize: 15, lineHeight: 19, fontWeight: '700' },
  nomeG: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  controles: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  pular: { height: 44, alignItems: 'center', justifyContent: 'center' },
  play: { alignItems: 'center', justifyContent: 'center' },
});
