import { useState } from 'react';
import { View } from 'react-native';
import { alvoPadrao, type SeriesDoMusculo } from '../../lib/academiaExtras';
import { lerNumero, mostrarNumero } from '../../lib/numeros';
import { parteDoTexto } from '../../lib/partesDoCorpo';
import { corDaArea, useTheme } from '../../theme';
import { Button, NumberField, Text, Toque } from '../ui';
import { IconeDoCorpo } from './IconeDoCorpo';

/**
 * 21/12 — séries por músculo: cada barra vai até o fim da faixa dele; o traço marca onde a faixa
 * começa. Laranja = ainda falta; verde = na faixa; amarelo = passou.
 */
function Barra({ m }: { m: SeriesDoMusculo }) {
  const { palette } = useTheme();
  const cor = m.estado === 'abaixo' ? corDaArea('musculo', palette).cor : m.estado === 'acima' ? palette.warning : palette.success;
  const max = Math.max(m.alvo[1], m.series), p = (n: number) => `${(n / max) * 100}%` as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible
      accessibilityLabel={`${m.musculo}: ${mostrarNumero(m.series)} séries, faixa de ${m.alvo[0]} a ${m.alvo[1]}, ${m.falta ? `faltam ${mostrarNumero(m.falta)}` : m.estado}`}>
      <IconeDoCorpo parte={parteDoTexto(m.musculo)} lado={32} />
      <Text variant="label" numberOfLines={1} style={{ width: 86, textTransform: 'capitalize' }}>{m.musculo}</Text>
      <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: palette.selecao }}>
        <View style={{ width: p(m.series), height: 8, borderRadius: 4, backgroundColor: cor }} />
        <View style={{ position: 'absolute', left: p(m.alvo[0]), top: -3, width: 2, height: 14, borderRadius: 1, backgroundColor: palette.textMuted }} />
      </View>
      <Text variant="micro" numberOfLines={1} style={{ width: 72, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
        <Text variant="label" color={palette.text}>{mostrarNumero(m.series)}</Text> / {m.alvo[0]}–{m.alvo[1]}
      </Text>
    </View>
  );
}

/** As barras. Sem `onAlvo` só mostra; com ele, tocar abre a faixa para mudar. */
export function Musculos({ lista, onAlvo }: { lista: SeriesDoMusculo[]; onAlvo?: (musculo: string, alvo: [number, number] | null) => void }) {
  const { palette } = useTheme();
  const [aberto, setAberto] = useState<string | null>(null);
  if (!onAlvo) return <View style={{ gap: 10 }}>{lista.map((m) => <Barra key={m.musculo} m={m} />)}</View>;
  return (
    <View>
      {lista.map((m, i) => (
        <View key={m.musculo} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: palette.divisor }}>
          <Toque onPress={() => setAberto(aberto === m.musculo ? null : m.musculo)} escala={0.985} accessibilityRole="button" accessibilityLabel={`Mudar a faixa de ${m.musculo}`} accessibilityState={{ expanded: aberto === m.musculo }}
            style={{ minHeight: 48, justifyContent: 'center' }}>
            <Barra m={m} />
          </Toque>
          {aberto === m.musculo ? <Faixa m={m} onAlvo={onAlvo} /> : null}
        </View>
      ))}
    </View>
  );
}

function Faixa({ m, onAlvo }: { m: SeriesDoMusculo; onAlvo: (musculo: string, alvo: [number, number] | null) => void }) {
  const [de, setDe] = useState(String(m.alvo[0]));
  const [ate, setAte] = useState(String(m.alvo[1]));
  const mudar = (a: string, b: string) => {
    setDe(a); setAte(b);
    const x = lerNumero(a), y = lerNumero(b);
    if (x !== null && y && x <= y && y <= 40) onAlvo(m.musculo, [x, y]);
  };
  return (
    <View style={{ paddingBottom: 12, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="caption">De</Text>
        <NumberField rotulo={`Mínimo de séries de ${m.musculo}`} valor={de} passo={1} max={40} largura={44} onChange={(v) => mudar(v, ate)} />
        <Text variant="caption">a</Text>
        <NumberField rotulo={`Máximo de séries de ${m.musculo}`} valor={ate} passo={1} min={1} max={40} largura={44} onChange={(v) => mudar(de, v)} />
      </View>
      <Button title="Voltar à faixa padrão" variant="ghost" size="p" onPress={() => { const [a, b] = alvoPadrao(m.musculo); setDe(String(a)); setAte(String(b)); onAlvo(m.musculo, null); }} />
    </View>
  );
}
