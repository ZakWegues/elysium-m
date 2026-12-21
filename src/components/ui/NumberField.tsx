import Feather from '@expo/vector-icons/Feather';
import { useRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useTheme } from '../../theme';
import { haptica } from '../../lib/haptica';
import { passar } from '../../lib/numeros';

export { lerNumero, mostrarNumero, passar } from '../../lib/numeros';

/**
 * 20/12 (sistema de design) — campo de número (kg, repetições, minutos): seleciona tudo ao focar
 * (o número novo substitui o antigo), teclado numérico e, com `passo`, os botões − e + (segurar
 * repete). `placeholder` mostra o valor sugerido em cinza (o "anterior").
 */
export function NumberField({ valor, onChange, passo, decimal = false, placeholder, rotulo, largura = 64, min = 0, max = 9999, destaque }: {
  valor: string;
  onChange: (v: string) => void;
  passo?: number;
  decimal?: boolean;
  placeholder?: string;
  rotulo: string;
  largura?: number;
  min?: number;
  max?: number;
  destaque?: boolean;
}) {
  const { palette } = useTheme();
  const repetir = useRef<ReturnType<typeof setInterval> | null>(null);
  const atual = useRef(valor);
  atual.current = valor;
  const mexer = (d: number) => { const v = passar(atual.current || placeholder || '0', d, min, max); atual.current = v; onChange(v); void haptica.tique(); };
  const parar = () => { if (repetir.current) clearInterval(repetir.current); repetir.current = null; };
  const botao = (d: number) => passo ? (
    <Pressable onPress={() => mexer(d)} onLongPress={() => { parar(); repetir.current = setInterval(() => mexer(d), 110); }} onPressOut={parar}
      accessibilityRole="button" accessibilityLabel={`${d > 0 ? 'Mais' : 'Menos'} ${String(Math.abs(d)).replace('.', ',')} em ${rotulo}`} hitSlop={4}
      style={({ pressed }) => ({ width: 30, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: pressed ? palette.selecao : 'transparent' })}>
      <Feather name={d > 0 ? 'plus' : 'minus'} size={15} color={palette.textMuted} />
    </Pressable>
  ) : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {botao(-(passo ?? 0))}
      <TextInput value={valor} onChangeText={(t) => onChange(t.replace(decimal ? /[^\d,.]/g : /\D/g, ''))} keyboardType={decimal ? 'decimal-pad' : 'number-pad'} selectTextOnFocus maxLength={6}
        placeholder={placeholder} placeholderTextColor={palette.textFaint} accessibilityLabel={rotulo}
        style={{ width: largura, height: 40, borderRadius: 8, textAlign: 'center', fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'], color: destaque ? palette.primary : palette.text, backgroundColor: palette.selecao, paddingVertical: 0 }} />
      {botao(passo ?? 0)}
    </View>
  );
}
