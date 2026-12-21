import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, EmptyState, ProgressBar, Text } from '../../components/ui';
import { responderCartao, useEstudo } from '../../lib/estudoLocal';
import { cartoesDeHoje } from '../../lib/estudoSessao';
import { haptica } from '../../lib/haptica';
import type { Nav } from './nav';

/** Revisão dos cartões que vencem hoje: vira, e ele mesmo diz se acertou. */
export function Cartoes({ nav }: { nav: Nav }) {
  const { copia } = useEstudo();
  // A lista é a do começo: responder um cartão o tira dos de hoje.
  const [lista] = useState(() => cartoesDeHoje(copia));
  const [i, setI] = useState(0);
  const [virado, setVirado] = useState(false);
  const [certos, setCertos] = useState(0);
  const c = lista[i];

  if (!lista.length) return <EmptyState icone="layers" texto="Nada para revisar hoje. O que você erra nas questões volta aqui no dia certo." />;
  if (!c) return (
    <>
      <View style={{ gap: 2 }}><Text variant="caption">Revisão feita</Text><Text variant="display" accessibilityRole="header">{certos} de {lista.length}</Text></View>
      <Text variant="body">{certos === lista.length ? 'Todos de primeira. Eles voltam daqui a alguns dias.' : 'Os que você errou voltam amanhã.'}</Text>
      <Button size="g" largo title="Concluir" onPress={nav.voltar} />
    </>
  );
  const responder = (acertou: boolean) => {
    void (acertou ? haptica.sucesso() : haptica.tique());
    void responderCartao(nav.pairing, c.id, acertou);
    setCertos((n) => n + (acertou ? 1 : 0)); setVirado(false); setI((n) => n + 1);
  };
  return (
    <>
      <View style={{ gap: 8 }}>
        <Text variant="caption">Cartão {i + 1} de {lista.length}</Text>
        <ProgressBar area="ely" valor={i / lista.length} />
      </View>
      <Card style={{ minHeight: 180, justifyContent: 'center', gap: 16 }}>
        <Text variant="subheading">{c.frente}</Text>
        {virado && <Text variant="body" accessibilityLiveRegion="polite">{c.verso}</Text>}
      </Card>
      {virado ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button size="g" largo variant="secondary" icone="x" title="Errei" onPress={() => responder(false)} /></View>
          <View style={{ flex: 1 }}><Button size="g" largo icone="check" title="Acertei" onPress={() => responder(true)} /></View>
        </View>
      ) : <Button size="g" largo title="Mostrar a resposta" onPress={() => { void haptica.tique(); setVirado(true); }} />}
    </>
  );
}
