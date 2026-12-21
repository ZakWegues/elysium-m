import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Chip, ListGroup, ListRow, SectionHeader, SegmentedControl, Text } from '../../components/ui';
import { abrirLinkSeguro } from '../../lib/abrirLink';
import { errMessage } from '../../lib/errors';
import { escolherProva, sincronizarEstudo, useEstudo } from '../../lib/estudoLocal';
import { diasPara, fasesDe, PACOTE } from '../../lib/estudoSessao';
import { callRpc } from '../../lib/rpc';
import { erroDe } from '../../lib/textos';
import { corDaArea, useTheme } from '../../theme';
import { PROVAS } from './Inicio';
import type { Nav } from './nav';

/** Linha do tempo da prova: quando, o que cai, quanto pesa e como se organizar. */
export function Provas({ nav }: { nav: Nav }) {
  const { palette } = useTheme();
  const { copia, prova } = useEstudo();
  const [buscando, setBuscando] = useState(false);
  const p = PACOTE.provas.find((x) => x.id === prova)!;
  const fases = fasesDe(p, copia.datas);
  const previsao = fases.some((f) => f.previsao);
  // Com todas previstas, o aviso é um só (o cartão embaixo); a etiqueta separa quando uma já é oficial.
  const misto = previsao && fases.some((f) => !f.previsao);
  const cor = corDaArea('estudo', palette).cor;

  async function buscar() {
    setBuscando(true);
    try {
      await callRpc(nav.pairing, 'estudo.datas', {}, { timeoutMs: 120000 });
      await sincronizarEstudo(nav.pairing);
      nav.avisar('Datas conferidas.');
    } catch (e) { nav.avisar(erroDe('achar as datas oficiais', errMessage(e))); }
    setBuscando(false);
  }

  return (
    <>
      <Text variant="heading" accessibilityRole="header">Provas</Text>
      <SegmentedControl opcoes={PROVAS} valor={prova} onChange={escolherProva} rotulo="Prova" />
      <View style={{ gap: 2 }}><Text variant="subheading">{p.nome}</Text><Text variant="caption">{p.resumo}</Text></View>

      <View>
        {fases.map((f, i) => (
          <View key={f.nome} style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ alignItems: 'center', width: 12 }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, marginTop: 5, borderWidth: 2, borderColor: cor, backgroundColor: f.previsao ? 'transparent' : cor }} />
              {i < fases.length - 1 && <View style={{ flex: 1, width: 2, backgroundColor: palette.divisor }} />}
            </View>
            <View style={{ flex: 1, gap: 4, paddingBottom: 20 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text variant="bodyStrong" style={{ flex: 1 }}>{f.nome}</Text>
                {diasPara(f.data) >= 0 && <Text variant="caption" style={{ fontVariant: ['tabular-nums'] }}>{f.previsao ? 'cerca de ' : ''}{diasPara(f.data)} dias</Text>}
              </View>
              <Text variant="caption" color={palette.text}>{f.previsao ? f.quando.charAt(0).toUpperCase() + f.quando.slice(1) : new Date(`${f.data}T12:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Text>
              <Text variant="caption">{f.oque}</Text>
              {misto && f.previsao && <Chip rotulo="previsão" tom="aviso" />}
            </View>
          </View>
        ))}
        {previsao && (
          <Card style={{ gap: 10 }}>
            <Text variant="caption" color={palette.text}>{p.nota}</Text>
            <Button size="p" variant="secondary" icone="search" title={buscando ? 'Procurando…' : 'Procurar datas oficiais'} loading={buscando} onPress={() => void buscar()} />
          </Card>
        )}
      </View>

      <View style={{ gap: 10 }}>
        <SectionHeader titulo="Quanto vale" />
        <ListGroup>{p.pesos.map((x, i) => <PesoDaProva key={x.nome} nome={x.nome} valor={x.valor} divisor={i > 0} />)}</ListGroup>
      </View>

      <View style={{ gap: 10 }}>
        <SectionHeader titulo="Como se organizar" />
        <Card style={{ gap: 12 }}>{p.dicas.map((d, i) => <View key={d} style={{ flexDirection: 'row', gap: 12 }}><Text variant="label" color={cor}>{i + 1}</Text><Text variant="body" style={{ flex: 1 }}>{d}</Text></View>)}</Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionHeader titulo="Fontes" />
        <ListGroup>{p.fontes.map((f, i) => <ListRow key={f.url} divisor={i > 0} icone="external-link" titulo={f.nome} onPress={() => abrirLinkSeguro(f.url)} />)}</ListGroup>
        <Text variant="micro">Conferido em {PACOTE.conferidoEm.split('-').reverse().join('/')}.</Text>
      </View>
    </>
  );
}

function PesoDaProva({ nome, valor, divisor }: { nome: string; valor: string; divisor: boolean }) {
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderTopWidth: divisor ? 1 : 0, borderTopColor: palette.divisor }}>
      <Text variant="body" style={{ flex: 1 }}>{nome}</Text>
      <Text variant="caption" color={palette.text} style={{ flex: 1, textAlign: 'right' }}>{valor}</Text>
    </View>
  );
}
