import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type { EstadoJogos } from '../../lib/jogos';
import { dadoDoJogo, dataCurta, espaco, LOJAS, maiuscula, meusJogos, POUCOS, quandoFoi, tempoJogado, type Ordem } from '../../lib/jogosTexto';
import type { Pairing } from '../../lib/pairing';
import type { JogoNaTela } from '../../lib/rpc';
import { useTheme } from '../../theme';
import { Icone } from '../Icone';
import { Button, Sheet, Text, TextField, Toque } from '../ui';
import { Capa } from './Capa';
import { Arte, Barra, Cartao, Grande, Titulo, Vazio } from './pecas';

const DE_UMA_VEZ = 12;
const ORDENS = [{ id: 'ultimo', nome: 'Último jogado' }, { id: 'mais', nome: 'Mais jogado' }] as const;

/** Os jogos do PC, em capas. Poucos viram uma lista, sem repetir o do topo. */
export function MeusJogos({ pairing, e, ligado, topo, onFicha, onAchado }: {
  pairing: Pairing; e: EstadoJogos; ligado: boolean; topo?: string; onFicha: (id: string) => void; onAchado: (id: string, sim: boolean) => void;
}) {
  const { palette } = useTheme(), { width, fontScale } = useWindowDimensions();
  const [busca, setBusca] = useState(''), [ordem, setOrdem] = useState<Ordem>('ultimo'), [todos, setTodos] = useState(false), [fora, setFora] = useState(false);
  const jogos = e.meus!.jogos, guardados = jogos.filter((j) => j.escondido).length, visiveis = jogos.length - guardados, escondidos = fora && guardados > 0;
  const lista = meusJogos(jogos, { busca, ordem, escondidos, topo }), mostra = todos || busca.trim() ? lista : lista.slice(0, DE_UMA_VEZ), quantos = escondidos ? guardados : visiveis;
  const colunas = fontScale > 1.2 || width < 340 ? 2 : 3, lado = (width - 32 - 12 * (colunas - 1)) / colunas, achado = ligado ? e.meus!.achados[0] : undefined;
  if (!lista.length && !guardados && !achado && visiveis <= 1 && !busca) return null;
  return (
    <View style={styles.parte}>
      {lista.length || busca || escondidos ? <Titulo texto={escondidos ? 'Fora da lista' : lista.length < quantos && quantos <= POUCOS && !busca ? 'Os outros' : 'Meus jogos'} numero={quantos > POUCOS || escondidos ? quantos : undefined} /> : null}
      {visiveis > 8 && !escondidos ? <TextField value={busca} onChangeText={setBusca} placeholder="Procurar nos meus jogos" accessibilityLabel="Procurar nos meus jogos" maxLength={60} returnKeyType="search" style={{ minHeight: 50 }} /> : null}
      {quantos > POUCOS && !busca ? <Barra opcoes={ORDENS} valor={ordem} onChange={setOrdem} rotulo="Ordem" /> : null}
      {achado ? (
        <Cartao style={{ gap: 12 }}>
          <View style={{ gap: 2 }}><Text variant="bodyStrong">{achado.nome} é um jogo?</Text><Text variant="caption">{achado.pasta}</Text></View>
          <View style={styles.par}>
            <Grande titulo="Não" neutro onPress={() => onAchado(achado.id, false)} style={{ flex: 1 }} />
            <Grande titulo="Sim" neutro onPress={() => onAchado(achado.id, true)} style={{ flex: 1 }} />
          </View>
        </Cartao>
      ) : null}
      {busca && !lista.length ? <Vazio arte={null} titulo="Nada com esse nome" texto="Tente só um pedaço do nome." />
        : quantos <= POUCOS && !busca ? mostra.map((j) => (
          <Toque key={j.id} escala={0.985} onPress={() => onFicha(j.id)} accessibilityRole="button" accessibilityLabel={`${j.nome}. ${dadoDoJogo(j, ordem, ligado)}. Abrir a ficha`}>
            <Cartao style={styles.linha}>
              <Capa pairing={pairing} id={j.id} nome={j.nome} ligado={ligado} semNome style={{ width: 54, borderRadius: 10 }} />
              <View style={{ flex: 1, gap: 3 }}><Text variant="bodyStrong">{j.nome}</Text><Text variant="caption">{dadoDoJogo(j, ordem, ligado)}</Text></View>
              {j.favorito ? <Icone name="star" size={18} color={palette.primary} /> : null}
              <Icone name="chevron-right" size={20} color={palette.textMuted} />
            </Cartao>
          </Toque>
        )) : (
          <View style={styles.grade}>
            {mostra.map((j) => (
              <Toque key={j.id} onPress={() => onFicha(j.id)} accessibilityRole="button" accessibilityLabel={`${j.nome}. ${dadoDoJogo(j, ordem, ligado)}${j.favorito ? '. Favorito' : ''}. Abrir a ficha`} style={{ width: lado, gap: 4 }}>
                <Capa pairing={pairing} id={j.id} nome={j.nome} ligado={ligado} />
                {j.favorito ? <View style={[styles.estrela, { backgroundColor: palette.surface }]}><Icone name="star" size={15} color={palette.primary} /></View> : null}
                <Text variant="label" style={{ marginTop: 5 }}>{j.nome}</Text>
                <Text variant="micro" color={ligado && j.aberto ? palette.success : undefined}>{dadoDoJogo(j, ordem, ligado)}</Text>
              </Toque>
            ))}
          </View>
        )}
      {lista.length > mostra.length ? <Grande titulo={`Ver todos os ${lista.length}`} neutro onPress={() => setTodos(true)} /> : null}
      {guardados && !busca ? <Button title={escondidos ? 'Voltar aos meus jogos' : `Fora da lista: ${guardados}`} variant="ghost" style={{ alignSelf: 'center' }} onPress={() => setFora(!escondidos)} /> : null}
    </View>
  );
}

