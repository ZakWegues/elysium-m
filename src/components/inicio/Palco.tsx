import AsyncStorage from '@react-native-async-storage/async-storage';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeInDown, interpolate, interpolateColor, ReduceMotion, runOnJS, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type AnimatedRef, type SharedValue } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { haptica } from '../../lib/haptica';
import {
  CORES_DA_CENA, LUZ_DA_CENA, NOME_DO_PALCO, toqueDoPalco, escolherPalco, fixarPalco, lerMemoria, manterOrdem, MEMORIA_VAZIA, menosPalco, usouPalco, viuPalco,
  type AcaoPalco, type EntradaPalco, type MemoriaPalco, type OpcaoPalco, type TipoPalco,
} from '../../lib/palco';
import { arteDoPalco, fundoDaCena } from '../../lib/palcoArte';
import type { Parte } from '../../lib/partesDoCorpo';
import { esquecido, type TreinoAtivo } from '../../lib/treinoAtivo';
import { useTheme } from '../../theme';
import { ActionSheet, Text } from '../ui';
import { CorpoSolto, LinhaQueMede, RAIO, usePele } from './pecas';
import { Treinando } from './Treinando';

/**
 * 22/12 — o palco da Início: o único lugar que se mexe. Mostra o que importa agora, diz por que está
 * ali e age sem sair da tela; deslizar mostra as outras duas opções. A escolha é de `lib/palco.ts`.
 *
 * Não troca enquanto ele olha: a ordem nasce na abertura e só refaz se ele ainda não tocou. O que ele usa fica só neste aparelho.
 */
const CHAVE = 'inicio.palco';
const VAO = 10;

