import { View } from 'react-native';
import { ActionCard, Button, ProgressBar, Text } from '../../components/ui';
import { marcarLeitura, useEstudo } from '../../lib/estudoLocal';
import { PACOTE } from '../../lib/estudoSessao';
import { haptica } from '../../lib/haptica';
import type { Nav } from './nav';
import { Texto } from './Texto';

export function Leituras({ nav }: { nav: Nav }) {
  const { copia } = useEstudo();
  const lidas = new Set(copia.lidas);
  return (
    <>
      <View style={{ gap: 8 }}>
        <Text variant="heading" accessibilityRole="header">Leituras da Fuvest 2028</Text>
        <Text variant="caption">{lidas.size} de {PACOTE.obras.length} lidas</Text>
        <ProgressBar area="estudo" valor={lidas.size / PACOTE.obras.length} />
      </View>
      <View style={{ gap: 10 }}>
        {PACOTE.obras.map((o) => <ActionCard key={o.id} area="estudo" icone={lidas.has(o.id) ? 'check' : 'book'} titulo={o.titulo} selo={lidas.has(o.id) ? 'Lida' : undefined} detalhe={`${o.autor} · ${o.ano}`} onPress={() => nav.ir({ nome: 'obra', id: o.id })} />)}
      </View>
    </>
  );
}

export function TelaDaObra({ nav, id }: { nav: Nav; id: string }) {
  const { copia } = useEstudo();
  const o = PACOTE.obras.find((x) => x.id === id)!;
  const lida = copia.lidas.includes(id);
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text variant="caption">{o.autor} · {o.ano}</Text>
        <Text variant="heading" accessibilityRole="header">{o.titulo}</Text>
      </View>
      <Texto texto={o.t} />
      <Button size="g" largo title={`Fazer ${o.q.length} questões`} onPress={() => nav.comecar({ tipo: 'leitura', obra: id }, o.titulo)} />
      <Button largo variant="secondary" icone={lida ? 'rotate-ccw' : 'check'} title={lida ? 'Marcar como não lida' : 'Já li este livro'} onPress={() => { void haptica.tique(); void marcarLeitura(nav.pairing, id, !lida); }} />
      <Text variant="micro">O guia ajuda a revisar, mas não substitui o livro: a 2ª fase pede trecho e interpretação.</Text>
    </>
  );
}
