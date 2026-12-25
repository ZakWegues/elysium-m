import { useEffect } from 'react';
import { View } from 'react-native';
import { atualizarJogos, carregarJogos, useJogos } from '../../lib/jogos';
import type { Tam } from '../../lib/gradeInicio';
import { coresDaCapa, oDoTopo, quandoFoi, reais, tempoJogado } from '../../lib/jogosTexto';
import type { Pairing } from '../../lib/pairing';
import { Figura } from '../Desenho';
import { Colorido, usePele } from '../inicio/pecas';
import { Text } from '../ui';
import { Capa, useCapa } from './Capa';

/** O card da Início: o último jogo, com um dado, ou o de graça da semana. */
export function JogosNaInicio({ pairing, online, tam, onAbrir }: { pairing: Pairing; online: boolean; tam: Tam; onAbrir: () => void }) {
  const e = useJogos(), { forte, fraco } = usePele(), topo = oDoTopo(e.meus, e.ofertas.gratis, online), j = topo && topo.tipo !== 'gratis' ? topo.jogo : null;
  const capa = useCapa(pairing, j?.id, online), { fundo, luz } = coresDaCapa(j ? capa?.cores : ['#C93B80', '#6B43D8']);
  useEffect(() => { void (online ? atualizarJogos(pairing) : carregarJogos()); }, [pairing, online]);
  const nome = topo ? topo.jogo.nome : 'Jogos';
  const dado = !topo ? 'Os seus e os de graça' : topo.tipo === 'gratis' ? (topo.jogo.de ? `De graça, custa ${reais(topo.jogo.de)}` : 'De graça agora') : topo.tipo === 'jogando' ? 'Jogando agora'
    : j!.semana ? `${tempoJogado(j!.semana)} esta semana` : j!.ultimaVez ? `Jogado ${quandoFoi(j!.ultimaVez)}` : 'Pronto para jogar';
  const largo = tam === 'l';
  return (
    <Colorido cores={fundo} luz={luz} onPress={onAbrir} rotulo={`Jogos. ${nome}. ${dado}. Abrir`} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ flex: 1, gap: 2, alignSelf: largo ? 'center' : 'flex-end' }}>
        <Text variant="subheading" color={forte} numberOfLines={largo ? 2 : 3} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: largo ? 19 : 15, lineHeight: largo ? 24 : 19, fontWeight: '700' }}>{nome}</Text>
        <Text variant="caption" color={fraco} numberOfLines={2}>{dado}</Text>
      </View>
      {!largo ? null : j ? <Capa pairing={pairing} id={j.id} nome={j.nome} ligado={online} semNome style={{ width: 54, borderRadius: 10 }} /> : <Figura nome="controle" lado={66} />}
    </Colorido>
  );
}
