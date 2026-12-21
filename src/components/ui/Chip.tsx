import Feather from '@expo/vector-icons/Feather';
import { View } from 'react-native';
import { corDaArea, useTheme, type Area } from '../../theme';
import { Text } from './Text';
import { Toque } from './Toque';

/**
 * 20/12 (sistema de design) — chip é filtro ou etiqueta, NUNCA ação (ação é `Button`/`ActionCard`).
 * · `filtro`: liga/desliga, cor de seleção neutra (não dourado);
 * · `etiqueta`: só mostra; com `area`, pega o matiz dela; com `tom`, a cor de estado.
 */
export function Chip({ rotulo, tipo = 'etiqueta', ligado, onPress, area, tom, icone }: {
  rotulo: string;
  tipo?: 'filtro' | 'etiqueta';
  ligado?: boolean;
  onPress?: () => void;
  area?: Area;
  tom?: 'sucesso' | 'aviso' | 'erro' | 'info';
  icone?: keyof typeof Feather.glyphMap;
}) {
  const { palette } = useTheme();
  if (tipo === 'filtro') {
    return (
      <Toque onPress={onPress} haptico="tique" accessibilityRole="checkbox" accessibilityState={{ checked: !!ligado }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: ligado ? palette.selecaoBorda : palette.border, backgroundColor: ligado ? palette.selecao : 'transparent' }}>
        {ligado && <Feather name="check" size={14} color={palette.text} />}
        <Text variant="label" color={ligado ? palette.text : palette.textMuted}>{rotulo}</Text>
      </Toque>
    );
  }
  const estado = tom === 'sucesso' ? [palette.success, palette.successSoft] : tom === 'aviso' ? [palette.warning, palette.warningSoft] : tom === 'erro' ? [palette.error, palette.errorSoft] : tom === 'info' ? [palette.info, palette.infoSoft] : null;
  const a = area ? corDaArea(area, palette) : null;
  const [cor, fundo] = estado ?? (a ? [a.cor, a.suave] : [palette.textMuted, palette.selecao]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: fundo }}>
      {icone && <Feather name={icone} size={12} color={cor} />}
      <Text variant="micro" color={cor} style={{ fontWeight: '600' }}>{rotulo}</Text>
    </View>
  );
}
