import { View } from 'react-native';
import { Markdown } from '../../components/Markdown';
import { Text } from '../../components/ui';
import { useTheme } from '../../theme';

/** Texto de estudo: cada `## título` vira uma seção com respiro, em vez de um bloco só. */
export function Texto({ texto }: { texto: string }) {
  const { palette } = useTheme();
  const partes = texto.trim().split(/^## +/m).map((p) => p.trim()).filter(Boolean);
  const comecaComTitulo = texto.trim().startsWith('## ');
  return (
    <View style={{ gap: 22 }}>
      {partes.map((p, i) => {
        const [titulo, ...resto] = p.split('\n');
        if (i === 0 && !comecaComTitulo) return <Markdown key={i} texto={p} cor={palette.text} />;
        return (
          <View key={i} style={{ gap: 10 }}>
            <Text variant="subheading" accessibilityRole="header">{titulo}</Text>
            <Markdown texto={resto.join('\n').trim()} cor={palette.text} />
          </View>
        );
      })}
    </View>
  );
}
