import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { ateQuando, coresDaCapa, quandoFoi, reais, tempoJogado, type Topo as OTopo } from '../../lib/jogosTexto';
import type { Pairing } from '../../lib/pairing';
import type { RetratoJogos } from '../../lib/rpc';
import { useTheme } from '../../theme';
import { useColorido } from '../Icone';
import { Text, Toque } from '../ui';
import { Capa, useCapa } from './Capa';
import { FotoDaLoja, Grande, relevo, TINTA_ESCURA } from './pecas';

/** O que está acontecendo agora, com um botão só: o jogo aberto, o último jogado ou o de graça. */
export function Topo({ pairing, topo, jogando, ligado, semPc, onJogar, onFicha, onPegar }: {
  pairing: Pairing; topo: NonNullable<OTopo>; jogando: RetratoJogos['jogando']; ligado: boolean; /** Por que Jogar está desligado; null = está ligado. */ semPc: string | null;
  onJogar: (id: string) => void; onFicha: (id: string) => void; onPegar: (url: string) => void;
}) {
  const { palette } = useTheme(), colorido = useColorido();
  const g = topo.tipo === 'gratis' ? topo.jogo : null, j = topo.tipo === 'gratis' ? null : topo.jogo;
  const capa = useCapa(pairing, j?.id, ligado), { fundo, luz } = coresDaCapa(g ? ['#C93B80', '#6B43D8', '#2F6BDD'] : capa?.cores);
  const forte = colorido ? '#fff' : palette.text, fraco = colorido ? '#FFFFFFD9' : palette.textMuted;
  const agora = topo.tipo === 'jogando';
  const cima = g ? `De graça até ${ateQuando(g.fim)}` : agora ? 'Jogando agora' : topo.tipo === 'ultimo' ? 'Último jogado' : 'Pronto para jogar';
  const [dado, resto] = g ? (g.de ? [reais(g.de), 'nos outros dias'] : ['', 'Fica seu para sempre'])
    : agora && jogando?.ms ? [tempoJogado(jogando.ms), 'nesta partida'] : j!.semana ? [tempoJogado(j!.semana), 'esta semana'] : j!.total ? [tempoJogado(j!.total), 'no total']
      : j!.ultimaVez ? [quandoFoi(j!.ultimaVez), 'foi a última vez'] : ['', 'Ainda não jogado'];
  const cores = colorido ? { fundo: luz, tinta: TINTA_ESCURA } : undefined;
  return (
    <View style={[styles.topo, { backgroundColor: palette.surface }, relevo(palette)]}>
      {colorido ? <LinearGradient colors={fundo} locations={[0, 0.55, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.85, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
      <Toque escala={0.985} disabled={!j} onPress={() => j && onFicha(j.id)} accessibilityRole={j ? 'button' : 'text'} accessibilityLabel={`${cima}. ${(g ?? j)!.nome}. ${dado} ${resto}`} style={styles.linha}>
        <View style={styles.texto}>
          <View style={styles.cima}>
            {agora ? <View style={[styles.vivo, { backgroundColor: colorido ? luz : palette.success }]} /> : null}
            <Text variant="label" color={fraco} style={{ flexShrink: 1 }}>{cima}</Text>
          </View>
          <Text variant="title" color={forte} style={(g ?? j)!.nome.length > 22 ? styles.nomeLongo : styles.nome}>{(g ?? j)!.nome}</Text>
          <Text variant="body" color={fraco}>{dado ? <Text variant="bodyStrong" color={forte}>{`${dado} `}</Text> : null}{resto}</Text>
        </View>
        {g ? <FotoDaLoja url={g.imagem} style={[styles.capa, { aspectRatio: 3 / 4, borderRadius: 14 }]} /> : <Capa pairing={pairing} id={j!.id} nome={j!.nome} ligado={ligado} semNome style={styles.capa} />}
      </Toque>
      {g ? <Grande titulo="Pegar de graça" icone="gift" cores={cores} onPress={() => onPegar(g.url)} />
        : agora ? <Grande titulo="Ver o tempo" icone="clock" cores={cores} onPress={() => onFicha(j!.id)} />
          : <Grande titulo="Jogar no computador" icone="play" cores={cores} desligado={!!semPc} onPress={() => onJogar(j!.id)} />}
      {semPc && j && !agora ? <Text variant="caption" color={fraco} style={{ textAlign: 'center' }}>{semPc}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  topo: { borderRadius: 26, padding: 18, gap: 16, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  texto: { flex: 1, gap: 6 },
  cima: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  vivo: { width: 9, height: 9, borderRadius: 5 },
  nome: { fontSize: 29, lineHeight: 34 },
  nomeLongo: { fontSize: 22, lineHeight: 27 },
  capa: { width: '34%' },
});
