import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, ScrollView, SectionList, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, SlideInRight, SlideOutRight } from 'react-native-reanimated';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone, type NomeDeIcone } from '../components/Icone';
import { Pairing } from '../lib/pairing';
import { mudarHoje, sincronizarHoje, useHoje } from '../lib/hojeOffline';
import { callRpc, Tarefa } from '../lib/rpc';
import { errMessage } from '../lib/errors';
import { haptica } from '../lib/haptica';
import { agruparTarefas, atrasada, detalheDaTarefa, filtrarTarefas, mascaraHora, montarQuando, proximosDias, quandoTarefa, validarHora } from '../lib/tarefasUi';
import { noDia, semanaDe } from '../lib/meuDia';
import { useTheme } from '../theme';
import { Figura } from '../components/Desenho';
import { Button, GlassModal, Snackbar, SobreposicaoContext, Text, useDesfazer, FundoVidro } from '../components/ui';
import { estourarNoToque } from '../components/Estouros';
import { useAbaAtiva } from '../components/AbaViva';

/**
 * Tarefas em tela cheia (fase 18, 08/10). O dono: a lista do Hoje "não dá pra deixar em tela
 * cheia e tem uma parte cortada". Aqui ela ocupa a tela toda, agrupada como no Todoist
 * (Atrasadas / Hoje / Amanhã / Próximos / Sem data / Feitas), com:
 *  - quick add com prévia do que a Ely entendeu ("prova sexta 14h" → "sex 14:00 · aviso na véspera");
 *  - deslizar para a direita conclui; para a esquerda mostra Mudar dia e Apagar;
 *  - "Desfazer" por 5 s em vez de perguntar antes;
 *  - toque no texto edita (texto, dia, hora, estrela, repetição, ressalva);
 *  - toque no círculo conclui com ressalva opcional.
 */

type Filtro = 'abertas' | 'feitas' | 'todas';
const ADIAMENTOS: { k: '1h' | 'hoje16' | 'amanha' | 'semana'; t: string; icone: NomeDeIcone }[] = [
  { k: '1h', t: 'Daqui a 1 hora', icone: 'clock' },
  { k: 'hoje16', t: 'Hoje às 16h', icone: 'sun' },
  { k: 'amanha', t: 'Amanhã', icone: 'sunrise' },
  { k: 'semana', t: 'Semana que vem', icone: 'calendar' },
];

