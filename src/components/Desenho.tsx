import React from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { DESENHOS, desenhoDoEmoji } from '../lib/desenhos';
import { ARTES } from '../lib/palcoArte';
import { Text } from './ui';

/** Um desenho da família pelo nome (atalhos, modos e cartões de ação). */
export const Figura = React.memo(function Figura({ nome, lado }: { nome: keyof typeof DESENHOS | keyof typeof ARTES; lado: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SvgXml xml={nome in DESENHOS ? DESENHOS[nome as keyof typeof DESENHOS] : ARTES[nome as keyof typeof ARTES]} width={lado} height={lado} />
    </View>
  );
});

/** 23/12 — o desenho com volume do tipo de plano ou hábito. Emoji escolhido por ele, sem desenho, continua emoji. */
export const Desenho = React.memo(function Desenho({ emoji, lado }: { emoji: string; lado: number }) {
  const xml = desenhoDoEmoji(emoji);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {xml ? <SvgXml xml={xml} width={lado} height={lado} /> : <Text style={{ fontSize: lado * 0.8, lineHeight: lado * 1.1 }}>{emoji}</Text>}
    </View>
  );
});
