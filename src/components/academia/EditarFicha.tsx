import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Icone } from '../Icone';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import type { Pairing } from '../../lib/pairing';
import type { CopiaAcademia, Exercicio, GuiaExercicio, Treino } from '../../lib/rpc';
import {
  apagarDaFicha, DESCANSOS, duplicarTreino, FAIXAS_DE_REPS, fraseDoQueFalta, guiaDe, moverNaFicha, moverNaLista, mudarNaFicha, porNaFicha,
  musculoDe, renomearTreino, resumoDoExercicio, seriesDaFicha, tirarDaFicha, treinoNovo, trocarNaFicha, type SeriesDoMusculo,
} from '../../lib/academiaExtras';
import { relogio } from '../../lib/treinoAtivo';
import { haptica } from '../../lib/haptica';
import { useTheme } from '../../theme';
import { Figura } from '../Desenho';
import { Button, Chip, EmptyState, IconButton, NumberField, Text, Toque, type OpcaoDaFolha } from '../ui';
import { Biblioteca, Miniatura } from './Biblioteca';

const ALTO = 68;
/** De uma linha à outra: a altura mais o divisor. */
const SALTO = ALTO + 1;

/**
 * 21/12 — editar a ficha na tela: um treino por vez, arrastar pela alça, tocar para abrir as séries.
 * Nada vale até "Salvar"; tirar, trocar e apagar têm Desfazer; o PC guarda a ficha de antes.
 */
