import { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, SectionHeader, SegmentedControl, Text } from '../../components/ui';
import { TIPOS_MAT, type NivelMat } from '../../lib/geradorMatematica';
import type { Nav } from './nav';

const NIVEIS = [{ id: '1', rotulo: 'Fácil' }, { id: '2', rotulo: 'Médio' }, { id: '3', rotulo: 'Difícil' }] as const;
const QUANTAS = [{ id: '5', rotulo: '5' }, { id: '10', rotulo: '10' }, { id: '15', rotulo: '15' }, { id: '20', rotulo: '20' }] as const;
/** A última escolha vale enquanto o app estiver aberto. */
let ultima = { tipos: [] as string[], nivel: '1' as (typeof NIVEIS)[number]['id'], quantas: '10' as (typeof QUANTAS)[number]['id'] };

/** Contas sem fim, feitas no aparelho: escolhe o nível, quantas e de que tipo. */
export function Matematica({ nav }: { nav: Nav }) {
  const [e, setE] = useState(ultima);
  const mudar = (m: Partial<typeof ultima>) => { ultima = { ...e, ...m }; setE(ultima); };
  const n = e.tipos.length;
  return (
    <>
      <Text variant="heading" accessibilityRole="header">Matemática</Text>
      <View style={{ gap: 6 }}><SectionHeader titulo="Nível" /><SegmentedControl opcoes={NIVEIS} valor={e.nivel} onChange={(nivel) => mudar({ nivel })} rotulo="Nível" /></View>
      <View style={{ gap: 6 }}><SectionHeader titulo="Quantas questões" /><SegmentedControl opcoes={QUANTAS} valor={e.quantas} onChange={(quantas) => mudar({ quantas })} rotulo="Quantas questões" /></View>
      <View style={{ gap: 10 }}>
        <SectionHeader titulo={n ? `Tipos (${n})` : 'Tipos: todos misturados'} acao={n ? { rotulo: 'Misturar todos', onPress: () => mudar({ tipos: [] }) } : undefined} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TIPOS_MAT.map((t) => { const on = e.tipos.includes(t.id); return <Chip key={t.id} tipo="filtro" rotulo={t.nome} ligado={on} onPress={() => mudar({ tipos: on ? e.tipos.filter((x) => x !== t.id) : [...e.tipos, t.id] })} />; })}
        </View>
      </View>
      <Button size="g" largo title={`Começar ${e.quantas} questões`} onPress={() => nav.comecar({ tipo: 'matematica', tipos: e.tipos, nivel: Number(e.nivel) as NivelMat, quantidade: Number(e.quantas) }, 'Matemática')} />
    </>
  );
}
