import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, SvgXml } from 'react-native-svg';
import { useAcademia } from '../../lib/academiaLocal';
import { posicaoDoSol } from '../../lib/ceu';
import { CORES_DA_CENA, LUZ_DA_CENA, type EntradaPalco } from '../../lib/palco';
import { ARTES_DO_TEMPO, fundoDoTempo, tempoDaInicio } from '../../lib/palcoArte';
import { parteDoTreino, type Parte } from '../../lib/partesDoCorpo';
import type { Clima } from '../../lib/rpc';
import { diasTreinados } from '../../lib/semanaDeTreino';
import { marcadas, naoMarcadas } from '../../lib/treinoAtivo';
import { useTheme } from '../../theme';
import { paletaViva } from '../../widgets/icones';
import type { MusicaAgora } from '../hoje/CartoesAgora';
import { Text } from '../ui';
import { BRANCO, BRANCO_FRACO, Colorido, CorpoSolto, Titulo } from './pecas';

/** 22/12 — clima, música e academia dos "Widgets coloridos": cor cheia, desenho com volume e letra grossa. */

/** O tempo desenhado, na cor da hora. A borda acompanha o sol, do nascer ao pôr. */
export function ClimaColorido({ c, onAbrir }: { c: Clima | null; onAbrir: () => void }) {
  if (!c) {
    return (
      <Colorido cores={['#7FA6D2', '#5079AB', '#30527F']} luz="#FFE3A1" onPress={onAbrir} rotulo="Abrir a previsão do tempo" style={styles.meio}>
        <Titulo texto="Lá fora" cor={BRANCO_FRACO} />
        <Text variant="label" color={BRANCO}>Toque para ver o tempo</Text>
      </Colorido>
    );
  }
  const d = new Date(), min = d.getHours() * 60 + d.getMinutes(), t = tempoDaInicio(c.icone, c.descricao, min, c.nascer, c.porDoSol);
  return (
    <Colorido cores={t.cores} luz="#FFE3A1" medida={posicaoDoSol(min, c.nascer, c.porDoSol) ?? undefined} onPress={onAbrir} style={styles.meio}
      rotulo={`Tempo: ${Math.round(c.temperatura)} graus, ${c.descricao}. Abrir a previsão`}
      fundo={<>
        <View style={StyleSheet.absoluteFill} pointerEvents="none"><SvgXml xml={fundoDoTempo(t.arte)} width="100%" height="100%" /></View>
        <View style={styles.arte} pointerEvents="none"><SvgXml xml={ARTES_DO_TEMPO[t.arte]} width={86} height={86} /></View>
      </>}>
      <Titulo texto="Lá fora" cor={BRANCO_FRACO} />
      <View>
        <Text variant="display" color={BRANCO} style={styles.temp}>{Math.round(c.temperatura)}°</Text>
        <Text variant="label" color={BRANCO} numberOfLines={1}>{c.descricao.charAt(0).toUpperCase() + c.descricao.slice(1)}</Text>
        <Text variant="caption" color={BRANCO_FRACO} numberOfLines={1}>máx {Math.round(c.max)}° · mín {Math.round(c.min)}°</Text>
      </View>
      {c.horas?.length ? (
        <View style={styles.horas}>
          {c.horas.slice(0, 4).map((h) => (
            <View key={h.hora} style={styles.hora}>
              <Text variant="micro" color={BRANCO_FRACO}>{h.hora}h</Text>
              <SvgXml xml={ARTES_DO_TEMPO[tempoDaInicio(h.icone, h.chuva ? 'chuva' : '', h.hora * 60, c.nascer, c.porDoSol).arte]} width={24} height={24} />
              <Text variant="caption" color={BRANCO} style={{ fontWeight: '700' }}>{Math.round(h.temp)}°</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Colorido>
  );
}

/** A capa bem desfocada é o fundo. */
export function MusicaColorida({ m, onAbrir, onPlay, onPular }: { m: MusicaAgora | null; onAbrir: () => void; onPlay: () => void; onPular: (op: 'skip' | 'previous') => void }) {
  const { palette } = useTheme();
  const cores = paletaViva(m?.cores?.length ? m.cores : [m?.cor], palette.primary).fundo;
  return (
    <Colorido cores={[cores[0]!, cores[1] ?? cores[0]!, cores[2] ?? cores[0]!]} luz={BRANCO} onPress={onAbrir} rotulo={m ? `Tocando ${m.faixa}, ${m.artista}. Abrir o player` : 'Abrir o player de música'} style={styles.meio}
      fundo={m?.arte ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Image source={{ uri: m.arte }} blurRadius={28} style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.5 }] }]} resizeMode="cover" />
          <LinearGradient colors={['#0A081040', '#0A0810A6']} style={StyleSheet.absoluteFill} />
        </View>
      ) : null}>
      {/* A capa com o disco saindo dela: para fora tocando, guardado parado. */}
      <View style={styles.disco} pointerEvents="none">
        <Svg width={72} height={72} viewBox="0 0 72 72" style={{ position: 'absolute', top: 4, left: m?.tocando ? 44 : 14 }}>
          <Circle cx={36} cy={36} r={36} fill="#17141B" />
          <Path d="M36 36L62 11A36 36 0 0 1 71 28zM36 36L10 61A36 36 0 0 1 1 44z" fill="#fff" opacity={0.16} />
          {[29, 23].map((r) => <Circle key={r} cx={36} cy={36} r={r} fill="none" stroke="#fff" strokeOpacity={0.1} strokeWidth={1} />)}
          <Circle cx={36} cy={36} r={13} fill={cores[1] ?? cores[0]} />
          <Circle cx={36} cy={36} r={13} fill="#fff" opacity={0.45} />
          <Circle cx={36} cy={36} r={3} fill="#17141B" />
        </Svg>
        {m?.arte ? <Image source={{ uri: m.arte }} style={styles.capa} /> : <View style={[styles.capa, { backgroundColor: cores[0], alignItems: 'center', justifyContent: 'center' }]}><Feather name="music" size={30} color={BRANCO} /></View>}
      </View>
      <View>
        <Text variant="label" color={BRANCO} numberOfLines={1} style={{ fontSize: 16, lineHeight: 21, fontWeight: '700' }}>{m?.faixa ?? 'Nada tocando'}</Text>
        <Text variant="caption" color={BRANCO_FRACO} numberOfLines={1}>{m ? `${m.artista}${m.fonte === 'pc' ? ', no PC' : ''}` : 'Toque para escolher'}</Text>
      </View>
      {m && (
        <View style={styles.controles}>
          <Pressable onPress={() => onPular('previous')} accessibilityRole="button" accessibilityLabel="Anterior" style={styles.pular}><Feather name="skip-back" size={23} color={BRANCO} /></Pressable>
          <Pressable onPress={onPlay} accessibilityRole="button" accessibilityLabel={m.tocando ? 'Pausar' : 'Tocar'} style={({ pressed }) => [styles.play, { transform: [{ scale: pressed ? 0.94 : 1 }] }]}><Feather name={m.tocando ? 'pause' : 'play'} size={23} color="#16181D" /></Pressable>
          <Pressable onPress={() => onPular('skip')} accessibilityRole="button" accessibilityLabel="Próxima" style={styles.pular}><Feather name="skip-forward" size={23} color={BRANCO} /></Pressable>
        </View>
      )}
    </Colorido>
  );
}

