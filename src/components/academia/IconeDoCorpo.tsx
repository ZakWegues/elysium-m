import Feather from '@expo/vector-icons/Feather';
import { Image, View, type ImageSourcePropType } from 'react-native';
import type { Parte } from '../../lib/partesDoCorpo';
import { corDaArea, useTheme } from '../../theme';

const IMAGEM: Record<Parte, ImageSourcePropType> = {
  peito: require('../../../assets/corpo/peito.webp'),
  costas: require('../../../assets/corpo/costas.webp'),
  trapezio: require('../../../assets/corpo/trapezio.webp'),
  ombros: require('../../../assets/corpo/ombros.webp'),
  biceps: require('../../../assets/corpo/biceps.webp'),
  triceps: require('../../../assets/corpo/triceps.webp'),
  abdomen: require('../../../assets/corpo/abdomen.webp'),
  gluteos: require('../../../assets/corpo/gluteos.webp'),
  quadriceps: require('../../../assets/corpo/quadriceps.webp'),
  posteriores: require('../../../assets/corpo/posteriores.webp'),
  adutores: require('../../../assets/corpo/adutores.webp'),
  panturrilhas: require('../../../assets/corpo/panturrilhas.webp'),
  cardio: require('../../../assets/corpo/cardio.webp'),
};

/**
 * 22/12: a parte do corpo com volume e o músculo aceso (o dono não quer ícone chapado). Sem parte
 * reconhecida fica o ícone da Academia. É enfeite: o nome ao lado já diz tudo ao leitor de tela.
 */
export function IconeDoCorpo({ parte, lado = 44 }: { parte: Parte | null; lado?: number }) {
  const { palette } = useTheme();
  const { cor, suave } = corDaArea('academia', palette);
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={{ width: lado, height: lado, borderRadius: Math.round(lado * 0.28), overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: suave }}>
      {parte ? <Image source={IMAGEM[parte]} style={{ width: lado, height: lado }} resizeMode="cover" fadeDuration={0} />
        : <Feather name="activity" size={Math.round(lado * 0.44)} color={cor} />}
    </View>
  );
}
