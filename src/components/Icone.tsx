import { LinearGradient as Degrade } from 'expo-linear-gradient';
import React, { createContext, useContext, useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useDesign, type Lugar } from '../lib/designs';
import { camadas, CHEIAS, COR_DA_AREA, CORES_DO_ICONE, FORMAS, temIcone, TINTA, type CorDoIcone, type Forma, type NomeDeIcone } from '../lib/formasDosIcones';
import { comAlfa, useTheme, type Area } from '../theme';

export type { NomeDeIcone };
/** De que lugar é o design dos ícones daqui para baixo. Sem isto, vale o do resto do app. */
export const LugarDosIcones = createContext<Lugar>('icones');

/**
 * 24/12 — o ícone do app inteiro, da família própria. No Básico tem uma cor, a que veio. No Colorido
 * usa a cor do assunto, menos em cima de botão ou cartão cheio e quando a cor quer dizer algo (erro,
 * deu certo): aí fica na que veio. `aceso={false}`: desligado, sem cor. `area`: no Colorido, a cor da área no lugar da do assunto.
 */
export const Icone = React.memo(function Icone({ name, size = 20, color, aceso = true, area, style }: { name: NomeDeIcone; size?: number; color?: string; aceso?: boolean; area?: Area; style?: StyleProp<ViewStyle> }) {
  const { palette } = useTheme(), colorido = useDesign(useContext(LugarDosIcones)) === 'colorido', id = useId();
  // O nome pode vir do PC ou de um atalho guardado.
  const nome: NomeDeIcone = temIcone(name) ? name : 'zap', cor = color ?? palette.text;
  const forma: Forma = FORMAS[nome];
  const vivo = colorido && aceso && !!forma.cor && (area || [palette.text, palette.textMuted, palette.textFaint, palette.primary, palette.accent].includes(cor));
  const tinta = (c: string) => (c === TINTA ? cor : c === 'luz' ? `url(#${id}l)` : c === 'deg' ? `url(#${id}g)` : c);
  const partes = camadas(nome, vivo ? 'colorido' : 'basico', area && COR_DA_AREA[area]), deg = CORES_DO_ICONE[area ? COR_DA_AREA[area] : forma.cor ?? 'azul'];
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

/** Os ícones daqui para baixo estão no Colorido? */
export const useColorido = () => useDesign(useContext(LugarDosIcones)) === 'colorido';

/** A cor cheia do Colorido, com a luz no alto e a sombra no pé. O pai corta os cantos. */
export function CorCheia({ cor, raio }: { cor: CorDoIcone; raio: number }) {
  return (
    <>
      <Degrade pointerEvents="none" colors={CHEIAS[cor]} start={{ x: 0.1, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: raio, borderWidth: 1, borderColor: '#FFFFFF1F', borderTopColor: '#FFFFFF66', borderBottomColor: '#00000040' }]} />
    </>
  );
}

/**
 * O quadradinho atrás do ícone, nas listas e cartões. Básico: a superfície do tema com relevo leve
 * e o ícone da cor do texto. Colorido: cor cheia da área, ou do próprio ícone, com relevo e o ícone branco.
 */
export function Ladrilho({ name, area, perigo = false, lado = 32, tamanho = 17 }: { name: NomeDeIcone; area?: Area; perigo?: boolean; lado?: number; tamanho?: number }) {
  const { palette } = useTheme(), colorido = useColorido(), raio = lado * 0.29;
  const cor: CorDoIcone = perigo ? 'vermelho' : area ? COR_DA_AREA[area] : (temIcone(name) && (FORMAS[name] as Forma).cor) || 'grafite';
  return (
    <View style={{ width: lado, height: lado, borderRadius: raio, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: perigo ? palette.errorSoft : palette.selecao, ...(colorido ? null : { borderWidth: 1, borderColor: 'transparent', borderTopColor: comAlfa('#ffffff', palette.claro ? 0.7 : 0.14), borderBottomColor: comAlfa('#000000', palette.claro ? 0.08 : 0.28) }) }}>
      {colorido ? <CorCheia cor={cor} raio={raio} /> : null}
      <View><Icone name={name} size={tamanho} color={colorido ? '#fff' : perigo ? palette.error : palette.text} /></View>
    </View>
  );
}