export function EditarFicha({ pairing, copia, treinos, setTreinos, inicial, fim, aviso, menu, pedirNome, onGuia, onMusculos }: {
  pairing: Pairing; copia: CopiaAcademia | null; treinos: Treino[]; setTreinos: (ts: Treino[]) => void; inicial: string | null; fim: number;
  aviso: (texto: string, voltar?: () => void) => void; menu: (titulo: string, opcoes: OpcaoDaFolha[]) => void;
  pedirNome: (titulo: string, inicial: string, ok: (n: string) => void) => void; onGuia: (g: GuiaExercicio) => void; onMusculos: (xs: SeriesDoMusculo[]) => void;
}) {
  const { palette } = useTheme();
  const [qual, setQual] = useState(inicial ?? treinos[0]?.id ?? '');
  const [aberto, setAberto] = useState<number | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [escolher, setEscolher] = useState<{ trocar: number | null } | null>(null);
  const t = treinos.find((x) => x.id === qual) ?? treinos[0];
  const abas = useRef<ScrollView>(null), xDaAba = useRef<Record<string, number>>({});
  // A aba aberta fica à vista (a do treino da vez pode ser a última).
  const mostrarAba = (id: string) => abas.current?.scrollTo({ x: Math.max(0, (xDaAba.current[id] ?? 0) - 12), animated: false });
  const musculos = useMemo(() => seriesDaFicha(treinos, copia), [treinos, copia]);
  const fora = useMemo(() => t?.exercicios.map((e) => e.nome) ?? [], [t]);

  /** Muda com Desfazer: volta a ficha inteira de um passo atrás. */
  const comVolta = (novo: Treino[], texto: string) => { const antes = treinos, q = t?.id ?? ''; setTreinos(novo); setAberto(null); aviso(texto, () => { setTreinos(antes); setQual(q); }); };
  const abrir = (r: { treinos: Treino[]; id: string }) => { setTreinos(r.treinos); setQual(r.id); setAberto(null); };

  const menuDoTreino = () => t && menu(t.nome, [
    { rotulo: 'Renomear', icone: 'edit-3', onPress: () => pedirNome('Nome do treino', t.nome, (n) => setTreinos(renomearTreino(treinos, t.id, n))) },
    { rotulo: 'Duplicar', icone: 'copy', onPress: () => abrir(duplicarTreino(treinos, t.id)) },
    ...(treinos.indexOf(t) > 0 ? [{ rotulo: 'Passar para antes', icone: 'arrow-left' as const, onPress: () => { const i = treinos.indexOf(t); setTreinos(moverNaLista(treinos, i, i - 1).map((x, k) => ({ ...x, ordem: k }))); } }] : []),
    { rotulo: 'Apagar treino', icone: 'trash-2', perigo: true, onPress: () => { comVolta(apagarDaFicha(treinos, t.id), `${t.nome} apagado`); } },
  ]);

  return (
    <>
      <View style={{ borderBottomWidth: 1, borderBottomColor: palette.divisor }}>
        <ScrollView ref={abas} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => t && mostrarAba(t.id)} contentContainerStyle={{ paddingHorizontal: 12 }} accessibilityRole="tablist">
          {treinos.map((x) => {
            const on = x.id === t?.id;
            return (
              <View key={x.id} onLayout={(ev) => { xDaAba.current[x.id] = ev.nativeEvent.layout.x; }}>
              <Toque onPress={() => { setQual(x.id); setAberto(null); }} haptico="tique" accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={{ minHeight: 48, paddingHorizontal: 12, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: on ? palette.primary : 'transparent' }}>
                <Text variant="label" color={on ? palette.text : palette.textMuted}>{x.nome}</Text>
              </Toque>
              </View>
            );
          })}
          {treinos.length < 14 ? <IconButton icone="plus" rotulo="Novo treino" onPress={() => abrir(treinoNovo(treinos))} /> : null}
        </ScrollView>
      </View>
      <ScrollView scrollEnabled={!arrastando} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: fim + 90 }} keyboardShouldPersistTaps="handled">
        {!t ? <EmptyState icone="clipboard" figura={<Figura nome="prancheta" lado={76} />} texto="A ficha ficou sem treinos." acao={{ rotulo: 'Novo treino', onPress: () => abrir(treinoNovo(treinos)) }} /> : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text variant="title" numberOfLines={2} accessibilityRole="header">{t.nome}</Text>
                <Text variant="caption">{t.exercicios.length} {t.exercicios.length === 1 ? 'exercício' : 'exercícios'} · {t.exercicios.reduce((s, e) => s + e.series, 0)} séries</Text>
              </View>
              <IconButton icone="more-horizontal" rotulo={`Opções de ${t.nome}`} onPress={menuDoTreino} />
            </View>
            {t.exercicios.length ? (
              <Lista key={t.id} pairing={pairing} copia={copia} exercicios={t.exercicios} aberto={aberto} setAberto={setAberto} onArrastando={setArrastando}
                onMover={(de, para) => setTreinos(moverNaFicha(treinos, t.id, de, para))}
                onMudar={(i, c) => setTreinos(mudarNaFicha(treinos, t.id, i, c))}
                onReps={(i, e) => pedirNome('Repetições', e.reps, (n) => setTreinos(mudarNaFicha(treinos, t.id, i, { reps: n })))}
                onTrocar={(i) => setEscolher({ trocar: i })}
                onTirar={(i) => comVolta(tirarDaFicha(treinos, t.id, i), `${t.exercicios[i]!.nome} saiu`)}
                onGuia={onGuia} />
            ) : <Text variant="body" color={palette.textMuted}>Nenhum exercício ainda.</Text>}
            <Button title="Exercício" icone="plus" variant="secondary" largo onPress={() => setEscolher({ trocar: null })} />
            {musculos.length ? (
              <Toque onPress={() => onMusculos(musculos)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 }}>
                <Icone name="bar-chart-2" size={18} color={palette.textMuted} />
                <View style={{ flex: 1 }}>
                  <Text variant="label">{fraseDoQueFalta(musculos)}</Text>
                  <Text variant="micro">Fazendo cada treino da ficha uma vez por semana</Text>
                </View>
                <Icone name="chevron-right" size={18} color={palette.textFaint} />
              </Toque>
            ) : null}
          </>
        )}
      </ScrollView>
      <Biblioteca pairing={pairing} copia={copia} visivel={!!escolher} titulo={escolher?.trocar != null ? 'Trocar por' : 'Adicionar exercício'} fora={fora} musculo={escolher?.trocar != null ? musculoDe(copia, t?.exercicios[escolher.trocar]?.nome ?? '') : undefined} onFechar={() => setEscolher(null)}
        onEscolher={(nome) => {
          const e = escolher; setEscolher(null);
          if (!t || !e) return;
          if (e.trocar !== null) comVolta(trocarNaFicha(treinos, t.id, e.trocar, nome), `Trocado por ${nome}`);
          else { void haptica.leve(); setTreinos(porNaFicha(treinos, t.id, nome)); setAberto(t.exercicios.length); }
        }} />
    </>
  );
}


