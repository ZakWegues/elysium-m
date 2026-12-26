import { View } from 'react-native';
import { CorCheia, Icone, useColorido } from '../Icone';
import { Figura } from '../Desenho';
import { fraseDoMes, type ResumoDoMes } from '../../lib/academiaExtras';
import { COR_DA_AREA } from '../../lib/formasDosIcones';
import { mostrarNumero } from '../../lib/numeros';
import { useTheme } from '../../theme';
import { raioDe } from '../../theme/tokens';
import { Text } from '../ui';

/** 26/12: o mês na Academia: o volume, contra o mês passado até o mesmo dia, e os recordes. */
export function CartaoDoMes({ r }: { r: ResumoDoMes }) {
  const { palette } = useTheme(), cheio = useColorido();
  const cor = cheio ? '#fff' : palette.text, fraca = cheio ? '#FFFFFFE6' : palette.textMuted, frase = fraseDoMes(r);
  return (
    <View style={{ borderRadius: raioDe.cartao, overflow: 'hidden', padding: 17, gap: 14, backgroundColor: palette.surface, borderWidth: cheio ? 0 : 1, borderColor: palette.border }}>
      {cheio ? <CorCheia cor={COR_DA_AREA.academia} raio={raioDe.cartao} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Figura nome="taca" lado={60} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="label" color={fraca}>{r.mes} · {r.treinos} {r.treinos === 1 ? 'treino' : 'treinos'}</Text>
          <Text variant="numero" color={cor} style={{ fontSize: 30, lineHeight: 36 }} numberOfLines={1} adjustsFontSizeToFit>{r.volume.toLocaleString('pt-BR')} kg</Text>
          {frase ? <Text variant="caption" color={fraca}>{frase}</Text> : null}
        </View>
      </View>
      {r.recordes.slice(0, 3).map((x) => (
        <View key={x.exercicio} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icone name="award" size={18} color={cheio ? '#fff' : palette.primary} />
          <Text variant="body" color={cor} numberOfLines={1} style={{ flex: 1 }}>{x.exercicio}</Text>
          <Text variant="label" color={cor} style={{ fontVariant: ['tabular-nums'] }}>{mostrarNumero(x.antes)} → {mostrarNumero(x.kg)} kg</Text>
        </View>
      ))}
      {r.recordes.length > 3 ? <Text variant="caption" color={fraca}>e mais {r.recordes.length - 3} {r.recordes.length === 4 ? 'recorde' : 'recordes'}</Text> : null}
    </View>
  );
}
