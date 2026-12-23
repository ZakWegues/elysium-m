import Feather from '@expo/vector-icons/Feather';
import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { corDaArea, useTheme, type Area } from '../../theme';
import { raioDe } from '../../theme/tokens';
import { Text } from './Text';
import { Toque } from './Toque';

/**
 * 20/12 (sistema de design) — a porta de entrada de um fluxo (Treinar, Matemática, Começar o
 * treino). Ícone na cor da área, título, uma linha de detalhe e a seta. `destaque` põe a borda
 * dourada (o "da vez"); `selo` é a etiqueta pequena ao lado do título ("Hoje"); `rodape` aceita um
 * botão de largura toda (o "Começar" do cartão do treino).
 */
export function ActionCard({ area, icone, figura, titulo, detalhe, onPress, destaque, selo, rodape, compacto, style }: {
  area?: Area;
  icone?: keyof typeof Feather.glyphMap;
  /** 22/12: um desenho no lugar do ícone de linha (a parte do corpo do treino). */
  figura?: ReactNode;
  titulo: string;
  detalhe?: string;
  onPress?: () => void;
  destaque?: boolean;
  selo?: string;
  rodape?: ReactNode;
  compacto?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useTheme();
  const a = area ? corDaArea(area, palette) : { cor: palette.primary, suave: palette.primarySoft };
  const corpo = (
    <View style={{ flexDirection: compacto ? 'column' : 'row', alignItems: compacto ? 'flex-start' : 'center', gap: 12 }}>
      {figura ?? (icone && (
        <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: a.suave }}>
          <Feather name={icone} size={19} color={a.cor} />
        </View>
      ))}
      <View style={{ flex: compacto ? undefined : 1, gap: 2, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text variant="bodyStrong" numberOfLines={2} style={{ flexShrink: 1 }}>{titulo}</Text>
          {selo ? <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: palette.primarySoft }}><Text variant="micro" color={palette.primary} style={{ fontWeight: '700' }}>{selo}</Text></View> : null}
        </View>
        {detalhe ? <Text variant="caption" numberOfLines={2}>{detalhe}</Text> : null}
      </View>
      {onPress && !compacto && !rodape ? <Feather name="chevron-right" size={18} color={palette.textFaint} /> : null}
    </View>
  );
  const caixa: StyleProp<ViewStyle> = [{ backgroundColor: palette.surface, borderRadius: raioDe.cartao, borderWidth: destaque ? 1.5 : 1, borderColor: destaque ? palette.primary : palette.border, padding: 16, gap: 14 }, style];
  if (!onPress) return <View style={caixa}>{corpo}{rodape}</View>;
  return (
    <Toque onPress={onPress} accessibilityRole="button" accessibilityLabel={`${titulo}${detalhe ? `. ${detalhe}` : ''}`} style={caixa}>
      {corpo}
      {rodape}
    </Toque>
  );
}
