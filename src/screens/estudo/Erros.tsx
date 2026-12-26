import { View } from 'react-native';
import { Figura } from '../../components/Desenho';
import { Button, Card, EmptyState, ListGroup, ListRow, SectionHeader, Text } from '../../components/ui';
import { ACERTOS_PARA_SAIR, errosDeHoje, situacao } from '../../lib/cadernoDeErros';
import { useEstudo } from '../../lib/estudoLocal';
import { temaDe } from '../../lib/estudoSessao';
import type { Nav } from './nav';

/** O caderno de erros: quantas são para hoje, um botão, e o que falta para cada uma sair. */
export function Erros({ nav }: { nav: Nav }) {
  const { copia } = useEstudo();
  const hoje = errosDeHoje(copia.erros), n = Math.min(10, hoje.length);
  if (!copia.erros.length) return <><Text variant="heading" accessibilityRole="header">Caderno de erros</Text><EmptyState icone="check" figura={<Figura nome="feito" lado={76} />} texto="Nada aqui. O que você errar nas questões vem para cá." acao={{ rotulo: 'Fazer 10 questões', onPress: () => nav.comecar({ tipo: 'materia' }, 'Questões misturadas') }} /></>;
  return (
    <>
      <Text variant="heading" accessibilityRole="header">Caderno de erros</Text>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Text variant="numero" style={{ fontSize: 44, lineHeight: 50 }}>{hoje.length}</Text>
        <Text variant="bodyStrong" style={{ flex: 1 }}>{hoje.length ? 'para refazer hoje' : 'para hoje. As outras voltam amanhã'}</Text>
      </Card>
      {n > 0 && <Button size="g" largo title={n === 1 ? 'Refazer 1 questão' : `Refazer ${n} questões`} onPress={() => nav.comecar({ tipo: 'erros' }, 'Refazer erros')} />}
      <Text variant="caption">Cada questão sai depois de {ACERTOS_PARA_SAIR} acertos, em dias diferentes.</Text>
      <View style={{ gap: 10 }}>
        <SectionHeader titulo={`No caderno (${copia.erros.length})`} />
        <ListGroup>
          {copia.erros.slice().reverse().slice(0, 30).map((q, i) => { const s = situacao(q.r); return (
            <ListRow key={q.id} divisor={i > 0} linhas={2} titulo={perguntaDe(q.e)} detalhe={`${temaDe(q.tema)?.nomeMateria ?? ''} · ${s.acertos ? `${s.acertos} de ${ACERTOS_PARA_SAIR} acertos` : 'nenhum acerto ainda'}${s.hoje ? '' : ' · volta amanhã'}`} />
          ); })}
        </ListGroup>
      </View>
    </>
  );
}

/** A pergunta mora no fim do enunciado; antes dela vem o texto de apoio. */
const perguntaDe = (e: string): string => e.trim().split('\n').pop()!.replace(/[*_]/g, '');
