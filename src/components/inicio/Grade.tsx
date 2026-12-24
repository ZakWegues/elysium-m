import Feather from '@expo/vector-icons/Feather';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, scrollTo, useAnimatedStyle, useFrameCallback, useScrollOffset, useSharedValue, type AnimatedRef, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { encaixar, FORMA, levarPara, NOME_DO_TAM, proximoTam, tamPorPerto, type Item, type Lugar, type Tam } from '../../lib/gradeInicio';
import { haptica } from '../../lib/haptica';
import { tempo } from '../../lib/motion';
import { useTheme } from '../../theme';
import { RAIO } from './pecas';

/**
 * 23/12 — a grade da Início. Segurar um widget o solta da tela para levar a qualquer lugar; puxar o canto
 * muda o tamanho. A posição vem da conta de `lib/gradeInicio.ts`, nunca da animação: abrir a tela põe
 * cada um no lugar na hora, e só há movimento enquanto ele está arrumando.
 */
export const VAO = 12;
/** Uma linha da grade. Com a letra do aparelho maior, a linha cresce junto e nada é cortado. */
export const LINHA = Math.round(108 * Math.min(1.35, Math.max(1, PixelRatio.getFontScale())));
const DUAS = LINHA * 2 + VAO;

export interface ItemDaGrade { id: string; tam: Tam; permitidos: readonly Tam[]; nome: string }

export function Grade({ itens, editando, rolagem, onEditar, onArrastando, onOrdem, onTam, onTirar, desenhar }: {
  itens: ItemDaGrade[]; editando: boolean; rolagem: AnimatedRef<Animated.ScrollView>;
  onEditar: () => void; onArrastando: (v: boolean) => void;
  /** A ordem nova enquanto o dedo anda; `soltou` diz quando gravar. */
  onOrdem: (ids: string[], soltou: boolean) => void;
  onTam: (id: string, tam: Tam) => void; onTirar: (id: string) => void;
  desenhar: (id: string, tam: Tam) => ReactNode;
}) {
  const janela = useWindowDimensions();
  const [largura, setLargura] = useState(0);
  const [alturas, setAlturas] = useState<Record<string, number>>({});
  const [pego, setPego] = useState<string | null>(null);
  /** O tamanho que o dedo está escolhendo agora; vira de verdade ao soltar. */
  const [provando, setProvando] = useState<{ id: string; tam: Tam } | null>(null);
  const rolado = useScrollOffset(rolagem);

  const tamDe = (i: ItemDaGrade) => (provando?.id === i.id ? provando.tam : i.tam);
  const altDe = (id: string, t: Tam) => (t === 'a' ? alturas[id] ?? 180 : FORMA[t].lin === 1 ? LINHA : DUAS);
  const larDe = (t: Tam) => (FORMA[t].col === 2 ? largura : (largura - VAO) / 2);
  const medidos: Item[] = itens.map((i) => { const t = tamDe(i); return { id: i.id, col: FORMA[t].col, alt: altDe(i.id, t) }; });
  const { lugar, altura } = encaixar(medidos, VAO);
  const pronta = largura > 0 && itens.every((i) => i.tam !== 'a' || alturas[i.id] !== undefined);

  const vivo = useRef({ medidos, largura, itens });
  vivo.current = { medidos, largura, itens };
  const passar = useCallback((id: string, x: number, y: number) => {
    const { medidos: ms, largura: w } = vivo.current;
    const nova = levarPara(ms, id, { x, y }, { largura: w, vao: VAO });
    if (nova.some((v, i) => v !== ms[i]!.id)) { void haptica.tique(); onOrdemRef.current(nova, false); }
  }, []);
  const onOrdemRef = useRef(onOrdem);
  onOrdemRef.current = onOrdem;
  const medir = useCallback((id: string, h: number) => setAlturas((a) => (Math.abs((a[id] ?? -1) - h) < 1 ? a : { ...a, [id]: h })), []);

  return (
    <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={{ height: altura, opacity: pronta ? 1 : 0 }}>
      {largura > 0 && itens.map((i) => {
        const t = tamDe(i);
        return (
          <Celula key={i.id} item={i} tam={t} lugar={lugar[i.id]!} w={larDe(t)} largura={largura} editando={editando} pego={pego === i.id} rolagem={rolagem} rolado={rolado} altoDaTela={janela.height}
            medida={(x) => ({ w: larDe(x), h: altDe(i.id, x) })} provando={provando?.id === i.id}
            onAltura={medir}
            onPegar={() => { void haptica.medio(); setPego(i.id); onEditar(); onArrastando(true); }}
            onPassar={passar}
            onMover={(d) => { const ids = itens.map((v) => v.id), k = ids.indexOf(i.id), j = k + d; if (j < 0 || j >= ids.length) return; [ids[k], ids[j]] = [ids[j]!, ids[k]!]; onOrdemRef.current(ids, true); }}
            onSoltar={() => { setPego(null); onArrastando(false); onOrdemRef.current(vivo.current.itens.map((v) => v.id), true); }}
            onProvar={(x) => { if (x !== t) void haptica.tique(); setProvando({ id: i.id, tam: x }); onArrastando(true); }}
            onEscolher={(x) => { setProvando(null); onArrastando(false); onTam(i.id, x); }}
            onTirar={() => { void haptica.leve(); onTirar(i.id); }}>
            {desenhar(i.id, t)}
          </Celula>
        );
      })}
    </View>
  );
}