type DaLinha = {
  pairing: Pairing; copia: CopiaAcademia | null; onArrastando: (v: boolean) => void; onMover: (de: number, para: number) => void; onMudar: (i: number, c: Partial<Exercicio>) => void;
  onReps: (i: number, e: Exercicio) => void; onTrocar: (i: number) => void; onTirar: (i: number) => void; onGuia: (g: GuiaExercicio) => void; setAberto: (i: number | null) => void;
};

function Lista({ exercicios, aberto, ...p }: DaLinha & { exercicios: Exercicio[]; aberto: number | null }) {
  const de = useSharedValue(-1), para = useSharedValue(-1), dy = useSharedValue(0);
  // A ordem nova já está na tela: as linhas voltam ao lugar sem animar.
  useLayoutEffect(() => { de.value = -1; para.value = -1; dy.value = 0; }, [exercicios, de, para, dy]);
  const vezes = new Map<string, number>();
  return (
    <View>
      {exercicios.map((e, i) => {
        const n = (vezes.get(e.nome) ?? 0) + 1; vezes.set(e.nome, n);
        return <Linha key={`${e.nome}#${n}`} e={e} i={i} total={exercicios.length} aberta={aberto === i} de={de} para={para} dy={dy} {...p} />;
      })}
    </View>
  );
}

