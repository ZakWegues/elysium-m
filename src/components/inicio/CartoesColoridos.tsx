import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useAcademia } from '../../lib/academiaLocal';
import { posicaoDoSol } from '../../lib/ceu';
import type { Tam } from '../../lib/gradeInicio';
import { CORES_DA_CENA, LUZ_DA_CENA, type EntradaPalco } from '../../lib/palco';
import { ARTES_DO_TEMPO, fundoDoTempo, tempoDaInicio } from '../../lib/palcoArte';
import { parteDoTreino, type Parte } from '../../lib/partesDoCorpo';
import type { Clima } from '../../lib/rpc';
import { diasTreinados } from '../../lib/semanaDeTreino';
import { marcadas, naoMarcadas } from '../../lib/treinoAtivo';
import { Text } from '../ui';
import { teclaDe } from '../../lib/teclas';
import { Colorido, CorpoSolto, usePele } from './pecas';

/** 22/12 — clima, academia e o card pequeno: desenho com volume e letra grossa, na pele do design escolhido. */

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** O tempo desenhado, na cor da hora. A borda acompanha o sol, do nascer ao pôr. */
export function ClimaColorido({ c, tam, onAbrir }: { c: Clima | null; tam: Tam; onAbrir: () => void }) {
  const { basico, forte, fraco } = usePele();
  if (!c) {
    return (
      <Colorido cores={['#7FA6D2', '#5079AB', '#30527F']} luz="#FFE3A1" onPress={onAbrir} rotulo="Abrir a previsão do tempo" style={{ justifyContent: 'flex-end' }}
        fundo={<View style={{ position: 'absolute', right: 2, top: 4 }} pointerEvents="none"><SvgXml xml={ARTES_DO_TEMPO.nuvem} width={tam === 'p' || tam === 'l' ? 72 : 100} height={tam === 'p' || tam === 'l' ? 72 : 100} /></View>}>
        <Text variant="label" color={forte} style={{ fontSize: 16, fontWeight: '700' }}>Ver o tempo</Text>
      </Colorido>
    );
  }
  const d = new Date(), min = d.getHours() * 60 + d.getMinutes(), t = tempoDaInicio(c.icone, c.descricao, min, c.nascer, c.porDoSol);
  const graus = `${Math.round(c.temperatura)}°`, faixa = `${Math.round(c.max)}° · ${Math.round(c.min)}°`;
  const lado = tam === 'g' ? 116 : tam === 'm' ? 88 : 68;
  const horas = (n: number, icone: number) => (c.horas?.length ? (
    <View style={styles.horas}>
      {c.horas.slice(0, n).map((h) => (
        <View key={h.hora} style={styles.hora}>
          <Text variant="micro" color={fraco}>{h.hora}h</Text>
          <SvgXml xml={ARTES_DO_TEMPO[tempoDaInicio(h.icone, h.chuva ? 'chuva' : '', h.hora * 60, c.nascer, c.porDoSol).arte]} width={icone} height={icone} />
          <Text variant="caption" color={forte} style={{ fontWeight: '700' }}>{Math.round(h.temp)}°</Text>
        </View>
      ))}
    </View>
  ) : null);
  return (
    <Colorido cores={t.cores} luz="#FFE3A1" medida={posicaoDoSol(min, c.nascer, c.porDoSol) ?? undefined} onPress={onAbrir}
      style={tam === 'l' ? { flexDirection: 'row', alignItems: 'center', gap: 14 } : { justifyContent: 'space-between' }}
      rotulo={`Tempo: ${graus}, ${c.descricao}. Máxima ${Math.round(c.max)}, mínima ${Math.round(c.min)}. Abrir a previsão`}
      fundo={<>
        {!basico && <View style={StyleSheet.absoluteFill} pointerEvents="none"><SvgXml xml={fundoDoTempo(t.arte)} width="100%" height="100%" /></View>}
        {tam !== 'l' && <View style={{ position: 'absolute', right: tam === 'g' ? 16 : 4, top: tam === 'm' ? 20 : 8 }} pointerEvents="none"><SvgXml xml={ARTES_DO_TEMPO[t.arte]} width={lado} height={lado} /></View>}
      </>}>
      {tam === 'l' ? (
        <>
          <View><SvgXml xml={ARTES_DO_TEMPO[t.arte]} width={lado} height={lado} /></View>
          <View><Text variant="display" color={forte} style={styles.temp}>{graus}</Text><Text variant="caption" color={fraco}>{faixa}</Text></View>
          <View style={{ flex: 1 }}>{horas(3, 26)}</View>
        </>
      ) : tam === 'p' ? (
        <>
          <Text variant="display" color={forte} style={styles.temp}>{graus}</Text>
          <Text variant="label" color={forte}>{faixa}</Text>
        </>
      ) : (
        <>
          <View style={{ maxWidth: tam === 'g' ? '62%' : undefined }}>
            <Text variant="display" color={forte} style={tam === 'g' ? styles.tempG : styles.temp}>{graus}</Text>
            <View style={tam === 'm' ? { marginTop: 34 } : undefined}>
              <Text variant="label" color={forte} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>{maiuscula(c.descricao)}</Text>
              <Text variant="caption" color={fraco}>{faixa}</Text>
            </View>
          </View>
          {horas(tam === 'g' ? 6 : 4, tam === 'g' ? 32 : 24)}
        </>
      )}
    </Colorido>
  );
}

const LETRAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
/** O treino da vez ou o que está em andamento, com a semana embaixo. */
export function AcademiaColorida({ entrada, tam, onAbrir }: { entrada: EntradaPalco; tam: Tam; onAbrir: () => void }) {
  const { copia, ativo } = useAcademia();
  const t = entrada.treino, feitas = ativo ? marcadas(ativo) : 0, total = ativo ? feitas + naoMarcadas(ativo) : 0;
  const parte = (ativo ? parteDoTreino(ativo, copia) : (t?.parte as Parte | null | undefined)) ?? null;
  const dias = diasTreinados(copia?.historico ?? [], entrada.agora), treinou = dias.filter((d) => d.treinou).length;
  const nome = ativo?.nome ?? t?.nome ?? 'Monte a sua ficha';
  const detalhe = ativo ? `${feitas} de ${total} séries` : t ? (t.feito ? 'Feito hoje' : `${t.exercicios} ${t.exercicios === 1 ? 'exercício' : 'exercícios'}`) : 'Pela foto ou pelo texto';
  const { forte, fraco, trilho, meio, ...pele } = usePele(), cores = pele.cores(CORES_DA_CENA.treino), luz = pele.luz(LUZ_DA_CENA.treino);
  const p = tam === 'p', m = tam === 'm', g = tam === 'g', lado = g ? 232 : m ? 170 : p ? 128 : 140;
  return (
    <Colorido cores={cores} luz={luz} medida={ativo ? feitas / Math.max(1, total) : undefined} onPress={onAbrir} rotulo={`Academia. ${nome}. ${detalhe}. ${treinou} dias treinados nesta semana. Abrir`}
      style={{ justifyContent: m || g ? 'flex-end' : 'space-between', gap: 8 }}
      fundo={parte ? <>
        <CorpoSolto parte={parte} lado={lado} style={{ right: p ? -26 : m ? 0 : -4, top: p ? -14 : m ? -10 : -6 }} />
        <LinearGradient pointerEvents="none" colors={[`${cores[1]}00`, `${cores[1]}F2`]} start={m ? { x: 0, y: 0.3 } : { x: p ? 1 : 0.8, y: 0 }} end={m ? { x: 0, y: 0.75 } : { x: p ? 0.25 : 0.42, y: 0 }} style={StyleSheet.absoluteFill} />
      </> : null}>
      <View style={{ maxWidth: m ? '100%' : p ? '78%' : '60%', gap: 2, flexGrow: p || tam === 'l' ? 1 : 0, justifyContent: 'center' }}>
        <Text variant="subheading" color={forte} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: g ? 24 : p ? 15 : 17.5, lineHeight: g ? 29 : p ? 19 : 22, fontWeight: '700' }}>{nome}</Text>
        {!p && <Text variant="caption" color={fraco}>{detalhe}</Text>}
      </View>
      {/* A semana: um traço por dia, cheio quando treinou. */}
      <View style={[styles.semana, (tam === 'l' || g) && { maxWidth: '60%' }]}>
        {dias.map((d, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            {g && <Text variant="micro" color={d.hoje ? forte : fraco}>{LETRAS[i]}</Text>}
            <View style={[styles.dia, g && { height: 9, borderRadius: 5 }, { backgroundColor: d.treinou ? luz : d.hoje ? meio : trilho }]} />
          </View>
        ))}
      </View>
    </Colorido>
  );
}

/** Um card qualquer no tamanho pequeno: um dado, uma linha e o desenho, na cor dele. */
export function Miudo({ icone, cores, valor, texto, onPress }: { icone: keyof typeof Feather.glyphMap; cores: readonly [string, string, string]; valor?: string; texto: string; onPress: () => void }) {
  const { basico, forte } = usePele();
  return (
    <Colorido cores={cores} luz={forte} onPress={onPress} rotulo={`${valor ? `${valor}, ` : ''}${texto}. Abrir`} style={{ justifyContent: 'flex-end', gap: 0, padding: 13 }}
      fundo={basico ? <View pointerEvents="none" style={styles.desenho}><SvgXml xml={teclaDe(icone).xml} width={44} height={44} /></View> : <>
        <View pointerEvents="none" style={styles.brilho} />
        <Feather name={icone} size={62} color="#FFFFFF" style={styles.icone} />
      </>}>
      {valor ? <Text variant="numero" color={forte} numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 25, lineHeight: 30 }}>{valor}</Text> : null}
      <Text variant="label" color={forte} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={valor ? undefined : { fontSize: 16, lineHeight: 21, fontWeight: '700' }}>{texto}</Text>
    </Colorido>
  );
}

const styles = StyleSheet.create({
  temp: { fontSize: 40, lineHeight: 46, fontWeight: '700' },
  tempG: { fontSize: 56, lineHeight: 62, fontWeight: '700' },
  horas: { flexDirection: 'row', justifyContent: 'space-between' },
  hora: { alignItems: 'center' },
  semana: { flexDirection: 'row', gap: 5 },
  dia: { alignSelf: 'stretch', height: 6, borderRadius: 3 },
  brilho: { position: 'absolute', right: -34, top: -44, width: 130, height: 130, borderRadius: 65, backgroundColor: '#FFFFFF1F' },
  icone: { position: 'absolute', right: -8, top: -6, opacity: 0.5 },
  desenho: { position: 'absolute', right: 12, top: 12 },
});
