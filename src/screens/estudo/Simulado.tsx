import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, ConfirmDialog, ListGroup, ListRow, SectionHeader, SegmentedControl, Text } from '../../components/ui';
import { definirSessao, escolherProva, useEstudo } from '../../lib/estudoLocal';
import { blocoAtual, blocoNovo, blocosDe, duracao, minutosDo, modelosDe, questoesDo, relogio, restaMs, retomar, type ModeloSimulado, type SessaoAtiva } from '../../lib/simulado';
import { PROVAS } from './Inicio';
import type { Nav } from './nav';

/** Qual prova e de que tamanho; os blocos aparecem antes de começar. */
export function Simulado({ nav }: { nav: Nav }) {
  const { prova } = useEstudo();
  const [escolhido, setEscolhido] = useState('');
  const modelos = modelosDe(prova);
  const m = modelos.find((x) => x.id === escolhido) ?? modelos[0]!;
  return (
    <>
      <Text variant="heading" accessibilityRole="header">Simulado</Text>
      <SegmentedControl opcoes={PROVAS} valor={prova} onChange={escolherProva} rotulo="Prova" />
      <ListGroup>
        {modelos.map((x, i) => <ListRow key={x.id} divisor={i > 0} titulo={x.nome} detalhe={`${questoesDo(x)} questões · ${duracao(minutosDo(x))}`} acessorio="check" ligado={x.id === m.id} onPress={() => setEscolhido(x.id)} />)}
      </ListGroup>
      <Button size="g" largo title="Começar" onPress={() => nav.simular(m)} />
      <View style={{ gap: 10 }}>
        <SectionHeader titulo={m.partes.length > 1 ? `${m.partes.length} blocos` : 'Um bloco só'} />
        <Blocos modelo={m} />
        <Text variant="caption">{m.partes.length > 1 ? 'O relógio para entre um bloco e outro, e quando você pausar.' : 'O relógio para quando você pausar.'}{m.prova === 'enem' && m.id === 'dia1' ? ' A redação fica de fora: ela tem a tela dela.' : ''}</Text>
      </View>
    </>
  );
}

function Blocos({ modelo }: { modelo: ModeloSimulado }) {
  return <ListGroup>{modelo.partes.map((p, i) => <ListRow key={p.nome} divisor={i > 0} titulo={p.nome} valor={`${Object.values(p.qs).reduce((a, b) => a + b, 0)} questões · ${duracao(p.min)}`} />)}</ListGroup>;
}

/** O relógio parado: entre dois blocos ou porque ele pausou. As questões ficam escondidas. */
export function Intervalo({ nav, sessao: s }: { nav: Nav; sessao: SessaoAtiva }) {
  const [encerrar, setEncerrar] = useState(false);
  const b = blocoAtual(s), blocos = blocosDe(s), novo = blocoNovo(s);
  const feitas = s.questoes.slice(b.de, b.de + b.n).filter((q) => s.resp[q.id] != null).length;
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text variant="caption">{s.titulo}</Text>
        <Text variant="heading" accessibilityRole="header">{novo ? `Agora: ${b.nome}` : 'Em pausa'}</Text>
      </View>
      <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 28 }}>
        <Text variant="numero" style={{ fontSize: 46, lineHeight: 54 }}>{relogio(restaMs(s))}</Text>
        <Text variant="caption">{novo ? `${b.n} questões` : `${b.nome} · ${feitas} de ${b.n} respondidas`}</Text>
      </Card>
      <Button size="g" largo title={novo ? 'Começar o bloco' : 'Continuar'} onPress={() => definirSessao(retomar(s))} />
      <Text variant="caption" style={{ textAlign: 'center' }}>O relógio está parado. Pode fechar o app e voltar outro dia.</Text>
      {blocos.length > 1 && (
        <ListGroup>{blocos.map((x, i) => <ListRow key={x.nome} divisor={i > 0} titulo={x.nome} valor={i < (s.bloco ?? 0) ? 'Feito' : i === (s.bloco ?? 0) ? 'Agora' : `${x.n} questões`} />)}</ListGroup>
      )}
      <Button largo variant="ghost" title="Encerrar e ver o resultado" onPress={() => setEncerrar(true)} />
      <ConfirmDialog visivel={encerrar} perigo={false} titulo="Encerrar aqui?" texto="Conta só o que você já fez. Os blocos que faltam ficam de fora." confirmar="Encerrar" cancelar="Voltar" onCancelar={() => setEncerrar(false)} onConfirmar={() => nav.terminar()} />
    </>
  );
}
