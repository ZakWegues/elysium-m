import { LinearGradient } from 'expo-linear-gradient';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { escolherDesign, LUGARES, NOME_DO_DESIGN, usarEmTodos, useDesign, type Design, type Lugar } from '../../lib/designs';
import { svgDoIcone } from '../../lib/formasDosIcones';
import { haptica } from '../../lib/haptica';
import { peleDoLume } from '../../lib/lumeRegras';
import { comAlfa, useTheme } from '../../theme';
import { Ceu, Selo } from '../lume/pecas';
import { Button, SectionHeader, Text } from '../ui';

/** Os lugares que existem neste aparelho. */
const AQUI = (Object.keys(LUGARES) as Lugar[]).filter((l) => l !== 'widgets' || Platform.OS === 'android');

/** 24/12: o design de cada lugar, com a miniatura do que muda. As funções são as mesmas em todos. */
export function DesignsDosLugares() {
  const { tokens } = useTheme();
  return (
    <View style={{ gap: tokens.spacing.md }}>
      <SectionHeader titulo="Design de cada lugar" />
      {AQUI.map((l) => <Escolha key={l} lugar={l} />)}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {(['basico', 'colorido'] as const).map((d) => (
          <View key={d} style={{ flex: 1 }}><Button title={`Tudo ${NOME_DO_DESIGN[d]}`} variant="secondary" onPress={() => { void haptica.leve(); usarEmTodos(d); }} /></View>
        ))}
      </View>
    </View>
  );
}

function Escolha({ lugar }: { lugar: Lugar }) {
  const { palette } = useTheme();
  const agora = useDesign(lugar);
  return (
    <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={`Design: ${LUGARES[lugar].nome}`}>
      <Text variant="label">{LUGARES[lugar].nome}</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {LUGARES[lugar].designs.map((d) => (
          <Pressable key={d} onPress={() => { void haptica.tique(); escolherDesign(lugar, d); }} accessibilityRole="radio" accessibilityState={{ selected: agora === d }}
            accessibilityLabel={`${LUGARES[lugar].nome}: ${NOME_DO_DESIGN[d]}`}
            style={[styles.opcao, { backgroundColor: palette.surface, borderColor: agora === d ? palette.primary : palette.border, borderWidth: agora === d ? 2 : 1, padding: agora === d ? 9 : 10 }]}>
            <Miniatura lugar={lugar} design={d} />
            <Text variant="caption" color={agora === d ? palette.text : palette.textMuted} style={{ fontWeight: '600', textAlign: 'center' }}>{NOME_DO_DESIGN[d]}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const VERDE = ['#2B8B5C', '#0F4A31'] as const, AZUL = ['#3F7FE0', '#1C3F88'] as const, LARANJA = ['#E0803A', '#8C3C0E'] as const, ROXO = ['#7A5AD6', '#3B2583'] as const;

/** O lugar em miniatura: a forma é a mesma, muda só a pele. */
function Miniatura({ lugar, design }: { lugar: Lugar; design: Design }) {
  const { palette } = useTheme();
  const liso = design === 'basico';
  const peca = (chave: string, cores: readonly [string, string], estilo: object, botao = false) => (
    <View key={chave} style={[styles.peca, liso ? { backgroundColor: palette.surfaceRaised, borderColor: palette.border, borderWidth: 1 } : null, estilo]}>
      {liso ? null : <LinearGradient colors={cores} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
      <View style={{ width: '46%', height: 4, borderRadius: 2, backgroundColor: liso ? comAlfa(palette.text, 0.35) : '#FFFFFFB3' }} />
      {botao ? <View style={{ width: '34%', height: 7, borderRadius: 4, marginTop: 5, backgroundColor: liso ? palette.primary : '#FFFFFF' }} /> : null}
    </View>
  );
  if (lugar === 'icones') return (
    <View style={[styles.quadro, { alignItems: 'center', justifyContent: 'space-evenly' }]}>
      {(['home', 'music', 'bell', 'cloud'] as const).map((n) => <SvgXml key={n} xml={svgDoIcone(n, palette.primary, 24, liso ? 'basico' : 'colorido')} width={24} height={24} />)}
    </View>
  );
  if (lugar === 'lume') return <MiniaturaDoLume design={design} />;
  if (lugar === 'mesa') return (
    <View style={styles.quadro}>
      {peca('m', AZUL, { flex: 1 }, true)}
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
        {[VERDE, LARANJA, ROXO, AZUL].map((c, i) => peca(String(i), c, { width: '46%', height: 24, borderRadius: 7 }))}
      </View>
    </View>
  );
  return (
    <View style={styles.quadro}>
      {peca('a', lugar === 'widgets' ? AZUL : VERDE, { flex: 1.5 }, true)}
      <View style={{ flex: 1, gap: 4 }}>{peca('b', LARANJA, { flex: 1 })}{peca('c', ROXO, { flex: 1 })}</View>
    </View>
  );
}

function MiniaturaDoLume({ design }: { design: Design }) {
  const { palette } = useTheme();
  const pele = peleDoLume(design, palette);
  return (
    <View style={[styles.quadro, { borderRadius: 14, borderWidth: 1, borderColor: pele.borda, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }]}>
      <Ceu pele={pele} />
      <Selo tamanho={34} pele={pele} />
    </View>
  );
}

const styles = StyleSheet.create({
  opcao: { flex: 1, borderRadius: 18, gap: 8 },
  quadro: { height: 52, flexDirection: 'row', gap: 4 },
  peca: { borderRadius: 10, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 7 },
});
