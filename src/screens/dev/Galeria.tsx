import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AREAS, useTheme } from '../../theme';
import {
  ActionCard, ActionSheet, Badge, Button, Chip, ConfirmDialog, EmptyState, IconButton, ListGroup, ListRow, NumberField,
  ProgressBar, SectionHeader, SegmentedControl, Snackbar, StatTile, Text, TextField, useDesfazer,
} from '../../components/ui';

/**
 * 20/12 (sistema de design) — a galeria: todos os componentes em todos os estados, na paleta
 * atual. Só na prévia web (`?galeria`) — é a prova visual de que cada coisa tem uma cara só.
 */
export default function Galeria() {
  const { palette, setFamilia, setAparencia, familia } = useTheme();
  const [seg, setSeg] = useState<'fuvest' | 'enem' | 'provao'>('fuvest');
  const [filtro, setFiltro] = useState(true);
  const [kg, setKg] = useState('42,5');
  const [reps, setReps] = useState('');
  const [sw, setSw] = useState(true);
  const [menu, setMenu] = useState(false);
  const [confirma, setConfirma] = useState(false);
  const toast = useDesfazer();
  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 80 }}>
        <Text variant="title">Galeria</Text>
        <SegmentedControl rotulo="Família" opcoes={[{ id: 'dark', rotulo: 'Básico' }, { id: 'glass', rotulo: 'Glass' }, { id: 'stark', rotulo: 'Stark' }]} valor={familia as 'dark'} onChange={(f) => setFamilia(f)} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Escuro" size="p" variant="secondary" onPress={() => setAparencia('escuro')} />
          <Button title="Claro" size="p" variant="secondary" onPress={() => setAparencia('claro')} />
        </View>

        <SectionHeader titulo="Texto" />
        <Text variant="display">Display 34</Text>
        <Text variant="title">Title 28</Text>
        <Text variant="heading">Heading 22</Text>
        <Text variant="subheading">Subheading 18</Text>
        <Text variant="bodyStrong">Body forte 16</Text>
        <Text variant="body">Body 16 — texto de leitura.</Text>
        <Text variant="caption">Caption 14 — detalhe.</Text>
        <Text variant="micro">Micro 12 — legenda.</Text>
        <Text variant="overline">Overline — rótulo de seção</Text>
        <Text variant="numero">1:02:09 · 12.450 kg</Text>

        <SectionHeader titulo="Botões" acao={{ rotulo: 'Ação leve', onPress: () => toast.mostrar('Salvo') }} />
        <Button title="Começar treino" size="g" icone="play" largo onPress={() => toast.mostrar('Treino começado', () => toast.mostrar('Desfeito'))} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button title="Secundário" variant="secondary" />
          <Button title="Ghost" variant="ghost" />
          <Button title="Descartar" variant="destructive" icone="trash-2" onPress={() => setConfirma(true)} />
          <Button title="Pequeno" size="p" />
          <Button title="Carregando" loading />
          <Button title="Desligado" disabled />
        </View>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <IconButton icone="more-horizontal" rotulo="Mais" onPress={() => setMenu(true)} />
          <IconButton icone="star" rotulo="Favorito" tom="destaque" fundo onPress={() => {}} />
          <IconButton icone="trash-2" rotulo="Apagar" tom="perigo" onPress={() => {}} />
          <IconButton icone="x" rotulo="Desligado" desligado onPress={() => {}} />
        </View>

        <SectionHeader titulo="Escolhas" />
        <SegmentedControl rotulo="Prova" opcoes={[{ id: 'fuvest', rotulo: 'Fuvest' }, { id: 'enem', rotulo: 'Enem' }, { id: 'provao', rotulo: 'Provão' }]} valor={seg} onChange={setSeg} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip tipo="filtro" rotulo="Filtro ligado" ligado={filtro} onPress={() => setFiltro(!filtro)} />
          <Chip tipo="filtro" rotulo="Desligado" ligado={false} onPress={() => {}} />
        </View>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {AREAS.map((a) => <Chip key={a} area={a} rotulo={a} />)}
        </View>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <Chip tom="sucesso" rotulo="Feito" icone="check" /><Chip tom="aviso" rotulo="Hoje" /><Chip tom="erro" rotulo="Atrasado" /><Chip tom="info" rotulo="Novo" />
          <Badge n={3} /><Badge n={120} tom="erro" /><Badge tom="sucesso" />
        </View>

        <SectionHeader titulo="Cartões" />
        <ActionCard area="academia" icone="activity" titulo="Treino C" selo="Hoje" destaque detalhe="Puxada alta, remada, desenvolvimento, elevação lateral…" onPress={() => {}} rodape={<Button title="Começar" size="m" largo />} />
        <ActionCard area="estudo" icone="book-open" titulo="Matemática" detalhe="Gerador com 20 tipos de questão" onPress={() => {}} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <ActionCard compacto area="estudo" icone="layers" titulo="Cartões" detalhe="6 para hoje" onPress={() => {}} style={{ flex: 1 }} />
          <ActionCard compacto area="musica" icone="music" titulo="Música" detalhe="Pra treinar" onPress={() => {}} style={{ flex: 1 }} />
        </View>

        <SectionHeader titulo="Números" />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <StatTile valor="52:10" rotulo="Duração" />
          <StatTile valor="8.420" rotulo="Volume kg" destaque variacao={{ texto: '6%', boa: true }} />
          <StatTile valor="18" rotulo="Séries" variacao={{ texto: '2', boa: false }} />
        </View>
        <ProgressBar valor={0.62} area="estudo" rotulo="Progresso" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <NumberField rotulo="Carga" valor={kg} onChange={setKg} passo={2.5} decimal />
          <NumberField rotulo="Repetições" valor={reps} onChange={setReps} passo={1} placeholder="10" largura={52} />
        </View>
        <TextField rotulo="Nome" placeholder="Como a Ely te chama" ajuda="Aparece nas falas dela." />
        <TextField rotulo="Com erro" value="x" erro="Precisa de pelo menos 2 letras." />

        <SectionHeader titulo="Listas" />
        <ListGroup>
          <ListRow icone="user" area="ely" titulo="Você" valor="Zak" acessorio="seta" onPress={() => {}} />
          <ListRow icone="bell" area="hoje" titulo="Notificações" detalhe="Lembretes, planos, saúde do PC" acessorio="seta" onPress={() => {}} divisor />
          <ListRow icone="moon" titulo="Horário de silêncio" acessorio="switch" ligado={sw} onToggle={setSw} divisor />
          <ListRow icone="log-out" titulo="Desparear" perigo acessorio="seta" onPress={() => setConfirma(true)} divisor />
        </ListGroup>
        <EmptyState icone="inbox" texto="Nenhum treino ainda. Comece pelo da vez." acao={{ rotulo: 'Ver treinos', onPress: () => {} }} />
      </ScrollView>
      <ActionSheet visivel={menu} onFechar={() => setMenu(false)} titulo="Supino reto" opcoes={[
        { rotulo: 'Como fazer', icone: 'info', onPress: () => {} },
        { rotulo: 'Trocar exercício', icone: 'repeat', onPress: () => {} },
        { rotulo: 'Remover', icone: 'trash-2', perigo: true, onPress: () => {} },
      ]} />
      <ConfirmDialog visivel={confirma} titulo="Descartar o treino?" texto="As séries marcadas somem. Não dá para desfazer." confirmar="Descartar" onConfirmar={() => toast.mostrar('Descartado')} onCancelar={() => setConfirma(false)} />
      <Snackbar estado={toast} />
    </View>
  );
}
