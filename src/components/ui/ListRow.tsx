import { Icone, type NomeDeIcone } from '../Icone';
import { ReactNode } from 'react';
import { View } from 'react-native';
import { corDaArea, useTheme, type Area } from '../../theme';
import { altura } from '../../theme/tokens';
import { Text } from './Text';
import { Toque } from './Toque';
import { VidroSwitch } from './VidroSwitch';

/**
 * 20/12 (sistema de design) — a linha de lista e de Ajustes (56 px): ícone (na cor da área),
 * título, detalhe embaixo, valor à direita e o acessório (seta, switch, check ou nada).
 * `perigo` pinta de vermelho (zona de perigo). `divisor` põe a linha fina em cima.
 */
export function ListRow({ icone, area, titulo, detalhe, valor, acessorio = 'nenhum', ligado, onPress, onToggle, perigo, divisor, esquerda, direita, linhas = 1 }: {
  icone?: NomeDeIcone;
  area?: Area;
  titulo: string;
  detalhe?: string;
  valor?: string;
  acessorio?: 'seta' | 'switch' | 'check' | 'nenhum';
  ligado?: boolean;
  onPress?: () => void;
  onToggle?: (v: boolean) => void;
  perigo?: boolean;
  divisor?: boolean;
  esquerda?: ReactNode;
  direita?: ReactNode;
  /** Quantas linhas o título pode ter (2 para título de vídeo ou de obra). */
  linhas?: number;
}) {
  const { palette } = useTheme();
  const a = area ? corDaArea(area, palette) : null;
  const corIcone = perigo ? palette.error : a ? a.cor : palette.textMuted;
  const conteudo = (
    <>
      {esquerda}
      {icone && !esquerda && (
        <View style={{ width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: perigo ? palette.errorSoft : a ? a.suave : palette.selecao }}>
          <Icone name={icone} size={17} color={corIcone} area={!!a && !perigo} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text variant="body" color={perigo ? palette.error : palette.text} numberOfLines={linhas}>{titulo}</Text>
        {detalhe ? <Text variant="caption" numberOfLines={2}>{detalhe}</Text> : null}
      </View>
      {valor ? <Text variant="caption" numberOfLines={1} style={{ maxWidth: '45%', textAlign: 'right' }}>{valor}</Text> : null}
      {direita}
      {acessorio === 'seta' && <Icone name="chevron-right" size={18} color={palette.textFaint} />}
      {acessorio === 'check' && ligado && <Icone name="check" size={19} color={palette.primary} />}
      {/* 21/12: o mesmo switch de vidro do resto do app (o do sistema destoava). */}
      {acessorio === 'switch' && <VidroSwitch value={!!ligado} onValueChange={(v) => onToggle?.(v)} accessibilityLabel={titulo} />}
    </>
  );
  const estilo = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: altura.linha, paddingVertical: 8, borderTopWidth: divisor ? 1 : 0, borderTopColor: palette.divisor };
  if (acessorio === 'switch') {
    return (
      <Toque onPress={() => onToggle?.(!ligado)} haptico="tique" accessibilityRole="switch" accessibilityState={{ checked: !!ligado }} style={estilo}>{conteudo}</Toque>
    );
  }
  if (!onPress) return <View style={estilo}>{conteudo}</View>;
  return <Toque onPress={onPress} escala={0.985} accessibilityRole="button" accessibilityLabel={`${titulo}${valor ? `: ${valor}` : ''}`} style={estilo}>{conteudo}</Toque>;
}

/** Um grupo de linhas num cartão (o "bloco" dos Ajustes e das listas). */
export function ListGroup({ children }: { children: ReactNode }) {
  const { palette } = useTheme();
  return <View style={{ backgroundColor: palette.surface, borderRadius: 16, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 14 }}>{children}</View>;
}
