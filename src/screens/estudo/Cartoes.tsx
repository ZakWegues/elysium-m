import { useState } from 'react';
import { View } from 'react-native';
import { Figura } from '../../components/Desenho';
import { Button, Card, EmptyState, ProgressBar, Text, Toque } from '../../components/ui';
import { responderCartao, useEstudo } from '../../lib/estudoLocal';
import { cartoesDeHoje, diaDe } from '../../lib/estudoSessao';
import { emQuanto, vencidos, voltaEm, type Nota } from '../../lib/fsrs';
import { haptica } from '../../lib/haptica';
import { useTheme } from '../../theme';
import type { Nav } from './nav';

const NOTAS = [{ n: 1, rotulo: 'Errei' }, { n: 2, rotulo: 'Difícil' }, { n: 3, rotulo: 'Bom' }, { n: 4, rotulo: 'Fácil' }] as const;

/** Revisão do dia: vira o cartão e diz como foi; cada resposta mostra quando ele volta (`fsrs.ts`). */
export function Cartoes({ nav }: { nav: Nav }) {
  const { copia } = useEstudo();
  const { palette } = useTheme();
  // A lista é a do começo: responder um cartão o tira dos de hoje.
  const [lista, setLista] = useState(() => cartoesDeHoje(copia));
  const [i, setI] = useState(0);
  const [virado, setVirado] = useState(false);
  const [errados, setErrados] = useState(0);
  const c = lista[i];
  const hoje = diaDe(Date.now());
  const restam = c ? 0 : vencidos(copia.cartoes, hoje).length;
  const mais = () => { setLista(cartoesDeHoje(copia, Date.now(), 10)); setI(0); setErrados(0); setVirado(false); };

  if (!lista.length && !restam) return <EmptyState icone="layers" figura={<Figura nome="cartas" lado={76} />} texto="Nada para revisar hoje. O que você erra nas questões volta aqui no dia certo." />;
  if (!c) return (
    <>
      <View style={{ gap: 2 }}><Text variant="caption">Revisão feita</Text><Text variant="display" accessibilityRole="header">{lista.length ? `${lista.length - errados} de ${lista.length}` : 'Meta do dia'}</Text></View>
      <Text variant="body">{errados ? `${errados === 1 ? 'O que você errou volta' : 'Os que você errou voltam'} amanhã.` : 'Cada um volta perto do dia em que você começaria a esquecer.'}</Text>
      {restam ? <Text variant="caption">{restam === 1 ? 'Ficou 1 cartão atrasado' : `Ficaram ${restam} cartões atrasados`}. Ele{restam === 1 ? ' entra' : 's entram'} aos poucos nos próximos dias.</Text> : null}
      <Button size="g" largo title="Concluir" onPress={nav.voltar} />
      {restam ? <Button size="g" largo variant="ghost" title={`Revisar mais ${Math.min(10, restam)}`} onPress={mais} /> : null}
    </>
  );
  const volta = voltaEm(c, hoje);
  const responder = (n: Nota) => {
    void (n > 1 ? haptica.sucesso() : haptica.tique());
    void responderCartao(nav.pairing, c.id, n);
    setErrados((x) => x + (n === 1 ? 1 : 0)); setVirado(false); setI((x) => x + 1);
  };
  const cor = (n: Nota) => (n === 1 ? palette.error : n === 2 ? palette.warning : n === 3 ? palette.success : palette.info);
  return (
    <>
      <View style={{ gap: 8 }}>
        <Text variant="caption">Cartão {i + 1} de {lista.length}</Text>
        <ProgressBar area="ely" valor={i / lista.length} />
      </View>
      <Card style={{ minHeight: 220, justifyContent: 'center', gap: 16 }}>
        <Text variant="subheading">{c.frente}</Text>
        {virado && <><View style={{ height: 1, backgroundColor: palette.divisor }} /><Text variant="body" accessibilityLiveRegion="polite">{c.verso}</Text></>}
      </Card>
      {virado ? (
        <View style={{ gap: 8 }}>
          <Text variant="caption" style={{ textAlign: 'center' }}>Como foi lembrar?</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {NOTAS.map(({ n, rotulo }) => (
              <Toque key={n} onPress={() => responder(n)} accessibilityRole="button" accessibilityLabel={`${rotulo}. Volta ${emQuanto(volta[n])}`}
                style={{ flex: 1, minHeight: 64, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderBottomWidth: 3, borderBottomColor: cor(n) }}>
                <Text variant="bodyStrong">{rotulo}</Text>
                <Text variant="micro" numberOfLines={1}>{emQuanto(volta[n]).replace('em ', '').replace('semanas', 'sem.')}</Text>
              </Toque>
            ))}
          </View>
        </View>
      ) : <Button size="g" largo title="Mostrar a resposta" onPress={() => { void haptica.tique(); setVirado(true); }} />}
    </>
  );
}
