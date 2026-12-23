import React from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { desenhoDoEmoji } from '../lib/desenhos';
import { Text } from './ui';

/** 23/12 — o desenho com volume do tipo de plano ou hábito. Emoji escolhido por ele, sem desenho, continua emoji. */
export const Desenho = React.memo(function Desenho({ emoji, lado }: { emoji: string; lado: number }) {
  const xml = desenhoDoEmoji(emoji);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {xml ? <SvgXml xml={xml} width={lado} height={lado} /> : <Text style={{ fontSize: lado * 0.8, lineHeight: lado * 1.1 }}>{emoji}</Text>}
    </View>
  );
});