function Celula({ item, tam, lugar, w, largura, editando, pego, provando, rolagem, rolado, altoDaTela, medida, onAltura, onPegar, onPassar, onSoltar, onProvar, onEscolher, onTirar, onMover, children }: {
  item: ItemDaGrade; tam: Tam; lugar: Lugar; w: number; largura: number; editando: boolean; pego: boolean; provando: boolean;
  rolagem: AnimatedRef<Animated.ScrollView>; rolado: SharedValue<number>; altoDaTela: number;
  medida: (t: Tam) => { w: number; h: number };
  onAltura: (id: string, h: number) => void; onPegar: () => void; onPassar: (id: string, x: number, y: number) => void; onSoltar: () => void;
  onProvar: (t: Tam) => void; onEscolher: (t: Tam) => void; onTirar: () => void; onMover: (passo: -1 | 1) => void; children: ReactNode;
}) {
  const { palette } = useTheme();
  const x = lugar.col === 1 ? (largura + VAO) / 2 : 0, y = lugar.y, h = lugar.alt;
  const px = useSharedValue(x), py = useSharedValue(y), pw = useSharedValue(w), ph = useSharedValue(h);
  const dx = useSharedValue(0), dy = useSharedValue(0), preso = useSharedValue(false), alto = useSharedValue(0);
  const rolado0 = useSharedValue(0), dedo = useSharedValue(0), puxando = useSharedValue(false), base = useSharedValue({ w: 0, h: 0 });
  const visto = useSharedValue({ x: 0, y: 0 });

  // O lugar de verdade. Fora da arrumação vai direto; arrumando, desliza até lá.
  useEffect(() => {
    const ir = (v: SharedValue<number>, para: number) => { v.value = editando ? tempo(para, 240) : para; };
    if (!pego) { ir(px, x); ir(py, y); }
    if (!provando) { ir(pw, w); ir(ph, h); }
  }, [x, y, w, h, pego, provando, editando]); // eslint-disable-line react-hooks/exhaustive-deps

  const acoes = useRef({ onPegar, onPassar, onSoltar, onProvar, onEscolher, medida, item, x, y });
  acoes.current = { onPegar, onPassar, onSoltar, onProvar, onEscolher, medida, item, x, y };
  const pegar = useCallback(() => acoes.current.onPegar(), []);
  const passar = useCallback((cx: number, cy: number) => acoes.current.onPassar(acoes.current.item.id, cx, cy), []);
  const soltar = useCallback(() => acoes.current.onSoltar(), []);
  const provar = useCallback((lw: number, lh: number) => { const a = acoes.current; a.onProvar(tamPorPerto(a.item.permitidos, lw, lh, a.medida)); }, []);
  const escolher = useCallback((lw: number, lh: number) => { const a = acoes.current; a.onEscolher(tamPorPerto(a.item.permitidos, lw, lh, a.medida)); }, []);

  /** O widget chegou perto de outro lugar? Confere enquanto o dedo anda e enquanto a tela rola. */
  const conferir = useCallback(() => {
    'worklet';
    const cx = px.value + dx.value + pw.value / 2, cy = py.value + dy.value + rolado.value - rolado0.value + ph.value / 2;
    if (Math.hypot(cx - visto.value.x, cy - visto.value.y) > 10) { visto.value = { x: cx, y: cy }; runOnJS(passar)(cx, cy); }
  }, [passar]); // eslint-disable-line react-hooks/exhaustive-deps
  // Com o dedo na borda da tela, ela rola. A função fica fixa: recriada, o relógio parava no meio do gesto.
  const aCadaQuadro = useCallback(() => {
    'worklet';
    if (!preso.value) return;
    const passo = dedo.value < 130 ? -Math.min(14, (130 - dedo.value) / 6) : dedo.value > altoDaTela - 170 ? Math.min(14, (dedo.value - altoDaTela + 170) / 6) : 0;
    if (passo) { scrollTo(rolagem, 0, Math.max(0, rolado.value + passo), false); conferir(); }
  }, [altoDaTela, conferir]); // eslint-disable-line react-hooks/exhaustive-deps
  const quadro = useFrameCallback(aCadaQuadro, false);
  const ligarQuadro = useCallback((v: boolean) => quadro.setActive(v), [quadro]);

  const levar = useMemo(() => Gesture.Pan().activateAfterLongPress(300)
    .onStart((e) => {
      preso.value = true; dx.value = 0; dy.value = 0; rolado0.value = rolado.value; dedo.value = e.absoluteY;
      visto.value = { x: px.value + pw.value / 2, y: py.value + ph.value / 2 };
      alto.value = tempo(1, 160);
      runOnJS(pegar)(); runOnJS(ligarQuadro)(true);
    })
    .onUpdate((e) => { dx.value = e.translationX; dy.value = e.translationY; dedo.value = e.absoluteY; conferir(); })
    .onFinalize(() => {
      if (!preso.value) return;
      preso.value = false;
      // Vira posição de verdade antes de ir para o lugar: sem isso, soltava com um pulo.
      px.value += dx.value; py.value += dy.value + rolado.value - rolado0.value; dx.value = 0; dy.value = 0;
      alto.value = tempo(0, 200);
      runOnJS(ligarQuadro)(false); runOnJS(soltar)();
    }), [pegar, soltar, ligarQuadro, conferir]); // eslint-disable-line react-hooks/exhaustive-deps

  const puxar = useMemo(() => Gesture.Pan().minDistance(2)
    .onStart(() => { base.value = { w: pw.value, h: ph.value }; puxando.value = true; })
    .onUpdate((e) => {
      const lw = Math.min(largura, Math.max(largura * 0.4, base.value.w + e.translationX)), lh = Math.max(LINHA * 0.8, base.value.h + e.translationY);
      pw.value = lw; ph.value = lh;
      runOnJS(provar)(lw, lh);
    })
    .onFinalize(() => { if (!puxando.value) return; puxando.value = false; runOnJS(escolher)(pw.value, ph.value); }), [largura, provar, escolher]); // eslint-disable-line react-hooks/exhaustive-deps

  // Quem ainda não tem altura medida não aparece: nunca por cima do vizinho.
  const lugarVivo = useAnimatedStyle(() => ({
    width: pw.value, height: ph.value,
    transform: [{ translateX: px.value + dx.value }, { translateY: py.value + dy.value + (preso.value ? rolado.value - rolado0.value : 0) }, { scale: 1 + alto.value * 0.04 }],
  }));

  // Sem arrastar (leitor de tela, mão ocupada): subir e descer pelas ações do cartão.
  const dono = {
    accessibilityLabel: `${item.nome}, tamanho ${NOME_DO_TAM[tam]}`,
    accessibilityActions: [{ name: 'subir', label: 'Mover para cima' }, { name: 'descer', label: 'Mover para baixo' }],
    onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) => onMover(e.nativeEvent.actionName === 'subir' ? -1 : 1),
  };
  return (
    <Animated.View style={[styles.celula, lugarVivo, { zIndex: pego || provando ? 20 : 1, opacity: h > 0 ? 1 : 0 }, pego && styles.solto]}>
      <GestureDetector gesture={levar}>
        <View style={StyleSheet.absoluteFill} collapsable={false}>
          <View pointerEvents={editando ? 'none' : 'auto'} style={[tam === 'a' ? styles.livre : StyleSheet.absoluteFill, provando && { borderRadius: RAIO, overflow: 'hidden' }]}
            onLayout={tam === 'a' ? (e) => onAltura(item.id, e.nativeEvent.layout.height) : undefined}>
            {children}
          </View>
          {editando && item.permitidos.length > 1 ? (
            <Pressable style={[StyleSheet.absoluteFill, styles.aro, { borderColor: palette.primary }]} accessibilityRole="button" accessibilityHint="Toque para trocar o tamanho, segure para levar a outro lugar" {...dono}
              onPress={() => { void haptica.leve(); onEscolher(proximoTam(item.permitidos, tam)); }} />
          ) : editando ? <View style={[StyleSheet.absoluteFill, styles.aro, { borderColor: palette.primary }]} accessible {...dono} /> : null}
        </View>
      </GestureDetector>
      {editando && !pego && (
        <Pressable onPress={onTirar} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Tirar ${item.nome}`} style={[styles.tirar, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Feather name="minus" size={16} color={palette.text} />
        </Pressable>
      )}
      {editando && !pego && item.permitidos.length > 1 && (
        <GestureDetector gesture={puxar}>
          <View style={styles.canto} collapsable={false} accessibilityLabel={`Mudar o tamanho de ${item.nome}`}>
            <Svg width={34} height={34} viewBox="0 0 34 34"><Path d="M27 7v3a17 17 0 0 1-17 17H7" fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={9} strokeLinecap="round" /><Path d="M27 7v3a17 17 0 0 1-17 17H7" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" /></Svg>
          </View>
        </GestureDetector>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  celula: { position: 'absolute', left: 0, top: 0 },
  livre: { position: 'absolute', left: 0, right: 0, top: 0 },
  solto: { elevation: 12, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, borderRadius: RAIO },
  aro: { borderRadius: RAIO, borderWidth: 2 },
  tirar: { position: 'absolute', left: -7, top: -7, width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  canto: { position: 'absolute', right: -7, bottom: -7, width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'flex-end', padding: 2 },
});
