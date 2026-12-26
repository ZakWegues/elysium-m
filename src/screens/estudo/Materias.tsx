import { useState } from 'react';
import { View } from 'react-native';
import { Icone, type NomeDeIcone } from '../../components/Icone';
import { Figura } from '../../components/Desenho';
import { Button, Card, EmptyState, ListGroup, ListRow, ProgressBar, SectionHeader, SegmentedControl, StatTile, Text, Toque } from '../../components/ui';
import { abrirLinkSeguro } from '../../lib/abrirLink';
import { errMessage } from '../../lib/errors';
import { guardarOutraExplicacao, useEstudo } from '../../lib/estudoLocal';
import { mapaDoEstudo, PACOTE, passoDoTema, pct, temaDe, temaDoDia, type Passo, type SituacaoDoTema } from '../../lib/estudoSessao';
import { callRpc } from '../../lib/rpc';
import { erroDe } from '../../lib/textos';
import { useTheme } from '../../theme';
import type { Nav } from './nav';
import { Texto } from './Texto';

const ICONE: Record<string, NomeDeIcone> = { port: 'type', lit: 'feather', hist: 'archive', geo: 'globe', filo: 'users', mat: 'percent', fis: 'zap', qui: 'droplet', bio: 'heart', ing: 'message-square' };

/** O próximo passo num botão: tema novo abre o resumo, tema começado vai direto às questões. */
function ProximoPasso({ nav, passo: p, comMateria }: { nav: Nav; passo: Passo; comMateria?: boolean }) {
  const { tema: t } = p;
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ gap: 2 }}>
        <Text variant="overline">Próximo passo{comMateria ? ` · ${t.nomeMateria}` : ''}</Text>
        <Text variant="subheading">{t.nome}</Text>
        <Text variant="caption">{p.porque}</Text>
      </View>
      {p.situacao === 'novo' ? <Button size="g" largo title="Começar este tema" onPress={() => nav.ir({ nome: 'tema', id: t.id })} />
        : <Button size="g" largo title="Treinar 8 questões" onPress={() => nav.comecar({ tipo: 'tema', tema: t.id }, t.nome)} />}
    </Card>
  );
}

export function Materias({ nav }: { nav: Nav }) {
  const { palette } = useTheme();
  const { copia } = useEstudo();
  return (
    <>
      <Text variant="heading" accessibilityRole="header">O que falta</Text>
      <ProximoPasso nav={nav} passo={passoDoTema(temaDoDia(copia), copia)} comMateria />
      <ListGroup>
        {mapaDoEstudo(copia).map((m, i) => (
          <Toque key={m.id} escala={0.985} onPress={() => nav.ir({ nome: 'materia', id: m.id })} accessibilityRole="button" accessibilityLabel={`${m.nome}: ${m.faltam ? `faltam ${m.faltam} de ${m.total} temas` : 'tudo firme'}`}
            style={{ paddingVertical: 12, gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: palette.divisor }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icone name={ICONE[m.id] ?? 'book'} size={18} color={palette.textMuted} />
              <Text variant="body" style={{ flex: 1 }}>{m.nome}</Text>
              <Text variant="caption" style={{ fontVariant: ['tabular-nums'] }}>{m.faltam ? `${m.faltam === 1 ? 'falta' : 'faltam'} ${m.faltam} de ${m.total}` : 'tudo firme'}</Text>
              <Icone name="chevron-right" size={18} color={palette.textFaint} />
            </View>
            <ProgressBar area="estudo" altura={4} valor={m.firmes / m.total} />
          </Toque>
        ))}
      </ListGroup>
      <Text variant="micro">Um tema fica firme com 5 respostas ou mais e 70% de acerto.</Text>
    </>
  );
}

export function TelaDaMateria({ nav, id }: { nav: Nav; id: string }) {
  const { copia } = useEstudo();
  const m = mapaDoEstudo(copia).find((x) => x.id === id)!;
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text variant="heading" accessibilityRole="header">{m.nome}</Text>
        <Text variant="caption">{m.faltam ? `${m.faltam === 1 ? 'Falta 1 tema' : `Faltam ${m.faltam} temas`} de ${m.total}` : 'Tudo firme'}</Text>
      </View>
      <ProximoPasso nav={nav} passo={m.passo} />
      {GRUPOS_DO_MAPA.map(([s, nome]) => m.temas[s].length > 0 && (
        <View key={s} style={{ gap: 10 }}>
          <SectionHeader titulo={`${nome} (${m.temas[s].length})`} />
          <ListGroup>
            {m.temas[s].map((t, i) => { const d = copia.temas[t.id]; return <ListRow key={t.id} divisor={i > 0} titulo={t.nome} valor={d?.n ? pct(d.ok, d.n) : undefined} acessorio="seta" onPress={() => nav.ir({ nome: 'tema', id: t.id })} />; })}
          </ListGroup>
        </View>
      ))}
      <Button largo variant="secondary" title="10 questões misturadas da matéria" onPress={() => nav.comecar({ tipo: 'materia', materia: id }, m.nome)} />
    </>
  );
}
const GRUPOS_DO_MAPA: [SituacaoDoTema, string][] = [['firmar', 'Falta firmar'], ['novo', 'Falta começar'], ['firme', 'Firmes']];

