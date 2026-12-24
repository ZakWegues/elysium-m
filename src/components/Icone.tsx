import React, { createContext, useContext, useId } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useDesign, type Lugar } from '../lib/designs';
import { camadas, CORES_DO_ICONE, FORMAS, temIcone, TINTA, type Forma, type NomeDeIcone } from '../lib/formasDosIcones';
import { useTheme } from '../theme';

export type { NomeDeIcone };
/** De que lugar é o design dos ícones daqui para baixo. Sem isto, vale o do resto do app. */
export const LugarDosIcones = createContext<Lugar>('icones');

/**
 * 24/12 — o ícone do app inteiro, da família própria. No Básico tem uma cor, a que veio. No Colorido
 * usa a cor do assunto, menos em cima de botão ou cartão cheio e quando a cor quer dizer algo (erro,
 * deu certo): aí fica na que veio. `aceso={false}`: desligado, sem cor. `area`: a cor que veio é a da área, só enfeite, e o Colorido pode trocar.
 */
export const Icone = React.memo(function Icone({ name, size = 20, color, aceso = true, area = false, style }: { name: NomeDeIcone; size?: number; color?: string; aceso?: boolean; area?: boolean; style?: StyleProp<ViewStyle> }) {
  const { palette } = useTheme(), colorido = useDesign(useContext(LugarDosIcones)) === 'colorido', id = useId();
  // O nome pode vir do PC ou de um atalho guardado.
  const nome: NomeDeIcone = temIcone(name) ? name : 'zap', cor = color ?? palette.text;
  const forma: Forma = FORMAS[nome];
  const vivo = colorido && aceso && !!forma.cor && (area || [palette.text, palette.textMuted, palette.textFaint, palette.primary, palette.accent].includes(cor));
  const tinta = (c: string) => (c === TINTA ? cor : c === 'luz' ? `url(#${id}l)` : c === 'deg' ? `url(#${id}g)` : c);
  const partes = camadas(nome, vivo ? 'colorido' : 'basico'), deg = CORES_DO_ICONE[forma.cor ?? 'azul'];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {partes.some((p) => p.cheio === 'luz') ? (
        <Defs>
          <LinearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#fff" stopOpacity={0.45} /><Stop offset="0.5" stopColor="#fff" stopOpacity={0} /><Stop offset="1" stopColor="#000" stopOpacity={0.16} /></LinearGradient>
          {vivo ? <LinearGradient id={`${id}g`} x1="0.15" y1="0" x2="0.6" y2="1"><Stop offset="0" stopColor={deg[0]} /><Stop offset="1" stopColor={deg[1]} /></LinearGradient> : null}
        </Defs>
      ) : null}
      {partes.map((p, i) => <Path key={i} d={p.d} fill={p.cheio ? tinta(p.cheio) : 'none'} stroke={p.traco ? tinta(p.traco) : 'none'} strokeWidth={p.largura} strokeLinecap="round" strokeLinejoin="round" opacity={p.opaco ?? 1} />)}
    </Svg>
  );
});