/** O treino da vez ou o que está em andamento, com a semana embaixo. */
export function AcademiaColorida({ entrada, onAbrir }: { entrada: EntradaPalco; onAbrir: () => void }) {
  const { copia, ativo } = useAcademia();
  const t = entrada.treino, feitas = ativo ? marcadas(ativo) : 0, total = ativo ? feitas + naoMarcadas(ativo) : 0;
  const parte = (ativo ? parteDoTreino(ativo, copia) : (t?.parte as Parte | null | undefined)) ?? null;
  const dias = diasTreinados(copia?.historico ?? [], entrada.agora), treinou = dias.filter((d) => d.treinou).length;
  const nome = ativo?.nome ?? t?.nome ?? 'Monte a sua ficha';
  const detalhe = ativo ? `${feitas} de ${total} séries` : t ? (t.feito ? 'Treino de hoje feito' : `${t.exercicios} ${t.exercicios === 1 ? 'exercício' : 'exercícios'}`) : 'Mande a foto ou o texto dela';
  const cores = CORES_DA_CENA.treino, luz = LUZ_DA_CENA.treino;
  return (
    <Colorido cores={cores} luz={luz} medida={ativo ? feitas / Math.max(1, total) : undefined} onPress={onAbrir} rotulo={`Academia. ${nome}. ${detalhe}. ${treinou} dias treinados nesta semana. Abrir`} style={{ minHeight: 140, justifyContent: 'space-between' }}
      fundo={parte ? <><CorpoSolto parte={parte} lado={166} style={{ right: -4, top: -4 }} /><LinearGradient pointerEvents="none" colors={[`${cores[1]}CC`, `${cores[1]}00`]} start={{ x: 0.4, y: 0 }} end={{ x: 0.75, y: 0 }} style={StyleSheet.absoluteFill} /></> : null}>
      <Text variant="label" color={BRANCO_FRACO}>{ativo ? 'Treinando agora' : 'Academia'}</Text>
      <View style={{ maxWidth: '58%', gap: 3 }}>
        <Text variant="subheading" color={BRANCO} numberOfLines={2} style={{ fontSize: 19, lineHeight: 23, fontWeight: '700' }}>{nome}</Text>
        <Text variant="caption" color={BRANCO_FRACO} numberOfLines={1}>{detalhe}</Text>
      </View>
      {/* A semana: um traço por dia, cheio quando treinou. */}
      <View style={styles.semana}>
        {dias.map((d, i) => <View key={i} style={[styles.dia, { backgroundColor: d.treinou ? luz : d.hoje ? '#FFFFFF8C' : '#FFFFFF38' }]} />)}
      </View>
    </Colorido>
  );
}

const styles = StyleSheet.create({
  meio: { minHeight: 214, justifyContent: 'space-between' },
  arte: { position: 'absolute', right: 2, top: 26 },
  temp: { fontSize: 42, lineHeight: 47, fontWeight: '700' },
  horas: { flexDirection: 'row', justifyContent: 'space-between' },
  hora: { alignItems: 'center' },
  disco: { height: 80 },
  capa: { width: 80, height: 80, borderRadius: 9 },
  controles: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pular: { width: 42, height: 48, alignItems: 'center', justifyContent: 'center' },
  play: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#FFFFFFE8', alignItems: 'center', justifyContent: 'center' },
  semana: { flexDirection: 'row', gap: 5, maxWidth: '58%' },
  dia: { flex: 1, height: 6, borderRadius: 3 },
});
