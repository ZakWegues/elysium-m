import { View } from 'react-native';
import { Figura } from '../../components/Desenho';
import { Button, Card, EmptyState, ListGroup, ListRow, SectionHeader, StatTile, Text } from '../../components/ui';
import { useEstudo } from '../../lib/estudoLocal';
import { pct, porMateria, semana, temasFracos } from '../../lib/estudoSessao';
import { corDaArea, useTheme } from '../../theme';
import type { Nav } from './nav';
import { LinhaDeAcerto } from './Quiz';

/** Só o que ajuda a decidir: como foi a semana, onde treinar e se os simulados estão subindo. */
export function Desempenho({ nav }: { nav: Nav }) {
  const { palette } = useTheme();
  const { copia } = useEstudo();
  const s = semana(copia.historico);
  const total = copia.historico.reduce((a, h) => a + h.n, 0);
  const fracos = temasFracos(copia.temas).slice(0, 3);
  const simulados = copia.historico.filter((h) => h.tipo === 'mini' || h.tipo === 'simulado').slice(-8);
  const mats = porMateria(copia.temas).filter((m) => m.n >= 10).sort((a, b) => a.ok / a.n - b.ok / b.n);
  const cor = corDaArea('estudo', palette).cor;
  if (!total) return <><Text variant="heading" accessibilityRole="header">Desempenho</Text><EmptyState icone="trending-up" figura={<Figura nome="degraus" lado={76} />} texto="Responda algumas questões e o seu desempenho aparece aqui." acao={{ rotulo: 'Fazer 10 questões', onPress: () => nav.comecar({ tipo: 'materia' }, 'Questões misturadas') }} /></>;
  return (
    <>
      <Text variant="heading" accessibilityRole="header">Desempenho</Text>
      <Card style={{ flexDirection: 'row', gap: 12 }}>
        <StatTile grande valor={pct(s.ok, s.n)} rotulo="Acerto na semana" destaque variacao={s.variacao ? { texto: `${Math.abs(s.variacao)} pontos`, boa: s.variacao > 0 } : null} />
        <StatTile grande valor={String(s.n)} rotulo="Questões na semana" />
      </Card>

      <View style={{ gap: 10 }}>
        <SectionHeader titulo="Onde treinar" />
        {fracos.length ? (
          <ListGroup>
            {fracos.map((f, i) => <ListRow key={f.id} divisor={i > 0} titulo={f.nome} detalhe={`${f.nomeMateria} · ${pct(f.ok, f.n)} de acerto`} onPress={() => nav.ir({ nome: 'tema', id: f.id })}
              direita={<Button size="p" variant="secondary" title="Treinar" onPress={() => nav.comecar({ tipo: 'tema', tema: f.id }, f.nome)} />} />)}
          </ListGroup>
        ) : <Text variant="caption">Nenhum tema abaixo de 70% com 3 respostas ou mais.</Text>}
      </View>

      {simulados.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionHeader titulo="Simulados" />
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 130 }}>
              {simulados.map((h) => (
                <View key={h.em} style={{ flex: 1, maxWidth: 48, alignItems: 'center', gap: 4 }} accessible accessibilityLabel={`${new Date(h.em).toLocaleDateString('pt-BR')}: ${h.ok} de ${h.n}`}>
                  <Text variant="micro" color={palette.text}>{pct(h.ok, h.n)}</Text>
                  <View style={{ width: '100%', height: Math.max(4, (h.ok / Math.max(1, h.n)) * 84), borderRadius: 4, backgroundColor: cor }} />
                  <Text variant="micro" style={{ fontSize: 11 }}>{new Date(h.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</Text>
                </View>
              ))}
            </View>
          </Card>
        </View>
      )}

      {mats.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionHeader titulo="Por matéria" />
          <ListGroup>{mats.map((m, i) => <LinhaDeAcerto key={m.id} nome={m.nome} ok={m.ok} n={m.n} divisor={i > 0} />)}</ListGroup>
          <Text variant="micro">Aparecem as matérias com 10 respostas ou mais.</Text>
        </View>
      )}
    </>
  );
}