export function Palco({ entrada, ativo, abertura, chegou, onAcao }: {
  entrada: EntradaPalco;
  ativo: TreinoAtivo | null;
  /** Sobe ao abrir o app e ao voltar à aba: escolhe de novo. */
  abertura: number;
  /** Sobe quando a rede respondeu logo depois de abrir: refaz só se ele ainda não tocou. */
  chegou: number;
  onAcao: (acao: AcaoPalco) => void;
}) {
  const [memoria, setMemoria] = useState<MemoriaPalco | null>(null);
  const [ordem, setOrdem] = useState<TipoPalco[]>([]);
  const [largura, setLargura] = useState(0);
  const [pagina, setPagina] = useState(0);
  const [menu, setMenu] = useState<OpcaoPalco | null>(null);
  const tocou = useRef(false);
  const rolagem = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(0);

  useEffect(() => { AsyncStorage.getItem(CHAVE).then((b) => setMemoria(lerMemoria(b)), () => setMemoria(MEMORIA_VAZIA)); }, []);
  const guardar = (m: MemoriaPalco) => { setMemoria(m); AsyncStorage.setItem(CHAVE, JSON.stringify(m)).catch(() => { /* aprende na próxima */ }); };
  const arrumar = (m: MemoriaPalco) => {
    const novas = escolherPalco(entrada, m);
    setOrdem(novas.map((o) => o.tipo));
    setPagina(0);
    rolagem.current?.scrollTo({ x: 0, animated: false });
  };

  const treinando = !!entrada.treinando;
  const pronta = !!memoria;
  const vivo = useRef({ memoria, ordem });
  vivo.current = { memoria, ordem };
  // Abriu, voltou ou o treino começou/acabou: escolhe de novo. Ficou 5 s na tela: conta como visto.
  useEffect(() => {
    if (!memoria || !abertura) return;
    tocou.current = false;
    arrumar(memoria);
    const id = setTimeout(() => { const { memoria: m, ordem: o } = vivo.current; if (m && o[0] && !tocou.current) guardar(viuPalco(m, o[0], Date.now())); }, 5000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abertura, pronta, treinando]);
  useEffect(() => { if (memoria && chegou && !tocou.current) arrumar(memoria); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [chegou]);

  const aoRolar = useAnimatedScrollHandler((e) => { x.value = e.contentOffset.x; });
  useAnimatedReaction(() => Math.round(x.value / (largura + VAO)), (p, antes) => { if (antes !== null && p !== antes) runOnJS(setPagina)(p); }, [largura]);
  const opcoes = memoria && ordem.length ? manterOrdem(ordem, entrada, memoria) : [];

  function agir(o: OpcaoPalco, acao: AcaoPalco) {
    void haptica.leve();
    tocou.current = true;
    guardar(usouPalco(memoria!, o.tipo, Date.now()));
    onAcao(acao);
  }

  // A moldura existe desde o primeiro quadro: é ela que mede a largura.
  return (
    <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={{ gap: 10 }}>
      <Animated.ScrollView ref={rolagem} horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={largura + VAO} disableIntervalMomentum
        onScroll={aoRolar} scrollEventThrottle={16} onScrollBeginDrag={() => { tocou.current = true; }}
        scrollEnabled={opcoes.length > 1} style={{ minHeight: ALTURA, borderRadius: RAIO }} contentContainerStyle={{ gap: VAO }}>
        {largura > 0 && opcoes.map((o, i) => (
          <Cena key={o.tipo} o={o} i={i} x={x} largura={largura} ativo={ativo} escondida={i !== pagina} onAcao={(a) => agir(o, a)} onMenu={() => { void haptica.leve(); tocou.current = true; setMenu(o); }} />
        ))}
      </Animated.ScrollView>
      {opcoes.length > 1 && (
        <Barra opcoes={opcoes} pagina={pagina} x={x} passo={largura + VAO} rolagem={rolagem}
          onPegar={() => { void haptica.leve(); tocou.current = true; }} />
      )}
      <ActionSheet visivel={!!menu} onFechar={() => setMenu(null)} titulo={menu?.titulo} opcoes={menu && memoria ? [
        { rotulo: memoria.fixo === menu.tipo ? 'Soltar' : 'Fixar na frente', icone: 'bookmark', detalhe: memoria.fixo === menu.tipo ? 'Volta a mudar com o seu dia' : 'Aparece primeiro sempre que tiver algo', onPress: () => { const m = fixarPalco(memoria, menu.tipo); guardar(m); arrumar(m); } },
        { rotulo: 'Menos disso', icone: 'thumbs-down', detalhe: 'Some por duas semanas', onPress: () => { const m = menosPalco(memoria, menu.tipo, Date.now()); guardar(m); arrumar(m); } },
        { rotulo: 'Esquecer o que aprendeu', icone: 'rotate-ccw', detalhe: 'Só este celular guarda o que você usa aqui', onPress: () => { guardar(MEMORIA_VAZIA); arrumar(MEMORIA_VAZIA); } },
      ] : []} />
    </View>
  );
}

/**
 * A barra de trocar: o desenho e o nome de cada destaque. A pílula colorida anda junto com o cartão;
 * arrastar a pílula leva o cartão, soltar encaixa no mais perto, e tocar num nome vai direto.
 */
function Barra({ opcoes, pagina, x, passo, rolagem, onPegar }: {
  opcoes: OpcaoPalco[]; pagina: number; x: SharedValue<number>; passo: number; rolagem: AnimatedRef<Animated.ScrollView>; onPegar: () => void;
}) {
  const { palette } = useTheme();
  const [larg, setLarg] = useState(0);
  const n = opcoes.length, aba = (larg - 12) / n, inicio = useSharedValue(0);
  const pele = usePele();
  const cores = opcoes.map((o) => (pele.basico ? palette.selecao : CORES_DA_CENA[o.cena][0]));
  const pilula = useAnimatedStyle(() => {
    const p = Math.min(n - 1, Math.max(0, passo > 0 ? x.value / passo : 0));
    return { transform: [{ translateX: p * aba }], backgroundColor: interpolateColor(p, cores.map((_, i) => i), cores) };
  }, [aba, passo, n, cores.join()]);
  const arrastar = Gesture.Pan().activeOffsetX([-6, 6]).failOffsetY([-14, 14])
    .onStart(() => { inicio.value = x.value; runOnJS(onPegar)(); })
    .onUpdate((e) => { scrollTo(rolagem, Math.min((n - 1) * passo, Math.max(0, inicio.value + (e.translationX / aba) * passo)), 0, false); })
    .onEnd((e) => {
      const alvo = Math.round((inicio.value + ((e.translationX + e.velocityX * 0.08) / aba) * passo) / passo);
      scrollTo(rolagem, Math.min(n - 1, Math.max(0, alvo)) * passo, 0, true);
    });
  return (
    <GestureDetector gesture={arrastar}>
      <View onLayout={(e) => setLarg(e.nativeEvent.layout.width)} style={[styles.barra, { backgroundColor: palette.surface, borderColor: palette.border }]} accessibilityRole="tablist">
        {larg > 0 && <Animated.View pointerEvents="none" style={[styles.pilula, { width: aba }, pilula]} />}
        {opcoes.map((o, i) => (
          <Pressable key={o.tipo} accessibilityRole="tab" accessibilityLabel={NOME_DO_PALCO[o.tipo]} accessibilityState={{ selected: i === pagina }}
            onPress={() => { onPegar(); rolagem.current?.scrollTo({ x: i * passo, animated: true }); }} style={({ pressed }) => [styles.aba, { opacity: pressed ? 0.8 : 1 }]}>
            <Mini o={o} />
            <Text variant="label" color={i === pagina ? pele.forte : palette.textMuted} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flexShrink: 1, fontSize: 13.5 }}>{NOME_DO_PALCO[o.tipo]}</Text>
          </Pressable>
        ))}
      </View>
    </GestureDetector>
  );
}