function Linha({ e, i, total, aberta, de, para, dy, pairing, copia, onArrastando, onMover, onMudar, onReps, onTrocar, onTirar, onGuia, setAberto }: DaLinha & {
  e: Exercicio; i: number; total: number; aberta: boolean; de: SharedValue<number>; para: SharedValue<number>; dy: SharedValue<number>;
}) {
  const { palette } = useTheme();
  const guia = guiaDe(copia, e.nome), reps = e.reps.replace(/-/g, '–');
  const acoes = useRef({ onMover, onArrastando, setAberto });
  acoes.current = { onMover, onArrastando, setAberto };
  const indice = useSharedValue(i);
  useEffect(() => { indice.value = i; }, [i, indice]);

  const gesto = useMemo(() => {
    const comecou = () => { void haptica.leve(); acoes.current.setAberto(null); acoes.current.onArrastando(true); };
    const passou = () => { void haptica.tique(); };
    const soltou = (a: number, b: number) => { acoes.current.onArrastando(false); if (a !== b) acoes.current.onMover(a, b); else { de.value = -1; para.value = -1; dy.value = 0; } };
    return Gesture.Pan().activeOffsetY([-4, 4])
      .onStart(() => { de.value = indice.value; para.value = indice.value; runOnJS(comecou)(); })
      .onUpdate((g) => {
        if (de.value < 0) return;
        dy.value = Math.max(-de.value * SALTO, Math.min((total - 1 - de.value) * SALTO, g.translationY));
        const novo = de.value + Math.round(dy.value / SALTO);
        if (novo !== para.value) { para.value = novo; runOnJS(passou)(); }
      })
      .onFinalize(() => {
        if (de.value < 0) return;
        const a = de.value, b = para.value;
        dy.value = withTiming((b - a) * SALTO, { duration: 110 }, () => { runOnJS(soltou)(a, b); });
      });
  }, [total, de, para, dy, indice]);

  const estilo = useAnimatedStyle(() => {
    const meu = de.value === i, anda = de.value >= 0;
    const lugar = !anda ? 0 : i > de.value && i <= para.value ? -SALTO : i < de.value && i >= para.value ? SALTO : 0;
    return { zIndex: meu ? 2 : 0, elevation: meu ? 6 : 0, transform: [{ translateY: meu ? dy.value : anda ? withTiming(lugar, { duration: 130 }) : 0 }, { scale: meu ? 1.02 : 1 }] };
  }, [i]);

  return (
    <Animated.View style={[{ backgroundColor: palette.background, borderRadius: 12 }, estilo]}>
      <View style={{ height: ALTO, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <GestureDetector gesture={gesto}>
          <View accessible accessibilityRole="adjustable" accessibilityLabel={`Mover ${e.nome}, ${i + 1} de ${total}`}
            accessibilityActions={[{ name: 'decrement', label: 'Subir' }, { name: 'increment', label: 'Descer' }]}
            onAccessibilityAction={(a) => { const j = i + (a.nativeEvent.actionName === 'increment' ? 1 : -1); if (j >= 0 && j < total) onMover(i, j); }}
            style={{ width: 36, height: ALTO, alignItems: 'center', justifyContent: 'center' }}>
            <Icone name="menu" size={18} color={palette.textFaint} />
          </View>
        </GestureDetector>
        <Toque onPress={() => setAberto(aberta ? null : i)} escala={0.985} accessibilityRole="button" accessibilityState={{ expanded: aberta }} style={{ flex: 1, height: ALTO, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Miniatura pairing={pairing} nome={e.nome} guia={guia} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" numberOfLines={1}>{e.nome}</Text>
            <Text variant="caption" numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>{resumoDoExercicio(e)}</Text>
          </View>
          <Icone name={aberta ? 'chevron-up' : 'chevron-down'} size={18} color={palette.textFaint} />
        </Toque>
      </View>
      {aberta ? (
        <View style={{ gap: 14, paddingBottom: 16, paddingLeft: 46 }}>
          <Passo rotulo="Séries" valor={e.series} min={1} max={10} onChange={(series) => onMudar(i, { series })} />
          <Passo rotulo="Aquecimento" valor={e.aquecimento} min={0} max={5} onChange={(aquecimento) => onMudar(i, { aquecimento })} />
          <Escolha rotulo="Repetições" opcoes={[...new Set([reps, ...FAIXAS_DE_REPS])].map((r) => ({ v: r, rotulo: r }))} valor={reps} onChange={(reps) => onMudar(i, { reps })} outra={() => onReps(i, e)} />
          <Escolha rotulo="Descanso" opcoes={[...new Set([...DESCANSOS, ...(e.descanso ? [e.descanso] : [])])].sort((a, b) => a - b).map((s) => ({ v: s, rotulo: relogio(s * 1000) }))} valor={e.descanso ?? copia?.exercicios[e.nome]?.descansoS ?? 0} onChange={(descanso) => onMudar(i, { descanso })} />
          <View style={{ flexDirection: 'row', gap: 8, marginLeft: -10 }}>
            <Button title="Trocar" icone="repeat" variant="ghost" size="p" onPress={() => onTrocar(i)} />
            {guia ? <Button title="Como fazer" variant="ghost" size="p" onPress={() => onGuia(guia)} /> : null}
            <View style={{ flex: 1 }} />
            <Button title="Tirar" variant="destructive" size="p" onPress={() => onTirar(i)} />
          </View>
        </View>
      ) : null}
      <View style={{ height: 1, backgroundColor: palette.divisor }} />
    </Animated.View>
  );
}

function Passo({ rotulo, valor, min, max, onChange }: { rotulo: string; valor: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text variant="label">{rotulo}</Text>
      <NumberField rotulo={rotulo} valor={String(valor)} passo={1} min={min} max={max} largura={48} onChange={(v) => { if (v) onChange(Number(v)); }} />
    </View>
  );
}

function Escolha<V extends string | number>({ rotulo, opcoes, valor, onChange, outra }: { rotulo: string; opcoes: { v: V; rotulo: string }[]; valor: V; onChange: (v: V) => void; outra?: () => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{rotulo}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityRole="radiogroup">
        {opcoes.map((o) => <Chip key={o.v} tipo="filtro" rotulo={o.rotulo} ligado={o.v === valor} onPress={() => onChange(o.v)} />)}
        {outra ? <Button title="Outra" variant="ghost" size="p" onPress={outra} /> : null}
      </ScrollView>
    </View>
  );
}
