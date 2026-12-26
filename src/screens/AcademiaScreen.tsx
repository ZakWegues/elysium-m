import { avisar } from '../lib/aviso';
import { Figura } from '../components/Desenho';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Icone } from '../components/Icone';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import type { Pairing } from '../lib/pairing';
import { callRpc, type CopiaAcademia, type GuiaExercicio, type Treino, type TreinoDoHistorico } from '../lib/rpc';
import {
  apagarTreinoFeito, carregarAcademia, definirAtivo, salvarFichaNova, salvarPreferencias, salvarTreinoFeito, sincronizarAcademia, sincronizarAndamento, treinoAtivoAgora, trocarCopia, useAcademia,
} from '../lib/academiaLocal';
import {
  adicionarExercicio, ajustarDescanso, anteriorDoExercicio, antesNoHistorico, ativoDoHistorico, compararComAntes, esquecido, feitasDoExercicio, fichaComMudancas, marcadas, marcarTodas, montarAtivo,
  moverExercicio, mudarDescansoDoExercicio, mudarDupla, mudarNota, parDe, mudouAFicha, naoMarcadas, paraEnviar, relogio, removerExercicio, resumoLocal, totais,
  trocarExercicio, type TreinoAtivo,
} from '../lib/treinoAtivo';
import { alvoPadrao, comecarSemanaLeve, daParaDesfazerLeve, fraseDaSemanaLeve, fraseDoQueFalta, guiaDe, musculoDe, problemaDaFicha, resumoDoExercicio, resumoDoMes, seriesDaFicha, seriesDaSemana, sugerirSemanaLeve, type SeriesDoMusculo } from '../lib/academiaExtras';
import { lerNumero, mostrarNumero } from '../lib/numeros';
import { errMessage } from '../lib/errors';
import { erroDe } from '../lib/textos';
import { haptica } from '../lib/haptica';
import { emFluxoExterno } from '../lib/atualizacaoOta';
import { useTheme } from '../theme';
import {
  ActionCard, ActionSheet, Button, ConfirmDialog, EmptyState, IconButton, ListGroup, ListRow, NumberField, SectionHeader, Sheet, Snackbar,
  StatTile, Text, TextField, useDesfazer, type OpcaoDaFolha,
} from '../components/ui';
import { CartaoExercicio, type Foco } from '../components/academia/CartaoExercicio';
import { SomEVibracao } from '../components/academia/SomEVibracao';
import { MusicaDoTreino } from '../components/academia/MusicaDoTreino';
import { FichaNova } from '../components/academia/FichaNova';
import { EditarFicha } from '../components/academia/EditarFicha';
import { Biblioteca, Miniatura } from '../components/academia/Biblioteca';
import { CartaoDoMes } from '../components/academia/CartaoDoMes';
import { IconeDoCorpo } from '../components/academia/IconeDoCorpo';
import { parteDoTreino } from '../lib/partesDoCorpo';
import { Musculos } from '../components/academia/Musculos';
import { Anilhas } from '../components/academia/Anilhas';
import { useImagem } from '../components/academia/imagens';

/**
 * 21/12 (Etapa 3) — a Academia em tela cheia, estilo Hevy, feita para usar no celular na academia
 * (o dono: "não quero texto gigantesco, botões esquisitos; quando começo não dá pra tirar; esqueço de
 * terminar e fica rodando; quero mais manual, igual no Hevy, e offline").
 *
 * Início (treinos, música, histórico) → prévia → treino (tabela de séries, descanso, mexer nos
 * exercícios) → resumo (hora e duração editáveis, atualizar a ficha) → salvo. Tudo funciona sem o
 * PC: a cópia e o treino moram no aparelho (`academiaLocal.ts`), a fila sobe depois.
 */

type Tela = { t: 'inicio' } | { t: 'treino' } | { t: 'resumo'; fim: number } | { t: 'historico'; h: TreinoDoHistorico } | { t: 'editar'; a: TreinoAtivo; duracao: number } | { t: 'ficha' }
  | { t: 'editarFicha'; treinos: Treino[]; de: string | null };

