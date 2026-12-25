import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { LUME, maiuscula, ORDEM_DO_LUME, placarDoJogo, quandoFoi, temAula, temForca } from '../../lib/jogosTexto';
import type { EstadoJogos } from '../../lib/jogos';
import type { EstadoDoLume, JogoDoLume } from '../../lib/rpc';
import { useTheme } from '../../theme';
import { CorCheia, useColorido } from '../Icone';
import { Sheet, Text, Toque } from '../ui';
import { Arte, Barra, Cartao, Grande, relevo, Titulo } from './pecas';

type Pedido = { jogo: JogoDoLume; ensinar: boolean; facil: boolean };
const FORCAS = [{ id: 'facil', nome: 'Fácil' }, { id: 'normal', nome: 'Normal' }] as const;

/** O que o Lume está fazendo no PC agora. */
export function LumeAgora({ lume, onVer, onParar }: { lume: EstadoDoLume; onVer: () => void; onParar: () => void }) {
  const { palette } = useTheme(), espera = lume.confirma || lume.pergunta;
  return (
    <Cartao style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 12 }} accessibilityLiveRegion="polite">
        <View style={[styles.vivo, { backgroundColor: palette.success }]} />
        <View style={{ flex: 1, gap: 2 }}><Text variant="bodyStrong">{lume.pedido || 'O Lume está jogando'}</Text><Text variant="caption">{espera || lume.agora || 'Mexer no mouse do PC faz ele parar.'}</Text></View>
      </View>
      <View style={styles.par}>
        <Grande titulo={espera ? 'Responder' : 'Ver a tela'} neutro onPress={onVer} style={{ flex: 1 }} />
        <Grande titulo="Parar" neutro onPress={onParar} style={{ flex: 1 }} />
      </View>
    </Cartao>
  );
}

/** Os nove jogos do Lume, em três colunas. */
export function ComLume({ placares, onAbrir }: { placares: EstadoJogos['placares']; onAbrir: (id: JogoDoLume) => void }) {
  const { palette } = useTheme(), colorido = useColorido(), { width, fontScale } = useWindowDimensions();
  const colunas = fontScale > 1.2 || width < 340 ? 2 : 3, lado = (width - 32 - 10 * (colunas - 1)) / colunas;
  return (
    <View style={styles.parte}>
      <Titulo texto="Jogar com o Lume" />
      <View style={styles.grade}>
        {ORDEM_DO_LUME.map((id) => {
          const p = placares[id];
          return (
            <Toque key={id} onPress={() => onAbrir(id)} accessibilityRole="button" accessibilityLabel={`${LUME[id].nome} com o Lume. ${placarDoJogo(id, p)}`}
              style={[styles.jogo, { width: lado, backgroundColor: palette.surface }, colorido ? null : relevo(palette)]}>
              {colorido ? <CorCheia cor={LUME[id].cor} raio={20} /> : null}
              <Arte nome={id} lado={62} />
              <Text variant="label" color={colorido ? '#fff' : palette.text} style={styles.nome}>{LUME[id].nome}</Text>
              {p ? <Text variant="micro" color={colorido ? '#FFFFFFD9' : palette.textMuted} style={{ textAlign: 'center' }}>{placarDoJogo(id, p)}</Text> : null}
            </Toque>
          );
        })}
      </View>
    </View>
  );
}

/** Por que a partida pedida daqui parou. */
export function LumeParou({ texto, onFechar }: { texto: string; onFechar: () => void }) {
  return (
    <Cartao style={{ gap: 14 }}>
      <View style={{ gap: 2 }} accessibilityLiveRegion="polite"><Text variant="bodyStrong">O Lume parou</Text><Text variant="caption">{texto}</Text></View>
      <Grande titulo="Fechar" neutro onPress={onFechar} />
    </Cartao>
  );
}

/** A ficha de um jogo do Lume: o placar, a força do adversário e o botão. */
export function FichaDoLume({ jogo, placares, semPc, onFechar, onPedir }: { jogo: JogoDoLume | null; placares: EstadoJogos['placares']; semPc: string | null; onFechar: () => void; onPedir: (p: Pedido) => void }) {
  const { palette } = useTheme(), colorido = useColorido();
  const [ultimo, setUltimo] = useState(jogo), [forca, setForca] = useState<'facil' | 'normal'>('normal');
  if (jogo && jogo !== ultimo) { setUltimo(jogo); setForca('normal'); }
  const id = jogo ?? ultimo, p = id ? placares[id] : undefined;
  const pedir = (ensinar: boolean) => id && onPedir({ jogo: id, ensinar, facil: temForca(id) && forca === 'facil' });
  return (
    <Sheet visivel={!!jogo} onFechar={onFechar} titulo={id ? `${LUME[id].nome} com o Lume` : undefined}>
      {id ? (
        <View style={{ gap: 14 }}>
          <View style={[styles.palco, { backgroundColor: palette.selecao }]}>{colorido ? <CorCheia cor={LUME[id].cor} raio={20} /> : null}<Arte nome={id} lado={112} /></View>
          <View style={{ gap: 2 }}>
            <Text variant="heading">{placarDoJogo(id, p).replace('Ganhou', 'O Lume ganhou')}</Text>
            <Text variant="caption">{p ? `${maiuscula(quandoFoi(p.ultima.em))}: ${p.ultima.texto}` : 'Ele joga na tela do PC, e você assiste daqui.'}</Text>
          </View>
          {temForca(id) ? <><Text variant="label" color={palette.textMuted}>Adversário</Text><Barra opcoes={FORCAS} valor={forca} onChange={setForca} rotulo="Força do adversário" /></> : null}
          <Grande titulo="Ver o Lume jogar" icone="play" desligado={!!semPc} onPress={() => pedir(false)} />
          {temAula(id) ? <Grande titulo="Me ensina" neutro desligado={!!semPc} onPress={() => pedir(true)} /> : null}
          <Text variant="caption" style={{ textAlign: 'center' }}>{semPc ?? 'Ele usa o mouse do PC. Mexa nele para parar.'}</Text>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  parte: { gap: 14 },
  par: { flexDirection: 'row', gap: 10 },
  vivo: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  jogo: { borderRadius: 20, overflow: 'hidden', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 6, gap: 4 },
  nome: { textAlign: 'center', fontWeight: '700', marginTop: 4 },
  palco: { borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', paddingVertical: 18 },
});
