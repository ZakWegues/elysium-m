import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { haptica } from '../../lib/haptica';
import { abrirLume, useAjusteDoLume, useEstadoDoLume } from '../../lib/lume';
import { useTheme } from '../../theme';
import { GlassCircle } from '../ui/GlassSurface';

/** O Lume no topo, irmão da busca e dos Ajustes. Tocar abre o painel; segurar já abre ouvindo. */
export function BotaoDoLume() {
  const { palette } = useTheme();
  const { ligado } = useAjusteDoLume();
  const trabalhando = !!useEstadoDoLume(null, false)?.trabalhando;
  if (!ligado) return null;
  return (
    <GlassCircle size={40} accessibilityLabel={trabalhando ? 'Lume trabalhando. Toque para ver' : 'Lume. Toque para abrir, segure para falar'} pulsando={trabalhando} anel={trabalhando ? palette.primary : undefined}
      onPress={() => { void haptica.leve(); abrirLume('painel'); }} onLongPress={() => { void haptica.medio(); abrirLume('voz'); }}>
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Defs><LinearGradient id="setaDoTopo" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFE6AE" /><Stop offset="0.55" stopColor="#F0B955" /><Stop offset="1" stopColor="#C9762A" /></LinearGradient></Defs>
        <Path d="M4 3l16 7-7 2.5L10 20z" fill="url(#setaDoTopo)" stroke={palette.claro ? '#A8661F' : '#FFE6AE'} strokeWidth={0.8} strokeLinejoin="round" />
      </Svg>
    </GlassCircle>
  );
}