function Mini({ o }: { o: OpcaoPalco }) {
  const xml = useMemo(() => (o.parte ? '' : arteDoPalco(o)), [o.arte, o.ceu, o.parte]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={styles.mini} pointerEvents="none">
      {o.parte ? <CorpoSolto parte={o.parte as Parte} lado={28} style={{ borderRadius: 8, overflow: 'hidden' }} /> : <SvgXml xml={xml} width={28} height={28} />}
    </View>
  );
}

function Cena({ o, i, x, largura, ativo, escondida, onAcao, onMenu }: {
  o: OpcaoPalco; i: number; x: SharedValue<number>; largura: number; ativo: TreinoAtivo | null; escondida: boolean; onAcao: (a: AcaoPalco) => void; onMenu: () => void;
}) {
  // O desenho anda menos do que o cartão ao deslizar: é o que dá a sensação de camada.
  const camada = useAnimatedStyle(() => {
    const p = [(i - 1) * (largura + VAO), i * (largura + VAO), (i + 1) * (largura + VAO)];
    return { transform: [{ translateX: interpolate(x.value, p, [largura * 0.25, 0, -largura * 0.25]) }] };
  });
  const pele = usePele(), { basico, forte, fraco } = pele;
  const cores = pele.cores(CORES_DA_CENA[o.cena]), luz = pele.luz(LUZ_DA_CENA[o.cena]), treinando = o.tipo === 'treinando' && ativo;
  const parte = (o.parte as Parte | null) ?? null;
  const fundo = useMemo(() => fundoDaCena(o.cena), [o.cena]);
  const arte = useMemo(() => (parte || o.trecho ? '' : arteDoPalco(o)), [o.arte, o.ceu, o.trecho, parte]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View entering={FadeInDown.duration(420).reduceMotion(ReduceMotion.System)} style={[styles.cena, { width: largura }]}
      accessibilityElementsHidden={escondida} importantForAccessibility={escondida ? 'no-hide-descendants' : 'auto'}>
      <LinearGradient colors={cores} locations={[0, 0.52, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.75, y: 1 }} style={StyleSheet.absoluteFill} />
      {!basico && <View style={StyleSheet.absoluteFill} pointerEvents="none"><SvgXml xml={fundo} width="100%" height="100%" /></View>}
      <Animated.View style={[StyleSheet.absoluteFill, camada]} pointerEvents="none">
        {parte ? <CorpoSolto parte={parte} lado={treinando ? 280 : 236} style={treinando ? { right: -92, top: 0 } : { right: -46, top: 8 }} /> : null}
        {arte ? <View style={styles.arte}><SvgXml xml={arte} width={104} height={104} /></View> : null}
        {o.trecho ? (
          <View style={styles.cartas}>
            <LinearGradient colors={['#8F79DB', '#5B46AD']} style={[styles.carta, { transform: [{ translateX: 13 }, { rotate: '13deg' }] }]} />
            <LinearGradient colors={['#C3B4F7', '#8F79DB']} style={[styles.carta, { transform: [{ translateX: 6 }, { rotate: '5deg' }] }]} />
            <LinearGradient colors={['#FFFFFF', '#DDD4FA']} style={[styles.carta, { transform: [{ rotate: '-4deg' }] }]}>
              <Text variant="label" color="#34246F" numberOfLines={5} adjustsFontSizeToFit minimumFontScale={0.7} style={{ textAlign: 'center', fontSize: 13.5, lineHeight: 18 }}>{o.trecho}</Text>
            </LinearGradient>
          </View>
        ) : null}
      </Animated.View>
      {/* Escurece atrás do texto: tudo se lê, e o desenho continua aceso. */}
      {parte ? <LinearGradient pointerEvents="none" colors={[`${cores[1]}${treinando ? 'E0' : 'C0'}`, `${cores[1]}00`]} start={{ x: treinando ? 0.4 : 0.3, y: 0 }} end={{ x: treinando ? 1 : 0.75, y: 0 }} style={StyleSheet.absoluteFill} /> : null}
      {!basico && <LinearGradient pointerEvents="none" colors={[`${cores[2]}00`, `${cores[2]}D9`]} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />}
      <LinhaQueMede medida={o.medida} cor={luz} raio={RAIO} />
      {/* O cartão inteiro abre a área; o botão faz. */}
      <Pressable onPress={() => onAcao(toqueDoPalco(o))} accessibilityRole="button" accessibilityLabel={`Abrir ${NOME_DO_PALCO[o.tipo]}`} style={StyleSheet.absoluteFill} />
      <View style={styles.topo} pointerEvents="box-none">
        <View style={{ flex: 1 }} pointerEvents="none"><Text variant="label" color={fraco} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{treinando && !o.grande ? (esquecido(treinando, Date.now()) ? 'Esqueceu de terminar?' : treinando.nome) : o.porque}</Text></View>
        <Pressable onPress={onMenu} hitSlop={12} accessibilityRole="button" accessibilityLabel="Mais opções deste destaque" style={styles.menu}>
          <Feather name="more-horizontal" size={20} color={fraco} />
        </Pressable>
      </View>
      {treinando ? <Treinando ativo={treinando} /> : (
        <>
          <View pointerEvents="none" style={{ marginTop: 'auto', gap: 3, maxWidth: parte || arte || o.trecho ? '60%' : '100%' }}>
            {o.grande ? <Text variant="display" color={forte} numberOfLines={1} adjustsFontSizeToFit style={styles.grande}>{o.grande}</Text> : null}
            <Text variant="display" color={forte} numberOfLines={o.grande ? 2 : 3} adjustsFontSizeToFit minimumFontScale={0.65} style={o.grande ? styles.titulo : styles.tituloSo} accessibilityRole="header">{o.titulo.charAt(0).toUpperCase() + o.titulo.slice(1)}</Text>
            {o.detalhe ? <Text variant="body" color={fraco} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} style={{ lineHeight: 19, fontSize: 14 }}>{o.detalhe}</Text> : null}
          </View>
          <View style={{ flexDirection: 'row', marginTop: 6, marginBottom: 'auto' }} pointerEvents="box-none">
            {o.botoes.map((b) => (
              <Pressable key={b.texto} onPress={() => onAcao(b.acao)} accessibilityRole="button" style={({ pressed }) => [styles.botao, { backgroundColor: luz, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
                <Text variant="label" color={pele.sobreLuz} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{b.texto}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </Animated.View>
  );
}

const ALTURA = 226;
const styles = StyleSheet.create({
  cena: { minHeight: ALTURA, borderRadius: RAIO, padding: 16, gap: 10, overflow: 'hidden' },
  arte: { position: 'absolute', right: 20, top: 56 },
  cartas: { position: 'absolute', right: 30, top: 48, width: 100, height: 122 },
  carta: { position: 'absolute', width: '100%', height: '100%', borderRadius: 16, padding: 10, alignItems: 'center', justifyContent: 'center' },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  menu: { width: 32, height: 28, alignItems: 'center', justifyContent: 'center' },
  grande: { fontSize: 46, lineHeight: 52, fontWeight: '700', fontVariant: ['tabular-nums'] },
  titulo: { fontSize: 18, lineHeight: 23, fontWeight: '700' },
  tituloSo: { fontSize: 25, lineHeight: 30, fontWeight: '700' },
  botao: { minWidth: 148, minHeight: 50, paddingHorizontal: 22, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  barra: { flexDirection: 'row', padding: 5, borderRadius: 20, borderWidth: 1 },
  pilula: { position: 'absolute', left: 5, top: 5, bottom: 5, borderRadius: 15 },
  aba: { flex: 1, minHeight: 46, borderRadius: 15, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  mini: { width: 28, height: 28 },
});
