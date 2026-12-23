import { useState } from 'react';
import { View } from 'react-native';
import { Figura } from '../../components/Desenho';
import { ActionCard, ActionSheet, Card, Chip, ListGroup, ListRow, SectionHeader, SegmentedControl, Text } from '../../components/ui';
import { escolherProva, useEstudo } from '../../lib/estudoLocal';
import { cartoesDeHoje, feitoHoje, PACOTE, pct, proximaFase, semana, temaDoDia, TEMAS_ESTUDO } from '../../lib/estudoSessao';
import type { ProvaEstudo } from '../../lib/rpc';
import type { Nav } from './nav';

export const PROVAS: { id: ProvaEstudo; rotulo: string }[] = [{ id: 'fuvest', rotulo: 'Fuvest' }, { id: 'enem', rotulo: 'Enem' }, { id: 'provao', rotulo: 'Provão' }];

/** O começo do Estudo: quanto falta, o que fazer hoje, treinar e estudar. */
export function Inicio({ nav }: { nav: Nav }) {
  const { copia, sessao, prova, semPc, fila } = useEstudo();
  const [simulado, setSimulado] = useState(false);
  const falta = proximaFase(prova, copia.datas);
  const cartoes = cartoesDeHoje(copia);
  const tema = temaDoDia(copia);
  const temaFeito = copia.historico.some((h) => h.tipo === 'tema') && feitoHoje(copia, 'tema');
  const vistos = TEMAS_ESTUDO.filter((t) => copia.temas[t.id]?.n).length;
  const s = semana(copia.historico);
  const red = copia.redacoes[copia.redacoes.length - 1];
  const respondidas = Object.keys(sessao?.resp ?? {}).length;
  const erros = copia.erros.length;

  return (
    <>
      <Card style={{ gap: 14 }}>
        <SegmentedControl opcoes={PROVAS} valor={prova} onChange={escolherProva} rotulo="Prova" />
        {falta && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }} accessible accessibilityLabel={`${falta.fase.previsao ? 'Cerca de ' : ''}${falta.dias} dias para ${falta.prova.nome}, ${falta.fase.nome}`}>
            <Text variant="numero" style={{ fontSize: 44, lineHeight: 50 }}>{falta.dias}</Text>
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="bodyStrong">{falta.dias === 1 ? 'dia para a' : 'dias para a'} {falta.prova.nome}</Text>
              <Text variant="caption">{falta.fase.nome}</Text>
            </View>
            {falta.fase.previsao && <Chip rotulo="previsão" tom="aviso" />}
          </View>
        )}
      </Card>

      {sessao && (
        <ActionCard area="estudo" icone="play" destaque titulo={`Continuar: ${sessao.titulo}`} onPress={() => nav.ir({ nome: 'quiz' })}
          detalhe={`${respondidas} de ${sessao.questoes.length} respondidas${sessao.fimEm ? ` · ${sessao.fimEm > Date.now() ? `faltam ${Math.ceil((sessao.fimEm - Date.now()) / 60_000)} min` : 'tempo esgotado'}` : ''}`} />
      )}

      <View style={{ gap: 10 }}>
        <SectionHeader titulo="Hoje" />
        {cartoes.length > 0 && <ActionCard area="ely" figura={<Figura nome="cartas" lado={44} />} titulo="Revisar cartões" detalhe={`${cartoes.length} ${cartoes.length === 1 ? 'cartão' : 'cartões'} · ${Math.max(1, Math.round(cartoes.length / 2))} min`} onPress={() => nav.ir({ nome: 'cartoes' })} />}
        <ActionCard area="estudo" figura={<Figura nome="livro" lado={44} />} titulo={tema.nome} selo={temaFeito ? 'Feito' : undefined} detalhe={`Tema do dia · ${tema.nomeMateria} · 20 min`} onPress={() => nav.ir({ nome: 'tema', id: tema.id })} />
        <ActionCard area="planos" figura={<Figura nome="caderno" lado={44} />} titulo="Questões" selo={feitoHoje(copia, 'materia') ? 'Feito' : undefined} detalhe="10 misturadas · 15 min" onPress={() => nav.comecar({ tipo: 'materia' }, 'Questões misturadas')} />
        <ActionCard area="musica" figura={<Figura nome="calculadora" lado={44} />} titulo="Matemática" selo={feitoHoje(copia, 'matematica') ? 'Feito' : undefined} detalhe="5 contas de tipos diferentes · 8 min" onPress={() => nav.comecar({ tipo: 'matematica', tipos: [], nivel: 1, quantidade: 5 }, 'Matemática')} />
      </View>

      <View style={{ gap: 10 }}>
        <SectionHeader titulo="Treinar" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <ActionCard compacto area="estudo" figura={<Figura nome="pastas" lado={36} />} titulo="Por tema" detalhe="Escolha a matéria" style={{ flex: 1 }} onPress={() => nav.ir({ nome: 'materias' })} />
          <ActionCard compacto area="academia" figura={<Figura nome="cronometro" lado={36} />} titulo="Simulado" detalhe="Com tempo" style={{ flex: 1 }} onPress={() => setSimulado(true)} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <ActionCard compacto area="musica" figura={<Figura nome="calculadora" lado={36} />} titulo="Matemática" detalhe="Tipos e nível" style={{ flex: 1 }} onPress={() => nav.ir({ nome: 'matematica' })} />
          <ActionCard compacto area="ely" figura={<Figura nome="refazer" lado={36} />} titulo="Refazer erros" detalhe={erros ? `${erros} no caderno` : 'Nenhum ainda'} style={{ flex: 1 }} onPress={() => nav.comecar({ tipo: 'erros' }, 'Refazer erros')} />
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <SectionHeader titulo="Estudar" />
        <ListGroup>
          <ListRow icone="book" area="estudo" titulo="Matérias" valor={`${vistos} de ${TEMAS_ESTUDO.length} temas`} acessorio="seta" onPress={() => nav.ir({ nome: 'materias' })} />
          <ListRow divisor icone="edit-3" area="estudo" titulo="Redação" valor={red ? `última ${red.nota}/${red.max}` : 'propostas e nota'} acessorio="seta" onPress={() => nav.ir({ nome: 'redacao' })} />
          <ListRow divisor icone="bookmark" area="estudo" titulo="Leituras da Fuvest" valor={`${copia.lidas.length} de ${PACOTE.obras.length} lidas`} acessorio="seta" onPress={() => nav.ir({ nome: 'leituras' })} />
          <ListRow divisor icone="trending-up" area="estudo" titulo="Desempenho" valor={s.n ? `${pct(s.ok, s.n)} na semana` : 'sem respostas'} acessorio="seta" onPress={() => nav.ir({ nome: 'desempenho' })} />
          <ListRow divisor icone="calendar" area="estudo" titulo="Provas" valor="datas e pesos" acessorio="seta" onPress={() => nav.ir({ nome: 'provas' })} />
        </ListGroup>
        {semPc && fila > 0 && <Text variant="caption">Sem conexão com o PC. O que você fez está guardado aqui e sobe sozinho.</Text>}
        <Text variant="micro">Questões no estilo das provas, não oficiais.</Text>
      </View>

      <ActionSheet visivel={simulado} onFechar={() => setSimulado(false)} titulo="Simulado" opcoes={[
        { rotulo: '15 questões', icone: 'clock', detalhe: '45 minutos, todas as matérias', onPress: () => nav.comecar({ tipo: 'mini' }, 'Mini-simulado') },
        { rotulo: '45 questões', icone: 'clock', detalhe: '2 horas e 15 minutos, todas as matérias', onPress: () => nav.comecar({ tipo: 'simulado' }, 'Simulado') },
      ]} />
    </>
  );
}
