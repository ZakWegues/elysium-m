import { StyleSheet, View } from 'react-native';
import { Icone } from '../Icone';
import { reagendarDescanso } from '../../lib/academiaLocal';
import { mudarSinais, ouvirSom, RITMOS, sentirVibracao, SONS, useSinais, type Sinais } from '../../lib/sinais';
import { corDaArea, useTheme } from '../../theme';
import { Button, ListGroup, ListRow, SegmentedControl, Text, Toque } from '../ui';

/** 22/12 — escolher o som e a vibração do treino. Tocar numa opção já mostra como é. */
export function SomEVibracao() {
  const { palette, tokens } = useTheme();
  const s = useSinais();
  const area = corDaArea('academia', palette);
  const mudar = (p: Partial<Sinais>) => { mudarSinais(p); reagendarDescanso(); };
  const opcao = (ligada: boolean) => [styles.opcao, { borderColor: ligada ? area.cor : palette.border, backgroundColor: ligada ? area.suave : 'transparent' }];
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <View style={{ gap: 10 }}>
        <Text variant="bodyStrong">Som do fim do descanso</Text>
        <View style={styles.grade} accessibilityRole="radiogroup">
          {SONS.map((o) => (
            <Toque key={o.id} onPress={() => { mudar({ som: o.id }); ouvirSom(o.id); }} accessibilityRole="radio" accessibilityState={{ selected: s.som === o.id }} accessibilityLabel={o.nome} style={opcao(s.som === o.id)}>
              <Icone name={o.id === 'nenhum' ? 'volume-x' : 'play'} size={13} color={s.som === o.id ? area.cor : palette.textMuted} aceso={s.som === o.id} />
              <Text variant="label" numberOfLines={1}>{o.nome}</Text>
            </Toque>
          ))}
        </View>
        {s.som !== 'nenhum' ? (
          <SegmentedControl rotulo="Volume do som" valor={s.volume} onChange={(volume) => { mudar({ volume }); ouvirSom(s.som, volume); }}
            opcoes={[{ id: 'baixo', rotulo: 'Baixo' }, { id: 'medio', rotulo: 'Médio' }, { id: 'alto', rotulo: 'Alto' }]} />
        ) : null}
        <Text variant="micro">Toca no volume de mídia, também no silencioso, e só abaixa a música na hora.</Text>
      </View>

      <View style={{ gap: 10 }}>
        <Text variant="bodyStrong">Vibração</Text>
        <SegmentedControl rotulo="Força da vibração" valor={s.forca} onChange={(forca) => { mudar({ forca }); sentirVibracao(s.ritmo, forca); }}
          opcoes={[{ id: 'sem', rotulo: 'Sem' }, { id: 'fraca', rotulo: 'Fraca' }, { id: 'media', rotulo: 'Média' }, { id: 'forte', rotulo: 'Forte' }]} />
        {s.forca !== 'sem' ? (
          <View style={styles.grade} accessibilityRole="radiogroup">
            {RITMOS.map((r) => (
              <Toque key={r.id} onPress={() => { mudar({ ritmo: r.id }); sentirVibracao(r.id); }} accessibilityRole="radio" accessibilityState={{ selected: s.ritmo === r.id }} accessibilityLabel={`Ritmo ${r.nome}`} style={[opcao(s.ritmo === r.id), styles.ritmo]}>
                <View style={styles.barras}>
                  {r.barras.map(([w, h], i) => <View key={i} style={{ width: w * 44, height: h * 16, borderRadius: 3, backgroundColor: s.ritmo === r.id ? area.cor : palette.textMuted }} />)}
                </View>
                <Text variant="label" numberOfLines={1}>{r.nome}</Text>
              </Toque>
            ))}
          </View>
        ) : null}
      </View>

      <ListGroup>
        <ListRow titulo="Contagem 3, 2, 1" detalhe="Um bipe por segundo antes de acabar" acessorio="switch" ligado={s.contagem} onToggle={(contagem) => { mudar({ contagem }); if (contagem) ouvirSom('contagem'); }} />
        <ListRow divisor titulo="Som ao marcar a série" acessorio="switch" ligado={s.serie} onToggle={(serie) => { mudar({ serie }); if (serie) ouvirSom('serie'); }} />
        <ListRow divisor titulo="Som de recorde" detalhe="Quando a carga passa a sua melhor" acessorio="switch" ligado={s.recorde} onToggle={(recorde) => { mudar({ recorde }); if (recorde) ouvirSom('recorde'); }} />
      </ListGroup>
      <Button title="Testar" icone="play" size="g" largo onPress={() => { ouvirSom(s.som); sentirVibracao(s.ritmo); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5 },
  ritmo: { flexDirection: 'column', justifyContent: 'center', width: '31.5%', minHeight: 66, paddingHorizontal: 6 },
  barras: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 18 },
});
