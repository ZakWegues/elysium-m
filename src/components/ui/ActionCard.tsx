import { CorCheia, Icone, Ladrilho, useColorido, type NomeDeIcone } from '../Icone';
import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { useTheme, type Area } from '../../theme';
import { COR_DA_AREA } from '../../lib/formasDosIcones';
import { raioDe } from '../../theme/tokens';
import { Text } from './Text';
import { Toque } from './Toque';

/**
 * 20/12 (sistema de design) — a porta de entrada de um fluxo (Treinar, Matemática, Começar o
 * treino). Ícone na cor da área, título, uma linha de detalhe e a seta. `destaque` põe a borda
 * dourada (o "da vez"); `selo` é a etiqueta pequena ao lado do título ("Hoje"); `rodape` aceita um
 * botão de largura toda (o "Começar" do cartão do treino).
 * 24/12: no Colorido, o que tem desenho (a porta de uma atividade) fica na cor cheia da área; item de
 * lista, com ícone, continua na superfície.
 */
export function ActionCard({ area, icone, figura, titulo, detalhe, onPress, destaque, selo, rodape, compacto, style }: {
  area?: Area;
  icone?: NomeDeIcone;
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
  const { palette } = useTheme(), cheio = useColorido() && !!figura && !!area;
  const corpo = (
    <View style={{ flexDirection: compacto ? 'column' : 'row', alignItems: compacto ? 'flex-start' : 'center', gap: 12 }}>
      {figura ?? (icone && <Ladrilho name={icone} area={area} lado={40} tamanho={19} />)}
      <View style={{ flex: compacto ? undefined : 1, gap: 2, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text variant="bodyStrong" color={cheio ? '#fff' : undefined} numberOfLines={2} style={{ flexShrink: 1 }}>{titulo}</Text>
          {selo ? <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: cheio ? '#FFFFFF33' : palette.primarySoft }}><Text variant="micro" color={cheio ? '#fff' : palette.primary} style={{ fontWeight: '700' }}>{selo}</Text></View> : null}
        </View>
        {detalhe ? <Text variant="caption" color={cheio ? '#FFFFFFE6' : undefined} numberOfLines={2}>{detalhe}</Text> : null}
      </View>
      {onPress && !compacto && !rodape ? <Icone name="chevron-right" size={18} color={cheio ? '#FFFFFFB3' : palette.textFaint} /> : null}
    </View>
  );
  const caixa: StyleProp<ViewStyle> = [{ backgroundColor: palette.surface, borderRadius: raioDe.cartao, borderWidth: destaque ? 1.5 : 1, borderColor: destaque ? palette.primary : palette.border, padding: 16, gap: 14 }, cheio && { overflow: 'hidden', borderWidth: 0, padding: 17 }, style];
  const fundo = cheio ? <CorCheia cor={COR_DA_AREA[area]} raio={raioDe.cartao} /> : null;
  if (!onPress) return <View style={caixa}>{fundo}{corpo}{rodape}</View>;
  return (
    <Toque onPress={onPress} accessibilityRole="button" accessibilityLabel={`${titulo}${detalhe ? `. ${detalhe}` : ''}`} style={caixa}>
      {fundo}
      {corpo}
      {rodape}
    </Toque>
  );
}
