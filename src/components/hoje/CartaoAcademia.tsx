import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { carregarAcademia, sincronizarAndamento, useAcademia } from '../../lib/academiaLocal';
import type { Pairing } from '../../lib/pairing';
import { diasTreinados } from '../../lib/semanaDeTreino';
import { esquecido, marcadas, naoMarcadas, relogio } from '../../lib/treinoAtivo';
import { corDaArea, useTheme } from '../../theme';
import { useAoReativar } from '../AbaViva';
import { parteDoTexto, parteDoTreino } from '../../lib/partesDoCorpo';
import { GradienteVivo, Text } from '../ui';
import { IconeDoCorpo } from '../academia/IconeDoCorpo';

/**
 * 22/12 — a Academia embaixo da música e do clima, na largura dos dois (o dono: "um bloco estilizado…
 * verde leve, não tudo verdão"). Um cartão só para tudo da Academia no Hoje: o treino do dia com o ✓,
 * o treino em andamento (tempo e descanso correndo) e o dia livre, com os dias treinados na semana.
 */
const LETRAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

export function CartaoAcademia({ pairing, treino, onAbrir, onMarcar }: {
  pairing: Pairing;
  treino: { id: string; nome: string; exercicios: number; feito: boolean } | null;
  onAbrir: () => void;
  onMarcar: (id: string, feito: boolean) => void;
}) {
  const { palette } = useTheme();
  const { ativo, copia } = useAcademia();
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => { void carregarAcademia().then(() => sincronizarAndamento(pairing)); }, [pairing]);
  useAoReativar(() => { setAgora(Date.now()); void sincronizarAndamento(pairing); });
  useEffect(() => {
    if (!ativo) return;
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [ativo]);

  const { cor, suave } = corDaArea('academia', palette);
  const claro = palette.claro;
  // O verde entra só como um banho sobre o fundo do tema.
  const fundo = claro ? (['#E6F3EB', '#DDEEE4', '#D3E9DC', '#CDE5D7'] as const) : (['#1E3029', '#1A2A24', '#172420', '#141F1C'] as const);
  const texto = claro ? '#143A29' : '#EAF6EF';
  const fraco = claro ? '#143A29B3' : '#EAF6EFB3';
  const sobre = claro ? '#FFFFFF' : '#10201A';

  const vez = copia?.treinos.find((t) => t.id === copia.vez) ?? copia?.treinos[0];
  const daFicha = copia?.treinos.find((t) => t.id === treino?.id);
  const nomes = (daFicha ?? (treino ? undefined : vez))?.exercicios.map((e) => e.nome).join(' · ');
  const dias = diasTreinados(copia?.historico ?? [], agora);
  const resta = ativo?.descansoAte ? ativo.descansoAte - agora : 0;
  const parado = ativo ? !!esquecido(ativo, agora) : false;
  const feitas = ativo ? marcadas(ativo) : 0;
  const total = ativo ? feitas + naoMarcadas(ativo) : 0;

  const titulo = ativo ? ativo.nome : treino ? treino.nome : vez ? `Próximo: ${vez.nome}` : 'Monte a sua ficha';
  const detalhe = ativo
    ? resta > 0 ? `Descanso ${relogio(resta)}` : parado ? 'Esqueceu de terminar?' : `${feitas} de ${total} séries`
    : treino?.feito ? 'Treino de hoje feito' : nomes ?? (treino ? `${treino.exercicios} exercício${treino.exercicios === 1 ? '' : 's'}` : 'Mande a foto ou o texto dela');
  const daVez = ativo ?? daFicha ?? (treino ? null : vez);
  const parte = daVez ? parteDoTreino(daVez, copia) : treino ? parteDoTexto(treino.nome) : null;
  const botao = ativo ? 'Continuar' : treino && !treino.feito ? 'Treinar' : null;

  return (
    <Animated.View entering={FadeIn.duration(260).delay(100)}>
      <Pressable onPress={onAbrir} accessibilityRole="button" accessibilityLabel={`Academia. ${titulo}. ${detalhe}. Abrir`}
        style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }], opacity: pressed ? 0.94 : 1 })}>
        <GradienteVivo fundo={fundo} brilho={[cor, claro ? '#8FD0AE' : '#3E8A68']} forca={claro ? 0.22 : 0.16} duracaoMs={14_000} ativo={!!ativo} style={[styles.cartao, { borderColor: suave }]}>
          <View style={styles.topo}>
            {parte ? null : <View style={[styles.icone, { backgroundColor: suave }]}><Feather name="activity" size={16} color={cor} /></View>}
            <Text variant="overline" color={cor} numberOfLines={1} style={{ flex: 1 }}>{ativo ? 'Treinando agora' : 'Academia'}</Text>
            {ativo ? <Text variant="numero" color={texto} style={{ fontSize: 20 }}>{relogio(agora - ativo.inicio)}</Text>
              : <Feather name="chevron-right" size={18} color={fraco} />}
          </View>

          <View style={styles.meio}>
            {!ativo && treino ? (
              <Pressable onPress={() => onMarcar(treino.id, !treino.feito)} hitSlop={12} accessibilityRole="checkbox" accessibilityState={{ checked: treino.feito }} accessibilityLabel={`${treino.nome} feito`}
                style={[styles.check, { borderColor: treino.feito ? cor : fraco, backgroundColor: treino.feito ? cor : 'transparent' }]}>
                {treino.feito && <Feather name="check" size={15} color={sobre} />}
              </Pressable>
            ) : null}
            {parte ? <IconeDoCorpo parte={parte} lado={48} /> : null}
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="subheading" color={texto} numberOfLines={1}>{titulo}</Text>
              <Text variant="caption" color={fraco} numberOfLines={1}>{detalhe}</Text>
            </View>
          </View>

          <View style={styles.pe}>
            <View style={styles.semana} accessible accessibilityLabel={`${dias.filter((d) => d.treinou).length} dias treinados nesta semana`}>
              {dias.map((d, i) => (
                <View key={i} style={styles.dia}>
                  <View style={[styles.bolinha, { backgroundColor: d.treinou ? cor : 'transparent', borderColor: d.treinou ? cor : d.hoje ? texto : `${texto}40` }]} />
                  <Text variant="micro" color={d.hoje ? texto : fraco} style={{ fontSize: 11, lineHeight: 14 }}>{LETRAS[i]}</Text>
                </View>
              ))}
            </View>
            {botao ? (
              <View style={[styles.botao, { backgroundColor: cor }]}>
                <Feather name="play" size={13} color={sobre} />
                <Text variant="label" color={sobre}>{botao}</Text>
              </View>
            ) : null}
          </View>
        </GradienteVivo>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cartao: { borderRadius: 22, borderWidth: 1, padding: 14, gap: 12, overflow: 'hidden' },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icone: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  meio: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  pe: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 36 },
  semana: { flexDirection: 'row', gap: 9 },
  dia: { alignItems: 'center', gap: 3 },
  bolinha: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  botao: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 16, borderRadius: 18 },
});