const ABAS = [{ id: 'resumo', rotulo: 'Resumo' }, { id: 'videos', rotulo: 'Vídeos' }, { id: 'questoes', rotulo: 'Questões' }] as const;

export function TelaDoTema({ nav, id }: { nav: Nav; id: string }) {
  const { palette } = useTheme();
  const { copia, extras } = useEstudo();
  const [aba, setAba] = useState<(typeof ABAS)[number]['id']>('resumo');
  const [pedindo, setPedindo] = useState<'explicar' | 'questoes' | null>(null);
  const t = temaDe(id)!; const c = PACOTE.temas[id]!; const d = copia.temas[id]; const outra = copia.outras[id];
  const quantas = t.materia === 'mat' ? 8 : Math.min(8, c.q.length + extras.filter((q) => q.tema === id).length);

  async function explicar() {
    setPedindo('explicar');
    try { guardarOutraExplicacao(id, (await callRpc(nav.pairing, 'estudo.outraExplicacao', { tema: id }, { timeoutMs: 120000 })).texto); } catch (e) { nav.avisar(erroDe('explicar de outro jeito', errMessage(e))); }
    setPedindo(null);
  }
  const treinar = <Button size="g" largo title={`Fazer ${quantas} questões`} onPress={() => nav.comecar({ tipo: 'tema', tema: id }, t.nome)} />;

  return (
    <>
      <View style={{ gap: 2 }}>
        <Text variant="caption">{t.nomeMateria}</Text>
        <Text variant="heading" accessibilityRole="header">{t.nome}</Text>
      </View>
      <SegmentedControl opcoes={ABAS} valor={aba} onChange={setAba} rotulo="Parte do tema" />

      {aba === 'resumo' && (
        <>
          <Texto texto={c.t} />
          {outra && <Card style={{ gap: 8 }}><Text variant="overline">Outra explicação</Text><Texto texto={outra} /></Card>}
          {id === 'lit-leituras-obrigatorias-da-fuvest' && <Button largo variant="secondary" icone="bookmark" title="Abrir as leituras" onPress={() => nav.ir({ nome: 'leituras' })} />}
          {treinar}
          <Button largo variant="secondary" icone="refresh-cw" title={pedindo === 'explicar' ? 'A Ely está escrevendo…' : 'Explicar de outro jeito'} loading={pedindo === 'explicar'} onPress={() => void explicar()} />
          <Button largo variant="ghost" icone="message-circle" title="Tirar dúvida com a Ely" onPress={() => nav.onPedir(`Quero tirar dúvidas de ${t.nome} (${t.nomeMateria}) para o vestibular. Me pergunta o que não entendi.`)} />
        </>
      )}

      {aba === 'videos' && (
        <>
          {c.v.length ? (
            <ListGroup>{c.v.map((v, i) => <ListRow key={v.url} divisor={i > 0} icone="play" area="estudo" titulo={v.titulo} linhas={2} detalhe={[v.canal, v.dur].filter(Boolean).join(' · ')} onPress={() => abrirLinkSeguro(v.url)} />)}</ListGroup>
          ) : <EmptyState icone="video" figura={<Figura nome="tv" lado={76} />} texto="Ainda não escolhi vídeos para este tema." />}
          <Button largo variant="secondary" icone="search" title="Buscar no YouTube" onPress={() => abrirLinkSeguro(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${t.nome} ${t.nomeMateria} aula vestibular`)}`)} />
        </>
      )}

      {aba === 'questoes' && (
        <>
          {d?.n ? <Card style={{ flexDirection: 'row', gap: 12 }}><StatTile valor={pct(d.ok, d.n)} rotulo="Acerto" destaque /><StatTile valor={String(d.n)} rotulo="Respondidas" /></Card> : <Text variant="body" color={palette.textMuted}>Você ainda não treinou este tema.</Text>}
          {treinar}
          <Button largo variant="secondary" icone="plus" title={pedindo === 'questoes' ? 'Escrevendo questões novas…' : 'Pedir questões novas'} loading={pedindo === 'questoes'}
            onPress={() => { setPedindo('questoes'); void nav.maisQuestoes(id, t.nome).finally(() => setPedindo(null)); }} />
          <Text variant="micro">As novas são escritas pela IA na hora e precisam do PC ligado. Leva cerca de um minuto.</Text>
        </>
      )}
    </>
  );
}