/** A ficha de um jogo: o tempo grande, quatro dados e um botão. */
export function FichaDoJogo({ pairing, jogo: j, contaDesde, ligado, semPc, onFechar, onJogar, onMarcar }: {
  pairing: Pairing; jogo: JogoNaTela | null; contaDesde: number | null; ligado: boolean; semPc: string | null; onFechar: () => void; onJogar: (id: string) => void; onMarcar: (j: JogoNaTela, muda: { favorito?: boolean; escondido?: boolean }) => void;
}) {
  // Enquanto a folha desce, segura o último jogo: quem chama já limpou o dele.
  const [ultimo, setUltimo] = useState(j);
  if (j && j !== ultimo) setUltimo(j);
  const x = j ?? ultimo;
  return (
    <Sheet visivel={!!j} onFechar={onFechar} titulo={x?.nome}>
      {x ? (
        <View style={{ gap: 14 }}>
          <View style={styles.ficha}>
            <Capa pairing={pairing} id={x.id} nome={x.nome} ligado={ligado} semNome style={{ width: 104 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="title" style={{ fontSize: 30, lineHeight: 36 }}>{x.total ? tempoJogado(x.total) : 'Sem tempo'}</Text>
              <Text variant="caption">{!x.total ? 'Conta a partir da próxima vez' : contaDesde ? `de jogo, desde ${dataCurta(contaDesde)}` : 'de jogo'}</Text>
            </View>
          </View>
          <View style={styles.dados}>
            <Dado valor={x.semana ? tempoJogado(x.semana) : 'Nada'} nome="esta semana" />
            <Dado valor={x.ultimaVez ? maiuscula(quandoFoi(x.ultimaVez)) : 'Nunca'} nome="última vez" />
            <Dado valor={x.bytes ? espaco(x.bytes) : 'Não sei'} nome="no disco" />
            <Dado valor={LOJAS[x.loja] ?? 'No PC'} nome="de onde veio" />
          </View>
          <Grande titulo={ligado && x.aberto ? 'Aberto agora no computador' : 'Jogar no computador'} icone={ligado && x.aberto ? undefined : 'play'} desligado={!!semPc || (ligado && x.aberto)} onPress={() => onJogar(x.id)} />
          {semPc ? <Text variant="caption" style={{ textAlign: 'center' }}>{semPc}</Text> : (
            <View style={styles.par}>
              <Grande titulo={x.favorito ? 'Desfavoritar' : 'Favoritar'} neutro onPress={() => onMarcar(x, { favorito: !x.favorito })} style={styles.meio} />
              <Grande titulo={x.escondido ? 'Pôr na lista' : 'Tirar da lista'} neutro onPress={() => onMarcar(x, { escondido: !x.escondido })} style={styles.meio} />
            </View>
          )}
        </View>
      ) : null}
    </Sheet>
  );
}
function Dado({ valor, nome }: { valor: string; nome: string }) {
  const { palette } = useTheme();
  return <View style={[styles.dado, { backgroundColor: palette.selecao }]}><Text variant="bodyStrong">{valor}</Text><Text variant="micro">{nome}</Text></View>;
}

/** Nenhum jogo instalado, ou nunca houve resposta do PC. */
export const SemJogos = ({ conhece, onDenovo }: { conhece: boolean; onDenovo: () => void }) => (
  <Vazio arte={<Arte nome="controle" lado={120} />} titulo={conhece ? 'Nenhum jogo no PC ainda' : 'Os seus jogos estão no PC'}
    texto={conhece ? 'Instale um pela Steam, Epic, Xbox ou Riot e ele aparece sozinho.' : 'Ligue o PC uma vez e a lista fica guardada aqui.'}>
    <Grande titulo="Procurar de novo" icone="refresh-cw" neutro onPress={onDenovo} style={{ alignSelf: 'stretch' }} />
  </Vazio>
);

const styles = StyleSheet.create({
  parte: { gap: 14 },
  par: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  meio: { flexGrow: 1, flexBasis: 140 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, paddingRight: 14 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 18 },
  estrela: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  ficha: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  dados: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dado: { flexGrow: 1, flexBasis: '45%', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11, gap: 1 },
});
