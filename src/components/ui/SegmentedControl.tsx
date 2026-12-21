import { View } from 'react-native';
import { useTheme } from '../../theme';
import { Text } from './Text';
import { Toque } from './Toque';

/**
 * 20/12 (sistema de design) — escolher 1 entre 2 a 4 (Fuvest/Enem/Provão, Dia/Semana). É o que
 * substitui as pílulas de seleção soltas: fica claro que é uma escolha só, não vários botões.
 */
export function SegmentedControl<T extends string>({ opcoes, valor, onChange, rotulo }: {
  opcoes: readonly { id: T; rotulo: string }[];
  valor: T;
  onChange: (id: T) => void;
  rotulo?: string;
}) {
  const { palette } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={rotulo}
      style={{ flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: palette.selecao, gap: 3 }}>
      {opcoes.map((o) => {
        const on = o.id === valor;
        return (
          <Toque key={o.id} onPress={() => onChange(o.id)} haptico="tique" accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? palette.surface : 'transparent', borderWidth: on ? 1 : 0, borderColor: palette.border }}>
            <Text variant="label" color={on ? palette.text : palette.textMuted}>{o.rotulo}</Text>
          </Toque>
        );
      })}
    </View>
  );
}