export default function TarefasScreen({ pairing, onClose, onMudou, abrirNova = false }: {
  pairing: Pairing; onClose: () => void; onMudou: (tarefasDoHoje: Tarefa[]) => void; abrirNova?: boolean;
}) {
  const { palette, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  // 16/12: as tarefas moram na cópia do Hoje (abrem sem internet); concluir, reabrir, adiar e anotar vão pela fila.
  const todas = useHoje().copia.tarefas;
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('abertas');
  /** 26/12: a semana à vista: o dia tocado na faixa ('2026-12-27'), ou todos. */
  const [diaVisto, setDiaVisto] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [escondidas, setEscondidas] = useState<Set<string>>(new Set());
  const [editando, setEditando] = useState<Tarefa | 'nova' | null>(abrirNova ? 'nova' : null);
  const [adiando, setAdiando] = useState<Tarefa | null>(null);
  const [concluindo, setConcluindo] = useState<Tarefa | null>(null);
  const [ressalva, setRessalva] = useState('');
  const desfazer = useDesfazer();
  const sobreposicao = useContext(SobreposicaoContext);

  useEffect(() => {
    sobreposicao?.mais();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => { sobreposicao?.menos(); sub.remove(); };
  }, [sobreposicao, onClose]);
  // Hoje escondido por fora (o "Ely" leva ao Chat): fecha, senão a barra de abas some junto.
  const ativa = useAbaAtiva();
  useEffect(() => { if (!ativa) onClose(); }, [ativa, onClose]);

  const carregar = useCallback(async () => {
    const ok = await sincronizarHoje(pairing);
    setErro(ok ? null : 'Sem o PC agora. O que mudar aqui sobe quando ele voltar.');
  }, [pairing]);
  useEffect(() => { void carregar(); }, [carregar]);

  /** Depois de qualquer mudança: relê tudo e avisa o Hoje (que mostra só as do dia). */
  const aposMudar = useCallback(async (doHoje?: Tarefa[]) => {
    if (doHoje) onMudou(doHoje);
    await carregar();
  }, [carregar, onMudou]);

  const visiveis = useMemo(() => {
    const base = (todas ?? []).filter(t => !escondidas.has(t.id));
    const porFiltro = filtro === 'abertas' ? base.filter(t => !t.feita) : filtro === 'feitas' ? base.filter(t => t.feita) : base;
    const semana = filtro === 'abertas' && diaVisto ? semanaDe(porFiltro).find(d => d.dia === diaVisto) : undefined;
    return filtrarTarefas(semana?.tarefas ?? porFiltro, busca);
  }, [todas, escondidas, filtro, busca, diaVisto]);
  const semana = useMemo(() => semanaDe((todas ?? []).filter(t => !escondidas.has(t.id))), [todas, escondidas]);
  const secoes = useMemo(() => agruparTarefas(visiveis), [visiveis]);
  const nAtrasadas = useMemo(() => (todas ?? []).filter(t => atrasada(t)).length, [todas]);

  // ── ações ──
  async function concluirRapido(t: Tarefa) {
    haptica.sucesso();
    estourarNoToque();
    desfazer.mostrar(`Concluída: ${t.texto}`, async () => {
      try { await mudarHoje(pairing, 'tarefas.reabrir', { id: t.id }); } catch (e) { Alert.alert('Não deu para desfazer', errMessage(e)); }
    });
    try { await mudarHoje(pairing, 'tarefas.concluir', { id: t.id }); }
    catch (e) { Alert.alert('Não deu para concluir', errMessage(e)); }
  }

  async function concluirComRessalva() {
    const t = concluindo;
    if (!t) return;
    const texto = ressalva.trim();
    setConcluindo(null);
    haptica.sucesso();
    try {
      setRessalva('');
      await mudarHoje(pairing, 'tarefas.concluir', { id: t.id, ressalva: texto || undefined });
    } catch (e) {
      // A ressalva digitada não se perde: o modal volta com ela.
      Alert.alert('Não deu para concluir', errMessage(e));
      setConcluindo(t);
    }
  }

  async function reabrir(t: Tarefa) {
    haptica.leve();
    try { await mudarHoje(pairing, 'tarefas.reabrir', { id: t.id }); }
    catch (e) { Alert.alert('Não deu para reabrir', errMessage(e)); }
  }

  /** Apagar não pergunta antes: some na hora, e o PC só apaga se ninguém desfizer em 5 s. */
  function apagar(t: Tarefa) {
    haptica.medio();
    setEscondidas(s => new Set(s).add(t.id));
    desfazer.mostrar(`Apagada: ${t.texto}`,
      () => setEscondidas(s => { const n = new Set(s); n.delete(t.id); return n; }),
      async () => {
        try { await mudarHoje(pairing, 'tarefas.delete', { id: t.id }); }
        catch (e) { Alert.alert('Não deu para apagar', errMessage(e)); setEscondidas(s => { const n = new Set(s); n.delete(t.id); return n; }); }
      });
  }

  async function adiar(t: Tarefa, para: (typeof ADIAMENTOS)[number]['k']) {
    setAdiando(null);
    haptica.leve();
    try {
      await mudarHoje(pairing, 'tarefas.adiar', { id: t.id, para });
    } catch (e) { Alert.alert('Não deu para adiar', errMessage(e)); }
  }

  async function mudarDeDia(t: Tarefa, dia: string) {
    setAdiando(null);
    haptica.leve();
    try { await mudarHoje(pairing, 'tarefas.editar', { id: t.id, ...noDia(t, dia) }); }
    catch (e) { Alert.alert('Não deu para mudar o dia', errMessage(e)); }
  }

  function reagendarAtrasadas() {
    haptica.leve();
    Alert.alert(`Reagendar ${nAtrasadas} atrasada${nAtrasadas === 1 ? '' : 's'}`, 'Para quando?', [
      { text: 'Cancelar', style: 'cancel' },
      ...(['hoje16', 'amanha', 'semana'] as const).map(para => ({
        text: para === 'hoje16' ? 'Hoje 16h' : para === 'amanha' ? 'Amanhã' : 'Semana que vem',
        onPress: async () => {
          try { await Promise.all((todas ?? []).filter(t => atrasada(t)).map(t => mudarHoje(pairing, 'tarefas.adiar', { id: t.id, para }))); }
          catch (e) { Alert.alert('Não deu para reagendar', errMessage(e)); }
        },
      })),
    ]);
  }

  return (
    <Animated.View entering={SlideInRight.duration(220)} exiting={SlideOutRight.duration(180)} style={[StyleSheet.absoluteFill, styles.camada, { backgroundColor: palette.background }]}>
      <View style={[styles.topo, { paddingTop: insets.top + 8, borderBottomColor: palette.border }]}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Voltar" style={styles.icone}>
          <Icone name="arrow-left" size={22} color={palette.text} />
        </Pressable>
        <Text variant="heading" style={{ flex: 1 }}>Tarefas</Text>
      </View>

      <QuickAdd pairing={pairing} aoCriar={aposMudar} aoAbrir={() => setEditando('nova')} />

      {/* Filtros e busca */}
      <View style={[styles.linha, { paddingHorizontal: tokens.spacing.lg, paddingBottom: 8, flexWrap: 'wrap' }]}>
        {(['abertas', 'feitas', 'todas'] as const).map(f => {
          const on = f === filtro;
          return (
            <Pressable key={f} onPress={() => { haptica.tique(); setFiltro(f); }} hitSlop={{ top: 4, bottom: 4 }} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={[styles.chip, { borderColor: on ? palette.primary : palette.border, backgroundColor: on ? palette.primarySoft : 'transparent' }]}>
              <FundoVidro cor={on ? palette.primarySoft : undefined} />
              <Text variant="caption" color={on ? palette.primary : palette.text} maxFontSizeMultiplier={1.3}>{f === 'abertas' ? 'Abertas' : f === 'feitas' ? 'Feitas (30 dias)' : 'Todas'}</Text>
            </Pressable>
          );
        })}
        <View style={[styles.busca, { borderColor: palette.border, borderRadius: tokens.radii.md }]}>
          <Icone name="search" size={14} color={palette.textMuted} />
          <TextInput value={busca} onChangeText={setBusca} placeholder="Buscar" placeholderTextColor={palette.textMuted} style={{ flex: 1, color: palette.text, paddingVertical: 6, fontSize: 14 }} />
        </View>
      </View>

      {todas !== null && filtro === 'abertas' && !busca && (
        <FaixaDaSemana dias={semana} marcado={diaVisto} rotulo="Ver" aoTocar={d => setDiaVisto(v => (v === d ? null : d))} style={{ paddingHorizontal: tokens.spacing.lg, paddingBottom: 8 }} />
      )}

      {todas === null && !erro && <ActivityIndicator color={palette.primary} style={{ marginTop: 24 }} />}
      {erro && (
        <View style={{ padding: tokens.spacing.lg, gap: 10 }}>
          <Text variant="caption" color={palette.error}>{/não existe|unknown|404/i.test(erro) ? 'O PC precisa da versão 2.3 para a tela cheia de tarefas.' : `Não consegui falar com o PC: ${erro}`}</Text>
          <Button title="Tentar de novo" variant="secondary" onPress={() => void carregar()} />
        </View>
      )}

      {todas !== null && (
        <SectionList
          sections={secoes}
          keyExtractor={t => t.id}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingHorizontal: tokens.spacing.lg, paddingBottom: insets.bottom + 96 }}
          ListEmptyComponent={
            <Text variant="caption" color={palette.textMuted} style={{ marginTop: 16 }}>
              {busca ? 'Nada com esse texto.' : filtro === 'abertas' && diaVisto ? 'Nada nesse dia.' : filtro === 'feitas' ? 'Nada concluído nos últimos 30 dias.' : 'Lista limpa. Escreva acima: "prova de física sexta 14h" já vira lembrete.'}
            </Text>
          }
          renderSectionHeader={({ section }) => (
            <View style={[styles.secaoTopo, { marginTop: 14 }]}>
              <Text variant="label" color={section.chave === 'atrasadas' ? palette.error : palette.textMuted} style={{ letterSpacing: 1.4, flex: 1 }}>{section.titulo} · {section.data.length}</Text>
              {section.chave === 'atrasadas' && (
                <Pressable onPress={reagendarAtrasadas} hitSlop={13} accessibilityRole="button" style={styles.linha}>
                  <Icone name="calendar" size={13} color={palette.primary} />
                  <Text variant="label" color={palette.primary}>Reagendar</Text>
                </Pressable>
              )}
            </View>
          )}
          renderItem={({ item }) => (
            <Animated.View layout={LinearTransition.duration(180)} entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)}>
              <LinhaTarefa
                t={item}
                aoTocarCirculo={() => (item.feita ? void reabrir(item) : (setRessalva(item.ressalva ?? ''), setConcluindo(item)))}
                aoEditar={() => setEditando(item)}
                aoConcluirRapido={() => void concluirRapido(item)}
                aoAdiar={() => setAdiando(item)}
                aoApagar={() => apagar(item)}
              />
            </Animated.View>
          )}
        />
      )}

      <Snackbar estado={desfazer} />

      <GlassModal title="Concluir" visible={concluindo !== null} onClose={() => setConcluindo(null)}>
        {concluindo && (
          <View style={{ gap: tokens.spacing.md }}>
            <Text variant="subheading">{concluindo.texto}</Text>
            <Text variant="caption" color={palette.textMuted}>Ressalva (opcional): o que ficou de fora, uma observação.</Text>
            <TextInput value={ressalva} onChangeText={setRessalva} multiline maxLength={300} placeholder="Ex.: fiz, mas faltou revisar o capítulo 3" placeholderTextColor={palette.textMuted}
              style={[styles.campo, { minHeight: 80, textAlignVertical: 'top', borderColor: palette.border, color: palette.text, borderRadius: tokens.radii.md }]} />
            <Button title="Concluir" onPress={() => void concluirComRessalva()} />
          </View>
        )}
      </GlassModal>

      <GlassModal title="Mudar de dia" visible={adiando !== null} onClose={() => setAdiando(null)}>
        {adiando && (
          <View style={{ gap: 4 }}>
            <Text variant="caption" color={palette.textMuted} numberOfLines={2}>{adiando.texto}</Text>
            <FaixaDaSemana dias={semana} marcado={adiando.prazo === undefined ? null : semana.find(d => d.tarefas.some(t => t.id === adiando.id))?.dia ?? null} rotulo="Mudar para" aoTocar={d => void mudarDeDia(adiando, d)} style={{ paddingVertical: 8 }} />
            {ADIAMENTOS.filter(a => a.k !== 'amanha').map(a => (
              <Pressable key={a.k} onPress={() => void adiar(adiando, a.k)} accessibilityRole="button" style={[styles.linha, { minHeight: 52 }]}>
                <Icone name={a.icone} size={18} color={palette.primary} />
                <Text variant="body">{a.t}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </GlassModal>


      <GlassModal title={editando === 'nova' ? 'Nova tarefa' : 'Editar tarefa'} visible={editando !== null} onClose={() => setEditando(null)} altura="cheia">
        {editando && (
          <EditorTarefa
            pairing={pairing}
            base={editando === 'nova' ? null : editando}
            aoTerminar={async (doHoje) => { setEditando(null); await aposMudar(doHoje); }}
            aoApagar={editando === 'nova' ? undefined : () => { const t = editando; setEditando(null); apagar(t); }}
          />
        )}
      </GlassModal>
    </Animated.View>
  );
}

/** Os sete dias, com quantas tarefas cada um tem: mostra a semana e também serve para escolher o dia. */
function FaixaDaSemana({ dias, marcado, rotulo, aoTocar, style }: { dias: ReturnType<typeof semanaDe>; marcado: string | null; rotulo: string; aoTocar: (dia: string) => void; style?: ViewStyle }) {
  const { palette, tokens } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', gap: 6 }, style]}>
      {dias.map(d => {
        const on = d.dia === marcado, n = d.tarefas.length;
        return (
          <Pressable key={d.dia} onPress={() => { haptica.tique(); aoTocar(d.dia); }} accessibilityRole="button" accessibilityState={{ selected: on }}
            accessibilityLabel={`${rotulo} ${d.nome}, dia ${d.numero}, ${n === 1 ? '1 tarefa' : `${n} tarefas`}`}
            style={[styles.dia, { borderRadius: tokens.radii.md, backgroundColor: on ? palette.primary : palette.surface }]}>
            <Text variant="caption" color={on ? palette.onPrimary : palette.textMuted} maxFontSizeMultiplier={1.1}>{d.nome}</Text>
            <Text variant="subheading" color={on ? palette.onPrimary : palette.text} maxFontSizeMultiplier={1.1}>{d.numero}</Text>
            <View style={styles.pontos}>
              {Array.from({ length: Math.min(3, n) }, (_, i) => <View key={i} style={[styles.ponto, { backgroundColor: on ? palette.onPrimary : palette.primary }]} />)}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Uma linha: deslizar para a direita conclui; para a esquerda abre Adiar e Apagar. */
function LinhaTarefa({ t, aoTocarCirculo, aoEditar, aoConcluirRapido, aoAdiar, aoApagar }: {
  t: Tarefa; aoTocarCirculo: () => void; aoEditar: () => void; aoConcluirRapido: () => void; aoAdiar: () => void; aoApagar: () => void;
}) {
  const { palette } = useTheme();
  const ref = useRef<SwipeableMethods>(null);
  const late = atrasada(t);
  const detalhe = detalheDaTarefa(t, late);
  const fechar = () => ref.current?.close();
  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={1.6}
      leftThreshold={70}
      rightThreshold={40}
      overshootLeft={false}
      enabled={!t.feita}
      renderLeftActions={() => (
        <View style={[styles.acaoEsq, { backgroundColor: palette.primary }]}>
          <Icone name="check" size={20} color={palette.background} />
          <Text variant="label" color={palette.background}>Concluir</Text>
        </View>
      )}
      renderRightActions={() => (
        <View style={styles.acoesDir}>
          <Pressable accessibilityRole="button" onPress={() => { fechar(); aoAdiar(); }} accessibilityLabel="Mudar de dia" style={[styles.acaoDir, { backgroundColor: palette.accent }]}>
            <Icone name="calendar" size={18} color={palette.background} />
            <Text variant="caption" color={palette.background}>Mudar dia</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => { fechar(); aoApagar(); }} accessibilityLabel="Apagar" style={[styles.acaoDir, { backgroundColor: palette.error }]}>
            <Icone name="trash-2" size={18} color={palette.background} />
            <Text variant="caption" color={palette.background}>Apagar</Text>
          </Pressable>
        </View>
      )}
      onSwipeableOpen={(direcao) => {
        // No RNGH 2.32, abrir as ações da ESQUERDA (o dedo foi para a direita, a linha andou
        // para a direita) chega como "right" — é o Concluir. "left" é o painel Adiar/Apagar,
        // que só abre e espera o toque (a revisão pegou a comparação invertida).
        if (String(direcao).toLowerCase() === 'right') { fechar(); aoConcluirRapido(); }
      }}
    >
      <View style={[styles.item, { backgroundColor: palette.background, borderBottomColor: palette.border }]}>
        <Pressable onPress={aoTocarCirculo} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: t.feita }} accessibilityLabel={t.feita ? `Reabrir ${t.texto}` : `Concluir ${t.texto}`}
          style={[styles.check, { borderColor: t.prioridade === 'alta' ? palette.accent : palette.primary, backgroundColor: t.feita ? palette.primary : 'transparent' }]}>
          {t.feita && <Icone name="check" size={15} color={palette.background} />}
        </Pressable>
        <Pressable onPress={aoEditar} accessibilityRole="button" accessibilityHint="Toque para editar; deslize para concluir, adiar ou apagar" style={{ flex: 1, gap: 2, paddingVertical: 2, minHeight: 44, justifyContent: 'center' }}>
          <View style={styles.tituloDaLinha}>
            {t.prioridade === 'alta' ? <Figura nome="estrela" lado={20} /> : null}
            <Text variant="body" color={t.feita ? palette.textMuted : palette.text} style={[{ flex: 1 }, t.feita && { textDecorationLine: 'line-through' }]}>{t.texto}</Text>
          </View>
          {detalhe ? (
            <View style={styles.tituloDaLinha}>
              {t.repete ? <Icone name="repeat" size={12} color={late ? palette.error : palette.textMuted} /> : null}
              <Text variant="caption" color={late ? palette.error : palette.textMuted} numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ flex: 1 }}>{detalhe}</Text>
            </View>
          ) : null}
          {t.ressalva ? <Text variant="caption" color={palette.accent} numberOfLines={2}>{t.ressalva}</Text> : null}
        </Pressable>
      </View>
    </ReanimatedSwipeable>
  );
}

/** O campo do topo: escreve do jeito que fala; a prévia mostra o que a Ely entendeu. */
function QuickAdd({ pairing, aoCriar, aoAbrir }: { pairing: Pairing; aoCriar: (doHoje?: Tarefa[]) => Promise<void>; /** 23/12: um + só. Vazio, ele abre o editor com dia e hora. */ aoAbrir: () => void }) {
  const { palette, tokens } = useTheme();
  const [texto, setTexto] = useState('');
  const [previa, setPrevia] = useState<{ texto: string; rotulo: string | null; vespera?: boolean; passou?: boolean } | null>(null);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    const t = texto.trim();
    if (t.length < 4) { setPrevia(null); return; }
    let vivo = true;
    const h = setTimeout(async () => {
      try {
        const r = await callRpc(pairing, 'tarefas.interpretar', { texto: t }, { timeoutMs: 5000 });
        if (vivo) setPrevia(r.quando ? { texto: r.texto, rotulo: r.rotulo ?? null, vespera: r.vespera, passou: r.passou } : null);
      } catch { if (vivo) setPrevia(null); }
    }, 400);
    return () => { vivo = false; clearTimeout(h); };
  }, [texto, pairing]);

  async function criar() {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    haptica.leve();
    try {
      // 16/12: entra pela fila (sem internet fica guardada). Horário que já passou o PC recusa e o texto volta.
      setTexto(''); setPrevia(null);
      haptica.sucesso();
      try { await mudarHoje(pairing, 'tarefas.criar', { texto: t }); } catch (e) { setTexto(t); throw e; }
      await aoCriar();
    } catch (e) { Alert.alert('Não deu para anotar', errMessage(e)); }
    finally { setEnviando(false); }
  }

  return (
    <View style={{ paddingHorizontal: tokens.spacing.lg, paddingTop: 10, paddingBottom: 8, gap: 6 }}>
      <View style={styles.linha}>
        <TextInput
          value={texto}
          onChangeText={setTexto}
          placeholder='Prova sexta 14h'
          placeholderTextColor={palette.textMuted}
          maxLength={200}
          onSubmitEditing={() => void criar()}
          returnKeyType="done"
          style={[styles.campo, { flex: 1, borderColor: palette.border, color: palette.text, borderRadius: tokens.radii.md }]}
        />
        <Pressable onPress={() => { if (texto.trim()) void criar(); else { haptica.leve(); aoAbrir(); } }} disabled={enviando} accessibilityRole="button" accessibilityLabel={texto.trim() ? 'Adicionar tarefa' : 'Nova tarefa com dia e hora'} style={[styles.redondo, { backgroundColor: palette.primary, opacity: enviando ? 0.6 : 1 }]}>
          {enviando ? <ActivityIndicator size="small" color={palette.background} /> : <Icone name="plus" size={20} color={palette.background} />}
        </Pressable>
      </View>
      {previa && (
        <Animated.View entering={FadeIn.duration(160)} style={styles.linha}>
          <Icone name={previa.passou ? 'alert-triangle' : 'calendar'} size={13} color={previa.passou ? palette.error : palette.accent} />
          <Text variant="caption" color={previa.passou ? palette.error : palette.accent} style={{ flex: 1 }} numberOfLines={2}>
            {previa.passou ? 'Esse horário já passou' : `"${previa.texto}" · ${previa.rotulo ?? ''}${previa.vespera ? ' · aviso na véspera 16h' : ''}`}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

/** Editor: texto, dia (sem data ou um dos próximos 14), hora com máscara, estrela, repetição, ressalva. */
function EditorTarefa({ pairing, base, aoTerminar, aoApagar }: {
  pairing: Pairing; base: Tarefa | null; aoTerminar: (doHoje?: Tarefa[]) => Promise<void>; aoApagar?: () => void;
}) {
  const { palette, tokens } = useTheme();
  const dias = useMemo(() => proximosDias(14), []);
  const diaInicial = base?.prazo !== undefined ? new Date(base.prazo) : null;
  const [texto, setTexto] = useState(base?.texto ?? '');
  const [dia, setDia] = useState<Date | null>(diaInicial && dias.some(d => d.data.toDateString() === diaInicial.toDateString()) ? new Date(diaInicial.getFullYear(), diaInicial.getMonth(), diaInicial.getDate()) : diaInicial);
  const horaInicial = base?.prazo !== undefined && !base.semHora ? `${String(new Date(base.prazo).getHours()).padStart(2, '0')}:${String(new Date(base.prazo).getMinutes()).padStart(2, '0')}` : '';
  const [hora, setHora] = useState(horaInicial);
  const [estrela, setEstrela] = useState(base?.prioridade === 'alta');
  const [repete, setRepete] = useState<'nao' | 'diaria' | 'semanal'>(base?.repete ?? 'nao');
  const [ressalva, setRessalva] = useState(base?.ressalva ?? '');
  const [salvando, setSalvando] = useState(false);
  const campo = [styles.campo, { borderColor: palette.border, color: palette.text, borderRadius: tokens.radii.md }];

  async function salvar() {
    if (!texto.trim()) { Alert.alert('Falta o texto', 'Escreva a tarefa.'); return; }
    const h = validarHora(hora);
    if (h === null) { Alert.alert('Hora inválida', 'Use HH:MM, por exemplo 14:30.'); return; }
    const quando = montarQuando(dia, h);
    setSalvando(true);
    try {
      if (!base) {
        await mudarHoje(pairing, 'tarefas.criar', { texto: texto.trim(), quando, semHora: !!quando && !h, prioridade: estrela ? 'alta' : undefined, repete: repete === 'nao' ? undefined : repete, interpretar: !quando });
        haptica.sucesso();
        await aoTerminar();
        return;
      }
      // Compara com a hora ORIGINAL (a revisão pegou: comparando com a do estado, trocar só a
      // hora — ou tirar a hora — nunca contava como mudança e era descartado).
      const mudouData = quando !== montarQuando(diaInicial, horaInicial);
      await mudarHoje(pairing, 'tarefas.editar', {
        id: base.id,
        texto: texto.trim(),
        ...(mudouData ? { quando: quando ?? null, semHora: !!quando && !h } : {}),
        prioridade: estrela ? 'alta' : null,
        repete: repete === 'nao' ? null : repete,
        ...(base.feita ? { ressalva: ressalva.trim() || null } : {}),
      });
      haptica.sucesso();
      await aoTerminar();
    } catch (e) { Alert.alert('Não deu para salvar', errMessage(e)); }
    finally { setSalvando(false); }
  }

  const chip = (on: boolean, rotulo: string, aoTocar: () => void, chave: string) => (
    <Pressable key={chave} onPress={() => { haptica.tique(); aoTocar(); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
      style={[styles.chip, { borderColor: on ? palette.primary : palette.border, backgroundColor: on ? palette.primarySoft : 'transparent' }]}>
              <FundoVidro cor={on ? palette.primarySoft : undefined} />
      <Text variant="caption" color={on ? palette.primary : palette.text} maxFontSizeMultiplier={1.3}>{rotulo}</Text>
    </Pressable>
  );

  return (
    <View style={{ gap: tokens.spacing.sm }}>
      <TextInput value={texto} onChangeText={setTexto} placeholder="O que fazer" placeholderTextColor={palette.textMuted} maxLength={200} multiline style={[campo, { minHeight: 48 }]} />
      <Text variant="caption" color={palette.textMuted}>Dia</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
        {chip(dia === null, 'Sem data', () => { setDia(null); setHora(''); }, 'sem')}
        {dias.map(d => chip(!!dia && dia.toDateString() === d.data.toDateString(), d.rotulo, () => setDia(d.data), d.rotulo))}
        {dia && !dias.some(d => d.data.toDateString() === dia.toDateString()) && chip(true, quandoTarefa(dia.getTime(), true).replace(' · dia todo', ''), () => {}, 'outro')}
      </ScrollView>
      <View style={styles.linha}>
        <TextInput value={hora} onChangeText={v => setHora(mascaraHora(v))} placeholder="Hora (opcional)" placeholderTextColor={palette.textMuted} keyboardType="number-pad" maxLength={5} style={[campo, { flex: 1 }]} />
        <Text variant="caption" color={palette.textMuted} style={{ flex: 1.3 }}>{hora ? 'Avisa nesse horário.' : dia ? 'Sem hora: aviso às 16h (prova e consulta: véspera também).' : 'Só com a hora, fica para hoje.'}</Text>
      </View>
      <View style={[styles.linha, { flexWrap: 'wrap' }]}>
        {chip(estrela, '★ Importante', () => setEstrela(e => !e), 'estrela')}
        {chip(repete === 'nao', 'Não repete', () => setRepete('nao'), 'r0')}
        {chip(repete === 'diaria', '↻ Todo dia', () => setRepete('diaria'), 'r1')}
        {chip(repete === 'semanal', '↻ Toda semana', () => setRepete('semanal'), 'r2')}
      </View>
      {repete !== 'nao' && !dia && !hora && <Text variant="caption" color={palette.accent}>Para repetir, escolha um dia.</Text>}
      {base?.feita && (
        <TextInput value={ressalva} onChangeText={setRessalva} placeholder="Ressalva" placeholderTextColor={palette.textMuted} maxLength={300} multiline style={[campo, { minHeight: 60, textAlignVertical: 'top' }]} />
      )}
      <Button title={salvando ? 'Salvando…' : base ? 'Salvar' : 'Criar tarefa'} onPress={() => void salvar()} disabled={salvando} />
      {aoApagar && <Button title="Apagar tarefa" variant="secondary" onPress={aoApagar} />}
    </View>
  );
}


const styles = StyleSheet.create({
  tituloDaLinha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dia: { flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center' },
  pontos: { flexDirection: 'row', gap: 3, height: 5, marginTop: 3 },
  ponto: { width: 5, height: 5, borderRadius: 3 },
  camada: { zIndex: 25, elevation: 25 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  icone: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { paddingHorizontal: 12, minHeight: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  busca: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, paddingHorizontal: 10, flexGrow: 1, minWidth: 120, minHeight: 36 },
  campo: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  redondo: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  secaoTopo: { flexDirection: 'row', alignItems: 'center', paddingBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 58, borderBottomWidth: StyleSheet.hairlineWidth },
  check: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  acaoEsq: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18 },
  acoesDir: { flexDirection: 'row' },
  acaoDir: { width: 76, alignItems: 'center', justifyContent: 'center', gap: 2 },
});
