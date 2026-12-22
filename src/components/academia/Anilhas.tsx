import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { CopiaAcademia } from '../../lib/rpc';
import { barraDe, montarAnilhas, PLACAS, PREFERENCIAS_PADRAO, type PreferenciasAcademia, VISUAL_DA_ANILHA } from '../../lib/academiaExtras';
import { lerNumero, mostrarNumero } from '../../lib/numeros';
import { useTheme } from '../../theme';
import { Button, Chip, ListRow, NumberField, SegmentedControl, Sheet, Text } from '../ui';

const BARRAS = [{ id: '0', rotulo: 'Sem barra' }, { id: '10', rotulo: '10' }, { id: '15', rotulo: '15' }, { id: '20', rotulo: '20' }] as const;
const kg = (n: number) => `${mostrarNumero(n)} kg`;

function Desenho({ lado, barra }: { lado: number[]; barra: number }) {
  const { palette } = useTheme();
  const largura = lado.length > 7 ? 9 : 14;
  const placas = (xs: number[], nome: string) => xs.map((p, i) => (
    <View key={`${nome}${i}`} style={{ width: largura, height: VISUAL_DA_ANILHA[p]?.[1] ?? 40, borderRadius: 3, backgroundColor: VISUAL_DA_ANILHA[p]?.[0] ?? palette.textMuted, borderWidth: 1, borderColor: 'rgba(0,0,0,0.25)' }} />
  ));
  const ferro = palette.textFaint;
  return (
    <View accessible accessibilityLabel={lado.length ? `Cada lado: ${lado.map(kg).join(', ')}` : 'Sem anilhas'} style={{ height: 116, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
      <View style={{ width: 16, height: 8, borderRadius: 3, backgroundColor: ferro }} />
      {placas([...lado].reverse(), 'e')}
      <View style={{ width: 5, height: 22, borderRadius: 2, backgroundColor: ferro }} />
      <View style={{ width: 96, height: barra ? 6 : 2, backgroundColor: ferro, alignItems: 'center', justifyContent: 'center' }} />
      <View style={{ width: 5, height: 22, borderRadius: 2, backgroundColor: ferro }} />
      {placas(lado, 'd')}
      <View style={{ width: 16, height: 8, borderRadius: 3, backgroundColor: ferro }} />
    </View>
  );
}

/** 21/12 — quais anilhas pôr de cada lado, com a barra e as anilhas da academia dele. */
export function Anilhas({ aberto, copia, onFechar, onUsar, onPreferencias }: {
  aberto: { nome: string; kg: number } | null; copia: CopiaAcademia | null; onFechar: () => void; onUsar: (kg: number) => void;
  onPreferencias: (mudar: (p: PreferenciasAcademia) => PreferenciasAcademia) => void;
}) {
  return <Sheet visivel={!!aberto} onFechar={onFechar} titulo="Anilhas">{aberto ? <Conta key={aberto.nome} {...{ aberto, copia, onUsar, onPreferencias }} /> : null}</Sheet>;
}

function Conta({ aberto, copia, onUsar, onPreferencias }: { aberto: { nome: string; kg: number }; copia: CopiaAcademia | null; onUsar: (kg: number) => void; onPreferencias: (mudar: (p: PreferenciasAcademia) => PreferenciasAcademia) => void }) {
  const p = copia?.preferencias ?? PREFERENCIAS_PADRAO;
  const barra = barraDe(p, aberto.nome);
  const [peso, setPeso] = useState(mostrarNumero(aberto.kg || barra || 20));
  const [minhas, setMinhas] = useState(false);
  const { palette } = useTheme();
  const n = Math.min(500, lerNumero(peso) ?? 0);
  const m = montarAnilhas(n, barra, p.placas);
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="body" style={{ flex: 1 }} numberOfLines={2}>{aberto.nome}</Text>
        <NumberField rotulo="Peso total em quilos" valor={peso} onChange={setPeso} decimal passo={2.5} max={500} largura={76} />
      </View>
      <Desenho lado={m.lado} barra={barra} />
      <View style={{ alignItems: 'center', gap: 2 }}>
        <Text variant="micro">{m.lado.length ? 'Cada lado' : ' '}</Text>
        <Text variant="numero" style={{ textAlign: 'center' }}>{m.lado.length ? m.lado.map(mostrarNumero).join(' + ') : barra ? 'Só a barra' : 'Nenhuma'}</Text>
        {!m.exato ? <Text variant="caption" color={palette.warning} style={{ textAlign: 'center' }}>{n < barra ? `A barra sozinha já pesa ${kg(barra)}.` : `${kg(n)} não dá com as suas anilhas. O mais perto é ${kg(m.total)}.`}</Text> : null}
      </View>
      {m.exato || n < barra ? <Button title={`Usar ${kg(m.total)}`} size="g" largo onPress={() => onUsar(m.total)} /> : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[m.abaixo, m.acima].filter((x): x is number => x !== null).map((x) => <View key={x} style={{ flex: 1 }}><Button title={`Usar ${kg(x)}`} size="g" largo variant={x === m.total ? 'primary' : 'secondary'} onPress={() => onUsar(x)} /></View>)}
        </View>
      )}
      <View style={{ gap: 6 }}>
        <Text variant="label" color={palette.textMuted}>Barra deste exercício (kg)</Text>
        <SegmentedControl opcoes={BARRAS} valor={String(barra) as '0'} rotulo="Barra" onChange={(v) => onPreferencias((x) => ({ ...x, barras: { ...x.barras, [aberto.nome]: Number(v) } }))} />
      </View>
      <View>
        <ListRow titulo="Anilhas da academia" valor={minhas ? undefined : p.placas.map(mostrarNumero).join(' · ')} direita={minhas ? <Text variant="label" color={palette.primary}>Pronto</Text> : undefined} acessorio={minhas ? 'nenhum' : 'seta'} onPress={() => setMinhas(!minhas)} />
        {minhas ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PLACAS.map((x) => <Chip key={x} tipo="filtro" rotulo={mostrarNumero(x)} ligado={p.placas.includes(x)}
              onPress={() => { if (p.placas.length > 1 || !p.placas.includes(x)) onPreferencias((y) => ({ ...y, placas: y.placas.includes(x) ? y.placas.filter((z) => z !== x) : [...y.placas, x] })); }} />)}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