const dataCurta = (ms: number) => new Date(ms).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
const hora = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const kgTxt = (n: number) => `${n.toLocaleString('pt-BR')} kg`;
const lerHora = (t: string, base: number): number | null => {
  const m = /^(\d{1,2})[:h]?(\d{2})$/.exec(t.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  const d = new Date(base); d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d.getTime();
};

export default function AcademiaScreen({ pairing, visible, onClose }: { pairing: Pairing; visible: boolean; onClose: () => void }) {
  const { palette, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { copia, ativo, estado, fila } = useAcademia();
  const [tela, setTela] = useState<Tela>({ t: 'inicio' });
  const [previa, setPrevia] = useState<Treino | null>(null);
  const [menu, setMenu] = useState<{ titulo?: string; opcoes: OpcaoDaFolha[] } | null>(null);
  const [confirma, setConfirma] = useState<{ titulo: string; texto?: string; confirmar: string; perigo?: boolean; ok: () => void } | null>(null);
  const [guia, setGuia] = useState<GuiaExercicio | null>(null);
  const [pedirNome, setPedirNome] = useState<{ titulo: string; ok: (nome: string) => void; inicial?: string } | null>(null);
  const [nome, setNome] = useState('');
  const [escolher, setEscolher] = useState<{ titulo: string; fora: string[]; musculo?: string; ok: (nome: string) => void } | null>(null);
  const [musculos, setMusculos] = useState<'semana' | Treino[] | null>(null);
  const [anilhas, setAnilhas] = useState<{ nome: string; kg: number; usar: (kg: number) => void } | null>(null);
  const [foco, setFoco] = useState<Foco>(null);
  const [agora, setAgora] = useState(Date.now());
  const [sinaisAbertos, setSinaisAbertos] = useState(false);
  const [esqueceuVisto, setEsqueceuVisto] = useState(false);
  const toast = useDesfazer();
  const avisouFimDescanso = useRef<number | null>(null);

  // Abriu: lê do aparelho, sobe a fila e relê do PC. Com treino aberto, vai direto para ele.
  useEffect(() => {
    if (!visible) return;
    void carregarAcademia().then(() => sincronizarAcademia(pairing));
    setEsqueceuVisto(false);
  }, [visible, pairing]);
  useEffect(() => { if (visible) setTela(ativo ? { t: 'treino' } : { t: 'inicio' }); }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // 21/12: o PC pode estar com o mesmo treino aberto; a cada 5 s os dois se acertam.
  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => { void sincronizarAndamento(pairing); }, 5000);
    return () => clearInterval(id);
  }, [visible, pairing]);
  // Terminou ou descartou no PC: sai da tela do treino.
  useEffect(() => { if (!ativo) setTela((t) => (t.t === 'treino' || t.t === 'resumo' ? { t: 'inicio' } : t)); }, [ativo]);

  // O relógio só corre com o treino na tela.
  useEffect(() => {
    if (!visible || tela.t !== 'treino') return;
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [visible, tela.t]);
  // Fim do descanso com a tela aberta: a barra sai (o som e a vibração são do sinal nativo, sinais.ts).
  useEffect(() => {
    if (ativo?.descansoAte && agora >= ativo.descansoAte && avisouFimDescanso.current !== ativo.descansoAte) {
      avisouFimDescanso.current = ativo.descansoAte;
      definirAtivo({ ...ativo, descansoAte: null, descansoTotal: 0 });
    }
  }, [agora, ativo]);

  const mudar = (f: (a: TreinoAtivo) => TreinoAtivo | null) => { const a = treinoAtivoAgora(); if (!a) return; const r = f(a); if (r) definirAtivo(r); };
  const vez = copia?.treinos.find((t) => t.id === copia.vez) ?? null;
  const treinosOrdenados = useMemo(() => (copia ? [...copia.treinos].sort((a, b) => (a.id === copia.vez ? -1 : b.id === copia.vez ? 1 : a.ordem - b.ordem)) : []), [copia]);
  const semana = useMemo(() => seriesDaSemana(copia, Date.now()), [copia]);
  const mes = useMemo(() => resumoDoMes(copia, Date.now()), [copia]);
  const sugereLeve = useMemo(() => sugerirSemanaLeve(copia, Date.now()), [copia]), linhaLeve = fraseDaSemanaLeve(copia?.preferencias, Date.now());
  const daFolha: SeriesDoMusculo[] = musculos === 'semana' ? semana : musculos ? seriesDaFicha(musculos, copia) : [];
  const esquecidoAgora = ativo && !esqueceuVisto ? esquecido(ativo, Date.now()) : undefined;

  function comecar(t: Treino) {
    setPrevia(null);
    if (ativo) { toast.mostrar('Já há um treino aberto'); setTela({ t: 'treino' }); return; }
    void haptica.sucesso();
    definirAtivo(montarAtivo(t, copia, Date.now()));
    setTela({ t: 'treino' });
  }

  function terminar() {
    if (!ativo) return;
    setFoco(null);
    if (!marcadas(ativo)) {
      setConfirma({ titulo: 'Nenhuma série marcada', texto: 'Sem série marcada não há o que salvar. Descartar o treino?', confirmar: 'Descartar', ok: descartar });
      return;
    }
    const resto = naoMarcadas(ativo);
    if (resto) {
      setMenu({ titulo: `${resto} série${resto === 1 ? '' : 's'} sem marcar`, opcoes: [
        { rotulo: 'Marcar todas', icone: 'check-square', detalhe: 'As vazias usam o valor anterior', onPress: () => { const m = marcarTodas(ativo, copia); definirAtivo(m); setTela({ t: 'resumo', fim: Date.now() }); } },
        { rotulo: 'Descartar as não marcadas', icone: 'minus-square', onPress: () => setTela({ t: 'resumo', fim: Date.now() }) },
      ] });
      return;
    }
    setTela({ t: 'resumo', fim: Date.now() });
  }

  function descartar() {
    definirAtivo(null);
    setTela({ t: 'inicio' });
    toast.mostrar('Treino descartado');
  }

  function menuDoExercicio(ex: number, a: TreinoAtivo, setA: (f: (a: TreinoAtivo) => TreinoAtivo | null) => void) {
    const e = a.exercicios[ex];
    const g = guiaDe(copia, e.nome), par = parDe(a, ex);
    setMenu({ titulo: e.nome, opcoes: [
      ...(g ? [{ rotulo: 'Como fazer', icone: 'info' as const, onPress: () => setGuia(g) }] : []),
      { rotulo: 'Trocar exercício', icone: 'repeat', onPress: () => setEscolher({ titulo: 'Trocar por', fora: a.exercicios.map((x) => x.nome), musculo: musculoDe(copia, e.nome), ok: (n) => setA((x) => trocarExercicio(x, ex, n, copia)) }) },
      ...(par >= 0 ? [{ rotulo: 'Desfazer a dupla', icone: 'link' as const, onPress: () => setA((x) => mudarDupla(x, Math.min(ex, par), false)) }]
        : ex < a.exercicios.length - 1 ? [{ rotulo: 'Fazer em dupla com o próximo', icone: 'link' as const, detalhe: 'Uma série de cada, descanso só depois das duas', onPress: () => setA((x) => mudarDupla(x, ex, true)) }] : []),
      ...(ex > 0 ? [{ rotulo: 'Mover para cima', icone: 'arrow-up' as const, onPress: () => setA((x) => moverExercicio(x, ex, -1)) }] : []),
      ...(ex < a.exercicios.length - 1 ? [{ rotulo: 'Mover para baixo', icone: 'arrow-down' as const, onPress: () => setA((x) => moverExercicio(x, ex, 1)) }] : []),
      { rotulo: e.nota ? 'Mudar a nota' : 'Nota', icone: 'edit-3', onPress: () => { setNome(e.nota ?? ''); setPedirNome({ titulo: 'Nota', inicial: e.nota, ok: (n) => setA((x) => mudarNota(x, ex, n)) }); } },
      { rotulo: 'Remover exercício', icone: 'trash-2', perigo: true, onPress: () => setA((x) => removerExercicio(x, ex)) },
    ] });
  }

  function menuDoDescanso(ex: number) {
    setMenu({ titulo: 'Descanso', opcoes: [45, 60, 90, 120, 150, 180, 240].map((s) => ({ rotulo: relogio(s * 1000), onPress: () => mudar((x) => mudarDescansoDoExercicio(x, ex, s)) })) });
  }

  function adicionar(setA: (f: (a: TreinoAtivo) => TreinoAtivo | null) => void, a: TreinoAtivo) {
    setEscolher({ titulo: 'Adicionar exercício', fora: a.exercicios.map((e) => e.nome), ok: (n) => setA((x) => adicionarExercicio(x, n, copia)) });
  }

  // ── editar a ficha ───────────────────────────────────────────────────────
  const editarFicha = (de: string | null) => { if (copia) { setPrevia(null); setTela({ t: 'editarFicha', treinos: copia.treinos, de }); } };
  const mudouFicha = tela.t === 'editarFicha' && tela.treinos !== copia?.treinos && JSON.stringify(tela.treinos) !== JSON.stringify(copia?.treinos);
  function sairDaFicha() {
    if (tela.t !== 'editarFicha') return;
    if (!mudouFicha) { setTela({ t: 'inicio' }); return; }
    setConfirma({ titulo: 'Sair sem salvar?', texto: 'As mudanças na ficha somem.', confirmar: 'Sair sem salvar', ok: () => setTela({ t: 'inicio' }) });
  }
  function salvarFicha() {
    if (tela.t !== 'editarFicha' || !copia) return;
    if (!mudouFicha) { setTela({ t: 'inicio' }); return; }
    const problema = problemaDaFicha(tela.treinos);
    if (problema) { toast.mostrar(problema); return; }
    const antes = copia.treinos;
    void salvarFichaNova(pairing, tela.treinos);
    void haptica.sucesso();
    setTela({ t: 'inicio' });
    toast.mostrar('Ficha salva', () => { void salvarFichaNova(pairing, antes); });
  }

  async function importar() {
    const r = await emFluxoExterno(() => DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'], copyToCacheDirectory: true }));
    if (r.canceled || !r.assets[0]) return;
    try {
      const res = await callRpc(pairing, 'academia.importar', { csv: await new File(r.assets[0].uri).text() }, { timeoutMs: 60000 });
      toast.mostrar(res.registros ? `Importei ${res.registros} séries de ${res.treinos} treinos` : 'Nada novo nesse arquivo');
      void sincronizarAcademia(pairing);
    } catch (e) { toast.mostrar(erroDe('importar', errMessage(e))); }
  }

  const menuDoTopo = () => setMenu({ opcoes: [
    ...(copia ? [{ rotulo: 'Editar a ficha', icone: 'edit-3' as const, detalhe: 'Ordem, séries, exercícios e treinos', onPress: () => editarFicha(copia?.vez ?? null) }] : []),
    { rotulo: 'Trocar a ficha', icone: 'camera', detalhe: 'Foto ou texto; precisa do PC', onPress: () => setTela({ t: 'ficha' }) },
    ...(copia?.temFichaAnterior ? [{ rotulo: 'Voltar a ficha anterior', icone: 'rotate-ccw' as const, onPress: () => setConfirma({ titulo: 'Voltar a ficha anterior?', texto: 'A atual vira a "anterior": dá para trocar de novo.', confirmar: 'Voltar', perigo: false, ok: () => { void callRpc(pairing, 'academia.voltarFicha', {}, { timeoutMs: 15000 }).then(() => sincronizarAcademia(pairing)).catch((e) => toast.mostrar(erroDe('voltar a ficha', errMessage(e)))); } }) }] : []),
    { rotulo: 'Som e vibração', icone: 'volume-2', detalhe: 'Fim do descanso, série e recorde', onPress: () => setSinaisAbertos(true) },
    { rotulo: 'Importar histórico (CSV)', icone: 'upload', onPress: () => void importar() },
  ] });

  // ── partes ───────────────────────────────────────────────────────────────
  const topo = (titulo: string, esquerda: { icone: 'chevron-down' | 'chevron-left' | 'x'; rotulo: string; onPress: () => void }, direita?: React.ReactNode) => (
    <View style={[styles.topo, { paddingTop: insets.top + 6, borderBottomColor: palette.divisor, backgroundColor: palette.background }]}>
      <IconButton icone={esquerda.icone} rotulo={esquerda.rotulo} onPress={esquerda.onPress} tamanho={24} />
      <Text variant="subheading" numberOfLines={1} style={{ flex: 1 }}>{titulo}</Text>
      {direita}
    </View>
  );

  const tabela = (a: TreinoAtivo, setA: (f: (a: TreinoAtivo) => TreinoAtivo | null) => void, modo: 'ativo' | 'editar') => (
    <>
      {a.exercicios.map((e, ex) => (
        <CartaoExercicio key={`${e.nome}-${ex}`} pairing={pairing} a={a} ex={ex} copia={copia} mudar={setA} modo={modo} foco={foco} setFoco={setFoco}
          onGuia={() => { const g = guiaDe(copia, e.nome); if (g) setGuia(g); else toast.mostrar('Sem "como fazer" para este exercício'); }}
          onMenu={() => menuDoExercicio(ex, a, setA)} onDescanso={() => menuDoDescanso(ex)}
          onPedirReps={() => toast.mostrar('Ponha as repetições')} onAnilhas={(kg, usar) => setAnilhas({ nome: e.nome, kg, usar })} />
      ))}
      <Button title="Exercício" icone="plus" variant="secondary" largo onPress={() => adicionar(setA, a)} />
    </>
  );

  let corpo: React.ReactNode;
  if (tela.t === 'ficha') {
    corpo = (
      <>
        {topo('Trocar a ficha', { icone: 'chevron-left', rotulo: 'Voltar', onPress: () => setTela({ t: 'inicio' }) })}
        <ScrollView contentContainerStyle={[styles.conteudo, { paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled">
          <FichaNova pairing={pairing} onCancelar={() => setTela({ t: 'inicio' })}
            onSalvou={() => { void callRpc(pairing, 'academia.copia', {}, { timeoutMs: 20000 }).then(trocarCopia).catch(() => avisar('A ficha está no PC. Ela aparece aqui quando a conexão voltar.')); setTela({ t: 'inicio' }); toast.mostrar('Ficha trocada'); }} />
        </ScrollView>
      </>
    );
  } else if (tela.t === 'editarFicha') {
    corpo = (
      <>
        {topo('Editar a ficha', { icone: 'x', rotulo: 'Sair da edição', onPress: sairDaFicha }, <Button title="Salvar" size="p" onPress={salvarFicha} />)}
        <EditarFicha pairing={pairing} copia={copia} treinos={tela.treinos} inicial={tela.de} fim={insets.bottom} setTreinos={(treinos) => setTela((t) => (t.t === 'editarFicha' ? { ...t, treinos } : t))}
          aviso={toast.mostrar} menu={(titulo, opcoes) => setMenu({ titulo, opcoes })} onGuia={setGuia} onMusculos={() => setMusculos(tela.treinos)}
          pedirNome={(titulo, inicial, ok) => { setNome(inicial); setPedirNome({ titulo, inicial, ok }); }} />
      </>
    );
  } else if (tela.t === 'treino' && ativo) {
    const { series, volume } = totais(ativo);
    const resta = ativo.descansoAte ? Math.max(0, ativo.descansoAte - agora) : 0;
    corpo = (
      <>
        {topo(ativo.nome, { icone: 'chevron-down', rotulo: 'Minimizar o treino', onPress: onClose }, <>
          <IconButton icone="volume-2" rotulo="Som e vibração do treino" onPress={() => setSinaisAbertos(true)} />
          <Button title="Terminar" size="p" onPress={terminar} />
        </>)}
        <View style={[styles.faixa, { borderBottomColor: palette.divisor }]}>
          <StatTile valor={relogio(agora - ativo.inicio)} rotulo="Duração" />
          <StatTile valor={volume ? kgTxt(volume) : '0 kg'} rotulo="Volume" />
          <StatTile valor={String(series)} rotulo="Séries" />
        </View>
        <ScrollView contentContainerStyle={[styles.conteudo, { paddingBottom: insets.bottom + (resta ? 150 : 40) }]} keyboardShouldPersistTaps="handled">
          {tabela(ativo, mudar, 'ativo')}
          <Button title="Descartar treino" variant="destructive" onPress={() => setConfirma({ titulo: 'Descartar o treino?', texto: 'As séries marcadas somem; nada vai para o histórico.', confirmar: 'Descartar', ok: descartar })} />
          <SectionHeader titulo="Música" />
          <MusicaDoTreino pairing={pairing} />
        </ScrollView>
        {resta > 0 ? (
          <View style={[styles.descanso, { paddingBottom: insets.bottom + 10, backgroundColor: palette.surface, borderTopColor: palette.divisor }]}>
            <View style={[styles.trilho, { backgroundColor: palette.surface3 }]}>
              <View style={{ width: `${Math.min(100, (resta / Math.max(1, ativo.descansoTotal * 1000)) * 100)}%`, height: '100%', backgroundColor: palette.primary, borderRadius: 2 }} />
            </View>
            <View style={styles.linhaDescanso}>
              <Button title="−15" variant="secondary" size="p" onPress={() => mudar((x) => ajustarDescanso(x, -15, Date.now()))} />
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Text variant="micro">Descanso</Text>
                <Text variant="numero" accessibilityLiveRegion="polite">{relogio(resta)}</Text>
              </View>
              <Button title="+15" variant="secondary" size="p" onPress={() => mudar((x) => ajustarDescanso(x, 15, Date.now()))} />
              <Button title="Pular" variant="ghost" size="p" onPress={() => mudar((x) => ajustarDescanso(x, 'pular', Date.now()))} />
            </View>
          </View>
        ) : null}
      </>
    );
  } else if (tela.t === 'resumo' && ativo) {
    corpo = <Resumo a={ativo} fimInicial={ativo.ultimaSerieEm && esquecido(ativo, tela.fim) ? ativo.ultimaSerieEm : tela.fim} copia={copia}
      onVoltar={() => setTela({ t: 'treino' })}
      onSalvar={async (inicio, fim, atualizarFicha) => {
        const t = paraEnviar(ativo, inicio, fim);
        const ficha = atualizarFicha && copia ? fichaComMudancas(copia.treinos, ativo) : null;
        definirAtivo(null);
        setTela({ t: 'inicio' });
        void haptica.sucesso();
        // Os dois entram na fila já; sem o PC, o aviso não espera a rede desistir.
        const pronto = salvarTreinoFeito(pairing, t, ativo);
        if (ficha) void salvarFichaNova(pairing, ficha);
        const r = await Promise.race([pronto, new Promise<null>((ok) => setTimeout(() => ok(null), 4000))]);
        toast.mostrar(r ? `Treino salvo${r.recordes.length ? ` · ${r.recordes.length} recorde${r.recordes.length === 1 ? '' : 's'}` : ''}` : 'Treino salvo no celular; vai para o PC quando ele estiver ao alcance');
      }} topo={topo} />;
  } else if (tela.t === 'historico') {
    const h = tela.h;
    corpo = (
      <>
        {topo(h.nome, { icone: 'chevron-left', rotulo: 'Voltar', onPress: () => setTela({ t: 'inicio' }) },
          <IconButton icone="more-horizontal" rotulo="Opções do treino" onPress={() => setMenu({ opcoes: [
            { rotulo: 'Editar', icone: 'edit-3', onPress: () => setTela({ t: 'editar', a: ativoDoHistorico(h, copia), duracao: Math.round((h.fim - h.inicio) / 60000) }) },
            { rotulo: 'Apagar', icone: 'trash-2', perigo: true, onPress: () => setConfirma({ titulo: 'Apagar este treino?', texto: 'As séries dele saem do histórico, do anterior e dos recordes.', confirmar: 'Apagar', ok: () => { void apagarTreinoFeito(pairing, h.id); setTela({ t: 'inicio' }); toast.mostrar('Treino apagado'); } }) },
          ] })} />)}
        <ScrollView contentContainerStyle={[styles.conteudo, { paddingBottom: insets.bottom + 40 }]}>
          <Text variant="caption">{dataCurta(h.inicio)} · {hora(h.inicio)}–{hora(h.fim)}</Text>
          <View style={styles.grade}>
            <StatTile valor={`${Math.max(1, Math.round((h.fim - h.inicio) / 60000))} min`} rotulo="Duração" />
            <StatTile valor={kgTxt(h.volume)} rotulo="Volume" />
            <StatTile valor={String(h.series)} rotulo="Séries" />
          </View>
          {h.exercicios.map((e) => (
            <View key={e.nome} style={[styles.bloco, { backgroundColor: palette.surface }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Miniatura pairing={pairing} nome={e.nome} guia={guiaDe(copia, e.nome)} lado={40} />
                <Text variant="bodyStrong" color={palette.primary} style={{ flex: 1 }}>{e.nome}</Text>
              </View>
              {e.nota ? <Text variant="caption">{e.nota}</Text> : null}
              {((c) => (c ? <Text variant="caption" color={c.sinal > 0 ? palette.success : palette.textMuted}>{c.texto}</Text> : null))(compararComAntes(e.series, antesNoHistorico(copia, h.inicio, e.nome)))}
              {e.series.map((s, i) => (
                <View key={i} style={styles.linhaHist}>
                  <Text variant="label" style={{ width: 28 }} color={s.tipo && s.tipo !== 'normal' ? palette.warning : palette.textMuted}>{s.tipo === 'aquecimento' ? 'A' : s.tipo === 'falha' ? 'F' : s.tipo === 'drop' ? 'D' : i + 1}</Text>
                  <Text variant="body" style={{ fontVariant: ['tabular-nums'] }}>{s.kg !== undefined ? `${mostrarNumero(s.kg)} kg × ` : ''}{s.reps}</Text>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      </>
    );
  } else if (tela.t === 'editar') {
    const ed = tela.a;
    const setEd = (f: (a: TreinoAtivo) => TreinoAtivo | null) => { const r = f(ed); if (r) setTela({ ...tela, a: r }); };
    corpo = (
      <>
        {topo('Editar treino', { icone: 'x', rotulo: 'Cancelar a edição', onPress: () => setTela({ t: 'inicio' }) },
          <Button title="Salvar" size="p" onPress={() => {
            const salvar = (x: TreinoAtivo) => {
              const t = paraEnviar(x, x.inicio, x.inicio + tela.duracao * 60000);
              if (!t.exercicios.length) { toast.mostrar('Marque pelo menos uma série'); return; }
              void salvarTreinoFeito(pairing, t);
              setTela({ t: 'inicio' });
              toast.mostrar('Treino atualizado');
            };
            const n = naoMarcadas(ed);
            if (!n) { salvar(ed); return; }
            setMenu({ titulo: `${n} ${n === 1 ? 'série' : 'séries'} sem marcar`, opcoes: [
              { rotulo: 'Marcar todas', icone: 'check-square', onPress: () => salvar(marcarTodas(ed, null)) },
              { rotulo: n === 1 ? 'Descartar a não marcada' : 'Descartar as não marcadas', icone: 'minus-square', onPress: () => salvar(ed) },
            ] });
          }} />)}
        <ScrollView contentContainerStyle={[styles.conteudo, { paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled">
          <HoraEDuracao inicio={ed.inicio} duracao={tela.duracao} onInicio={(i) => setTela({ ...tela, a: { ...ed, inicio: i } })} onDuracao={(d) => setTela({ ...tela, duracao: d })} />
          {tabela(ed, setEd, 'editar')}
        </ScrollView>
      </>
    );
  } else {
    // Início
    const ultimo = copia?.historico[0];
    corpo = (
      <>
        {topo('Academia', { icone: 'chevron-down', rotulo: 'Fechar a Academia', onPress: onClose }, <IconButton icone="more-horizontal" rotulo="Mais opções da Academia" onPress={menuDoTopo} />)}
        <ScrollView contentContainerStyle={[styles.conteudo, { paddingBottom: insets.bottom + 40 }]}>
          {estado === 'sem-conexao' || fila ? (
            <Text variant="micro">{fila ? `${fila} mudança${fila === 1 ? '' : 's'} esperando o PC` : 'Sem o PC agora: usando a cópia do celular'}</Text>
          ) : null}
          {ativo ? (
            <ActionCard area="academia" figura={<IconeDoCorpo parte={parteDoTreino(ativo, copia)} lado={48} />} titulo={ativo.nome} detalhe={`Em andamento · ${relogio(Date.now() - ativo.inicio)}`} destaque onPress={() => setTela({ t: 'treino' })} />
          ) : null}
          {!copia ? (
            <EmptyState icone="wifi-off" texto="Abra a Academia uma vez com o PC ligado para guardar a ficha no celular." acao={{ rotulo: 'Tentar de novo', onPress: () => void sincronizarAcademia(pairing) }} />
          ) : !copia.treinos.length ? (
            <EmptyState icone="clipboard" figura={<Figura nome="haltere" lado={76} />} texto="Ainda não há ficha. Mande a foto ou o texto dela." acao={{ rotulo: 'Mandar a ficha', onPress: () => setTela({ t: 'ficha' }) }} />
          ) : (
            <>
              {mes ? null : (
                <View style={styles.grade}>
                  <StatTile valor={String(copia.treinosNoMes)} rotulo="Este mês" />
                  <StatTile valor={ultimo ? diasAtras(ultimo.inicio) : '—'} rotulo="Último treino" />
                </View>
              )}
              {linhaLeve ? (
                <View style={[styles.bloco, { backgroundColor: palette.surface, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
                  <Text variant="body" style={{ flex: 1 }}>{linhaLeve}</Text>
                  {daParaDesfazerLeve(copia) && <Button title="Desfazer" size="p" variant="ghost" onPress={() => void salvarPreferencias(pairing, ({ leve: _l, ...p }) => p)} />}
                </View>
              ) : sugereLeve ? (
                <View style={[styles.bloco, { backgroundColor: palette.surface, gap: 12 }]}>
                  <Text variant="body">{sugereLeve}</Text>
                  <View style={styles.linhaDescanso}>
                    <Button title="Fazer semana leve" style={{ flex: 1 }} onPress={() => { void haptica.sucesso(); void salvarPreferencias(pairing, (p) => ({ ...p, leve: comecarSemanaLeve(copia, Date.now()) })); }} />
                    <Button title="Agora não" variant="ghost" onPress={() => void salvarPreferencias(pairing, (p) => ({ ...p, leveNao: Date.now() }))} />
                  </View>
                </View>
              ) : null}
              <SectionHeader titulo="Treinos" acao={{ rotulo: 'Editar', onPress: () => editarFicha(copia?.vez ?? null) }} />
              {treinosOrdenados.map((t) => (
                <ActionCard key={t.id} area="academia" figura={<IconeDoCorpo parte={parteDoTreino(t, copia)} lado={56} />} titulo={t.nome} destaque={t.id === vez?.id} selo={t.id === vez?.id ? 'Hoje' : undefined}
                  detalhe={t.exercicios.map((e) => e.nome).join(' · ')} onPress={() => setPrevia(t)}
                  rodape={ativo ? undefined : <Button title="Começar" size="m" largo variant={t.id === vez?.id ? 'primary' : 'secondary'} onPress={() => comecar(t)} />} />
              ))}
              {mes ? <View style={{ marginTop: 12 }}><CartaoDoMes r={mes} /></View> : null}
              {semana.length ? (
                <>
                  <SectionHeader titulo="Séries na semana" acao={{ rotulo: 'Ver tudo', onPress: () => setMusculos('semana') }} />
                  <Pressable onPress={() => setMusculos('semana')} accessibilityRole="button" accessibilityLabel={`Séries na semana. ${fraseDoQueFalta(semana)}`} style={[styles.bloco, { backgroundColor: palette.surface, gap: 14 }]}>
                    <Text variant="bodyStrong">{fraseDoQueFalta(semana)}</Text>
                    <Musculos lista={[...semana].sort((a, b) => b.falta / b.alvo[0] - a.falta / a.alvo[0]).slice(0, 4)} />
                  </Pressable>
                </>
              ) : null}
            </>
          )}
          <SectionHeader titulo="Música" />
          <MusicaDoTreino pairing={pairing} />
          {copia?.historico.length ? (
            <>
              <SectionHeader titulo="Histórico" />
              <ListGroup>
                {copia.historico.slice(0, 15).map((h, i) => (
                  <ListRow key={h.id} esquerda={<IconeDoCorpo parte={parteDoTreino(h, copia)} lado={40} />} titulo={h.nome} detalhe={`${dataCurta(h.inicio)} · ${Math.max(1, Math.round((h.fim - h.inicio) / 60000))} min · ${h.series} ${h.series === 1 ? 'série' : 'séries'}`}
                    valor={kgTxt(h.volume)} acessorio="seta" divisor={i > 0} onPress={() => setTela({ t: 'historico', h })} />
                ))}
              </ListGroup>
            </>
          ) : null}
        </ScrollView>
      </>
    );
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => (tela.t === 'inicio' || tela.t === 'treino' ? onClose() : tela.t === 'editarFicha' ? sairDaFicha() : setTela({ t: ativo ? 'treino' : 'inicio' }))} statusBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: palette.background }}>
        {corpo}
        <Snackbar estado={toast} />
      </KeyboardAvoidingView>
      </GestureHandlerRootView>

      <Sheet visivel={!!previa} onFechar={() => setPrevia(null)} titulo={previa?.nome}>
        {previa ? (
          <View style={{ gap: tokens.spacing.md }}>
            <ListGroup>
              {previa.exercicios.map((e, i) => {
                const ant = anteriorDoExercicio(copia, e.nome).filter((s) => s.tipo !== 'aquecimento');
                const melhor = ant.reduce<typeof ant[number] | null>((m, s) => (!m || (s.kg ?? 0) > (m.kg ?? 0) ? s : m), null);
                return <ListRow key={e.nome} esquerda={<Miniatura pairing={pairing} nome={e.nome} guia={guiaDe(copia, e.nome)} lado={40} />} titulo={e.nome} detalhe={resumoDoExercicio(e)} valor={melhor ? `${melhor.kg !== undefined ? `${mostrarNumero(melhor.kg)} kg × ` : ''}${melhor.reps}` : undefined} divisor={i > 0} />;
              })}
            </ListGroup>
            <Button title={ativo ? 'Voltar ao treino aberto' : 'Começar treino'} size="g" largo onPress={() => comecar(previa)} />
            <Button title="Editar este treino" icone="edit-3" variant="ghost" onPress={() => editarFicha(previa.id)} />
          </View>
        ) : null}
      </Sheet>

      <Sheet visivel={!!guia} onFechar={() => setGuia(null)} titulo={guia?.nome}>
        {guia ? <ComoFazer pairing={pairing} g={guia} /> : null}
      </Sheet>

      <Biblioteca pairing={pairing} copia={copia} visivel={!!escolher} titulo={escolher?.titulo ?? ''} fora={escolher?.fora ?? []} musculo={escolher?.musculo} onFechar={() => setEscolher(null)}
        onEscolher={(n) => { const e = escolher; setEscolher(null); e?.ok(n); }} />

      <Sheet visivel={sinaisAbertos} onFechar={() => setSinaisAbertos(false)} titulo="Som e vibração">
        <SomEVibracao />
      </Sheet>

      <Sheet visivel={!!musculos} onFechar={() => setMusculos(null)} titulo={musculos === 'semana' ? 'Séries na semana' : 'Séries desta ficha'}>
        <View style={{ gap: tokens.spacing.sm }}>
          <Text variant="caption">{musculos === 'semana' ? 'De segunda até agora.' : 'Fazendo cada treino uma vez por semana.'} O músculo principal conta 1 e o que ajuda conta meia; aquecimento não conta. Toque para mudar a faixa.</Text>
          <Musculos lista={daFolha} onAlvo={(m, alvo) => void salvarPreferencias(pairing, (p) => { const { [m]: _x, ...resto } = p.alvos; const padrao = alvoPadrao(m); return { ...p, alvos: !alvo || (alvo[0] === padrao[0] && alvo[1] === padrao[1]) ? resto : { ...resto, [m]: alvo } }; })} />
        </View>
      </Sheet>

      <Anilhas aberto={anilhas} copia={copia} onFechar={() => setAnilhas(null)} onUsar={(kg) => { anilhas?.usar(kg); setAnilhas(null); }}
        onPreferencias={(f) => void salvarPreferencias(pairing, f)} />

      <Sheet visivel={!!pedirNome} onFechar={() => setPedirNome(null)} titulo={pedirNome?.titulo}>
        <View style={{ gap: tokens.spacing.md }}>
          <TextField value={nome} onChangeText={setNome} autoFocus maxLength={pedirNome?.titulo === 'Nota' ? 200 : 80} returnKeyType="done"
            onSubmitEditing={() => { const p = pedirNome; setPedirNome(null); if (p && (nome.trim() || p.titulo === 'Nota')) p.ok(nome); }} />
          <Button title="Ok" size="g" largo disabled={!nome.trim() && pedirNome?.titulo !== 'Nota'} onPress={() => { const p = pedirNome; setPedirNome(null); p?.ok(nome); }} />
        </View>
      </Sheet>

      <ActionSheet visivel={!!menu} onFechar={() => setMenu(null)} titulo={menu?.titulo} opcoes={menu?.opcoes ?? []} />
      <ConfirmDialog visivel={!!confirma} titulo={confirma?.titulo ?? ''} texto={confirma?.texto} confirmar={confirma?.confirmar ?? 'Ok'} perigo={confirma?.perigo}
        onConfirmar={() => { const c = confirma; setConfirma(null); c?.ok(); }} onCancelar={() => setConfirma(null)} />
      {/* Treino esquecido: 3 h sem série nova. */}
      <ConfirmDialog visivel={visible && !!esquecidoAgora && tela.t !== 'resumo'}
        titulo={esquecidoAgora?.fim ? `Terminar às ${hora(esquecidoAgora.fim)}?` : 'Treino esquecido aberto'}
        texto={esquecidoAgora?.fim ? `A última série foi às ${hora(esquecidoAgora.fim)}. A duração vai até ela e só as séries marcadas contam.` : 'Nenhuma série marcada há mais de 3 horas.'}
        confirmar={esquecidoAgora?.fim ? 'Terminar' : 'Descartar'} cancelar="Continuar o treino" perigo={!esquecidoAgora?.fim}
        onConfirmar={() => { setEsqueceuVisto(true); if (esquecidoAgora?.fim && ativo) setTela({ t: 'resumo', fim: esquecidoAgora.fim }); else descartar(); }}
        onCancelar={() => setEsqueceuVisto(true)} />
    </Modal>
  );
}

function diasAtras(ms: number): string {
  const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86400_000);
  return d <= 0 ? 'Hoje' : d === 1 ? 'Ontem' : `Há ${d} dias`;
}

/** Hora de início e duração, editáveis (esqueceu de terminar / começou antes de abrir o app). */
function HoraEDuracao({ inicio, duracao, onInicio, onDuracao }: { inicio: number; duracao: number; onInicio: (ms: number) => void; onDuracao: (min: number) => void }) {
  const [txt, setTxt] = useState(hora(inicio));
  const [dur, setDur] = useState(String(duracao));
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <TextField rotulo="Começou às" value={txt} onChangeText={(t) => { setTxt(t); const h = lerHora(t, inicio); if (h) onInicio(h); }} keyboardType="numbers-and-punctuation" maxLength={5}
          onEndEditing={() => { if (!lerHora(txt, inicio)) setTxt(hora(inicio)); }} />
      </View>
      <View style={{ gap: 6 }}>
        <Text variant="label" color={palette.textMuted}>Duração (min)</Text>
        <View style={{ height: 48, justifyContent: 'center' }}><NumberField rotulo="Duração em minutos" valor={dur} passo={5} min={1} max={600} largura={70}
          onChange={(v) => { setDur(v); const n = lerNumero(v); if (n && n > 0) onDuracao(Math.round(n)); }} /></View>
      </View>
    </View>
  );
}

/** Terminar: volume, duração, séries, recordes, a melhor série de cada exercício; hora e duração editáveis. */
function Resumo({ a, fimInicial, copia, onVoltar, onSalvar, topo }: {
  a: TreinoAtivo; fimInicial: number; copia: CopiaAcademia | null; onVoltar: () => void;
  onSalvar: (inicio: number, fim: number, atualizarFicha: boolean) => Promise<void>;
  topo: (titulo: string, esq: { icone: 'chevron-left'; rotulo: string; onPress: () => void }) => React.ReactNode;
}) {
  const { palette, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [inicio, setInicio] = useState(a.inicio);
  const [duracao, setDuracao] = useState(Math.max(1, Math.round((fimInicial - a.inicio) / 60000)));
  const [ficha, setFicha] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const { series, volume } = totais(a);
  const { melhores, recordes } = resumoLocal(a, copia);
  const treino = copia?.treinos.find((t) => t.id === a.treinoId);
  const mudou = mudouAFicha(a, treino);
  return (
    <>
      {topo('Resumo', { icone: 'chevron-left', rotulo: 'Voltar ao treino', onPress: onVoltar })}
      <ScrollView contentContainerStyle={[styles.conteudo, { paddingBottom: insets.bottom + 110 }]} keyboardShouldPersistTaps="handled">
        <Text variant="title">{a.nome}</Text>
        <StatTile valor={kgTxt(volume)} rotulo="Volume" grande destaque />
        <View style={styles.grade}>
          <StatTile valor={`${duracao} min`} rotulo="Duração" />
          <StatTile valor={String(series)} rotulo="Séries" />
          <StatTile valor={String(recordes.length)} rotulo="Recordes" destaque={recordes.length > 0} />
        </View>
        <HoraEDuracao inicio={inicio} duracao={duracao} onInicio={setInicio} onDuracao={setDuracao} />
        {melhores.length ? (
          <>
            <SectionHeader titulo="Melhor série" />
            <ListGroup>
              {melhores.map((m, i) => (
                <ListRow key={m.exercicio} titulo={m.exercicio} detalhe={compararComAntes(a.exercicios.filter((e) => e.nome === m.exercicio).flatMap(feitasDoExercicio), anteriorDoExercicio(copia, m.exercicio))?.texto} valor={`${m.kg !== null ? `${mostrarNumero(m.kg)} kg × ` : ''}${m.reps}`} divisor={i > 0}
                  direita={recordes.some((r) => r.exercicio === m.exercicio) ? <Icone name="award" size={16} color={palette.primary} /> : undefined} />
              ))}
            </ListGroup>
          </>
        ) : null}
        {mudou ? (
          <ListGroup>
            <ListRow icone="clipboard" titulo="Atualizar a ficha" detalhe="Com os exercícios e séries de hoje" acessorio="switch" ligado={ficha} onToggle={setFicha} />
          </ListGroup>
        ) : null}
      </ScrollView>
      <View style={[styles.rodape, { paddingBottom: insets.bottom + 12, backgroundColor: palette.background, borderTopColor: palette.divisor, gap: tokens.spacing.xs }]}>
        <Button title="Salvar treino" size="g" largo loading={salvando} onPress={async () => { setSalvando(true); await onSalvar(inicio, inicio + duracao * 60000, ficha); }} />
      </View>
    </>
  );
}

/** Como fazer: a imagem (ou o mapa dos músculos), os músculos e o passo a passo. */
function ComoFazer({ pairing, g }: { pairing: Pairing; g: GuiaExercicio }) {
  const { palette, tokens } = useTheme();
  const img = useImagem(pairing, g.id);
  return (
    <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: tokens.spacing.sm }}>
      {img ? <Image source={{ uri: img }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: '#fff' }} resizeMode="contain" accessibilityLabel={g.nome} />
        : <View style={{ alignItems: 'center' }}><SvgXml xml={g.mapa} width={170} height={165} color={palette.primary} /></View>}
      <Text variant="caption"><Text variant="caption" color={palette.primary}>{g.primarios.join(', ')}</Text>{g.secundarios.length ? ` · também ${g.secundarios.join(', ')}` : ''}</Text>
      {g.passos.map((p, i) => <Text key={i} variant="body">{i + 1}. {p}</Text>)}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  faixa: { flexDirection: 'row', gap: 10, paddingVertical: 10, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  conteudo: { padding: 16, gap: 12 },
  grade: { flexDirection: 'row', gap: 10 },
  bloco: { padding: 14, borderRadius: 16, gap: 4 },
  linhaHist: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  descanso: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 10, paddingHorizontal: 16, gap: 10, borderTopWidth: StyleSheet.hairlineWidth },
  trilho: { height: 4, borderRadius: 2, overflow: 'hidden' },
  linhaDescanso: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rodape: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
});
