import { useEffect, useRef, useState } from 'react';
import Svg, { Polyline, SvgXml } from 'react-native-svg';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import type { Pairing } from '../../lib/pairing';
import { callRpc, type EstadoAcademia, type Exercicio, type GuiaExercicio, type RegistroAcademia } from '../../lib/rpc';
import { ilhasDosTimers } from '../../lib/ilha';
import { errMessage } from '../../lib/errors';
import { haptica } from '../../lib/haptica';
import { emFluxoExterno } from '../../lib/atualizacaoOta';
import { useTheme } from '../../theme';
import { Text } from '../ui';
import { estourarNoToque } from '../Estouros';

/**
 * 20/12 (Fase 4) — a Academia, dentro do Hoje (abre pelo treino do "Para hoje"). O treino da vez com
 * a última vez e o recorde de cada exercício, o campo Anotar ("supino 4x10 com 40") e a troca da
 * ficha por foto ou texto (o PC lê, ele confere, só então grava). Tudo mora no PC (corpo.ts).
 */

const kg = (n: number) => String(n).replace('.', ',');
const descrever = (r: Pick<RegistroAcademia, 'series' | 'reps' | 'kg'>) => `${r.series}×${r.reps}${r.kg !== undefined ? ` com ${kg(r.kg)} kg` : ''}`;
const dataCurta = (d: string) => d.split('-').reverse().slice(0, 2).join('/');

type Ficha = { treinos: { nome: string; exercicios: Exercicio[] }[] };

/** "12:05", "1:02:09". Pura. */
export function relogio(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
}

/** O gráfico de evolução: a maior carga de cada dia num risco só. */
function Grafico({ h, cor }: { h?: { kg: number }[]; cor: string }) {
  if (!h || h.length < 2) return null;
  const kgs = h.map((p) => p.kg), min = Math.min(...kgs), max = Math.max(...kgs), larg = 110, alt = 24;
  const pts = h.map((p, i) => `${(i / (h.length - 1)) * larg},${max === min ? alt / 2 : alt - ((p.kg - min) / (max - min)) * alt}`).join(' ');
  return (
    <Svg width={larg + 4} height={alt + 4} viewBox={`-2 -2 ${larg + 4} ${alt + 4}`} accessibilityLabel={`Carga de ${kg(kgs[0])} a ${kg(kgs[kgs.length - 1])} kg`}>
      <Polyline points={pts} fill="none" stroke={cor} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}

/** As imagens dos exercícios já buscadas no PC (id → data URI; null = não tem). Vive enquanto o app vive. */
const imagens = new Map<string, string | null>();

/** A imagem do exercício, se o PC tiver; senão o mapa dos músculos. */
function Figura({ g, tam, cor }: { g: GuiaExercicio; tam: number; cor: string }) {
  const img = imagens.get(g.id);
  return img
    ? <Image source={{ uri: img }} style={{ width: tam, height: tam, borderRadius: 10, backgroundColor: '#fff' }} resizeMode="contain" accessibilityLabel={g.nome} />
    : <SvgXml xml={g.mapa} width={tam} height={tam * 0.97} color={cor} />;
}

/** Como fazer: a imagem (se houver), o mapa, os músculos e o passo a passo. */
function Guia({ g, cores }: { g: GuiaExercicio; cores: { texto: string; muted: string; primaria: string; fundo: string } }) {
  return (
    <View style={[styles.guia, { backgroundColor: cores.fundo }]}>
      <View style={[styles.linha, { justifyContent: 'center', gap: 12, flexWrap: 'wrap' }]}>
        {imagens.get(g.id) ? <Image source={{ uri: imagens.get(g.id)! }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 10, backgroundColor: '#fff' }} resizeMode="contain" accessibilityLabel={g.nome} /> : null}
        {imagens.get(g.id) ? null : <SvgXml xml={g.mapa} width={160} height={155} color={cores.primaria} />}
      </View>
      <Text variant="caption" color={cores.muted}>
        <Text variant="caption" color={cores.primaria}>{g.primarios.join(', ')}</Text>{g.secundarios.length ? ` · também ${g.secundarios.join(', ')}` : ''}
      </Text>
      {g.passos.map((p, i) => <Text key={i} variant="body" color={cores.texto}>{i + 1}. {p}</Text>)}
    </View>
  );
}

/** Marcar uma série: repetições e carga já preenchidas (sugestão, última vez ou ficha). */
function MarcarSerie({ x, aoMarcar, cores }: { x: EstadoAcademia['exercicios'][number]; aoMarcar: (reps: number, kg: number | null) => Promise<void>; cores: { texto: string; muted: string; borda: string; primaria: string; sobre: string } }) {
  const kgInicial = x.sugestao ?? x.ultimo?.kg ?? (Number(String(x.carga ?? '').replace(',', '.').match(/[\d.]+/)?.[0]) || null);
  const [reps, setReps] = useState(String(x.reps).match(/\d+/)?.[0] ?? '');
  const [carga, setCarga] = useState(kgInicial !== null ? String(kgInicial).replace('.', ',') : '');
  const [indo, setIndo] = useState(false);
  const feitas = x.hoje.reduce((n, r) => n + r.series, 0);
  const campo = [styles.serieCampo, { color: cores.texto, borderColor: cores.borda }];
  return (
    <View style={styles.linha}>
      <Text variant="caption" color={cores.muted} style={{ minWidth: 30 }}>{feitas}/{x.series}</Text>
      <TextInput value={reps} onChangeText={setReps} keyboardType="number-pad" maxLength={3} style={campo} accessibilityLabel="Repetições" />
      <Text variant="caption" color={cores.muted}>×</Text>
      <TextInput value={carga} onChangeText={setCarga} keyboardType="decimal-pad" maxLength={6} style={campo} accessibilityLabel="Carga em kg" />
      <Text variant="caption" color={cores.muted}>kg</Text>
      <Pressable disabled={indo} accessibilityRole="button" accessibilityLabel="Marcar a série" hitSlop={6}
        onPress={async () => {
          const n = Number(reps), k = carga.trim() ? Number(carga.replace(',', '.')) : null;
          if (!Number.isInteger(n) || n < 1) { Alert.alert('Repetições?', 'Põe quantas fez.'); return; }
          setIndo(true); try { await aoMarcar(n, k !== null && Number.isFinite(k) ? k : null); } finally { setIndo(false); }
        }}
        style={[styles.marcar, { backgroundColor: cores.primaria, opacity: indo ? 0.5 : 1 }]}>
        <Feather name="check" size={16} color={cores.sobre} />
      </Pressable>
    </View>
  );
}

export function Academia({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [estado, setEstado] = useState<EstadoAcademia | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [fichaAberta, setFichaAberta] = useState(false);
  const [fichaTexto, setFichaTexto] = useState('');
  const [lendo, setLendo] = useState(false);
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [resumo, setResumo] = useState<string | null>(null);
  const [agora, setAgora] = useState(Date.now());
  const [guiaAberto, setGuiaAberto] = useState<string | null>(null);
  const [, setImagensVersao] = useState(0);
  /** Diferença do relógio do PC (o descanso e o cronômetro vêm de lá). */
  const dif = useRef(0);

  useEffect(() => {
    callRpc(pairing, 'academia.estado', {}, { timeoutMs: 15000 }).then(setEstado).catch((e) => setErro(errMessage(e)));
  }, [pairing]);

  // As imagens que ainda não vieram (sem imagem no PC fica o mapa).
  useEffect(() => {
    const ids = [...new Set((estado?.exercicios ?? []).map((x) => x.guia?.id).filter((id): id is string => !!id && !imagens.has(id)))];
    if (!ids.length) return;
    let vivo = true;
    (async () => {
      for (const id of ids) {
        imagens.set(id, null);
        try {
          const r = await callRpc(pairing, 'academia.imagem', { id }, { timeoutMs: 20000 });
          if (r) { imagens.set(id, `data:${r.mime};base64,${r.base64}`); if (vivo) setImagensVersao((v) => v + 1); }
        } catch { imagens.delete(id); }
      }
    })();
    return () => { vivo = false; };
  }, [estado, pairing]);

  const sessao = estado?.sessao ?? null;
  useEffect(() => {
    if (!sessao) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sessao]);

  /** O descanso que o PC ligou vai para a ilha na hora (sem esperar a sincronia de 60 s). */
  async function descansoNaIlha() {
    try {
      const { timers, agora: agoraPc } = await callRpc(pairing, 'timers.list', {}, { timeoutMs: 8000 });
      dif.current = typeof agoraPc === 'number' ? agoraPc - Date.now() : 0;
      ilhasDosTimers(timers, dif.current);
    } catch { /* sem ilha */ }
  }

  async function sessaoRpc(f: () => Promise<EstadoAcademia>) {
    try { setEstado(await f()); void haptica.leve(); void descansoNaIlha(); } catch (e) { Alert.alert('Não deu', errMessage(e)); }
  }

  async function marcarSerie(exercicio: string, reps: number, k: number | null) {
    try {
      const r = await callRpc(pairing, 'academia.serie', { exercicio, reps, kg: k }, { timeoutMs: 15000 });
      setEstado(r.estado);
      void haptica.sucesso();
      if (r.recordes.length) { estourarNoToque(); Alert.alert('Recorde!', r.frase); }
      void descansoNaIlha();
    } catch (e) { Alert.alert('Não marquei', errMessage(e)); }
  }

  async function terminar() {
    try {
      const r = await callRpc(pairing, 'academia.terminar', {}, { timeoutMs: 15000 });
      setEstado(r.estado); setResumo(r.frase);
      void haptica.sucesso();
      if (r.resumo?.recordes.length) estourarNoToque();
      void descansoNaIlha();
    } catch (e) { Alert.alert('Não terminei', errMessage(e)); }
  }

  async function importar() {
    const r = await emFluxoExterno(() => DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'], copyToCacheDirectory: true }));
    if (r.canceled || !r.assets[0]) return;
    try {
      const csv = await new File(r.assets[0].uri).text();
      const res = await callRpc(pairing, 'academia.importar', { csv }, { timeoutMs: 60000 });
      setEstado(res.estado);
      Alert.alert('Histórico', res.registros ? `Importei ${res.registros} série${res.registros === 1 ? '' : 's'} de ${res.treinos} treino${res.treinos === 1 ? '' : 's'}.` : 'Nada novo nesse arquivo — já estava tudo aqui.');
    } catch (e) { Alert.alert('Não importei', errMessage(e)); }
  }

  async function voltarFicha() {
    Alert.alert('Voltar a ficha anterior?', 'A ficha atual vira a "anterior" (dá para trocar de novo).', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Voltar', onPress: () => void sessaoRpc(() => callRpc(pairing, 'academia.voltarFicha', {}, { timeoutMs: 15000 })) },
    ]);
  }

  async function anotar() {
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    try {
      const r = await callRpc(pairing, 'academia.registrar', { texto: texto.trim() }, { timeoutMs: 15000 });
      setEstado(r.estado); setTexto('');
      void haptica.sucesso();
      if (r.recordes.length) estourarNoToque();
      Alert.alert('Anotado', r.frase);
    } catch (e) { Alert.alert('Não anotei', errMessage(e)); }
    setEnviando(false);
  }

  async function apagar(id: string) {
    try { setEstado(await callRpc(pairing, 'academia.apagar', { id })); } catch (e) { Alert.alert('Não apaguei', errMessage(e)); }
  }

  async function lerFicha(foto?: { mime: string; base64: string }) {
    setLendo(true);
    try {
      const r = await callRpc(pairing, 'academia.ficha', foto ? { imagem: foto.base64, mime: foto.mime } : { texto: fichaTexto.trim() }, { timeoutMs: 120000 });
      setFicha(r);
    } catch (e) { Alert.alert('Não consegui ler a ficha', errMessage(e)); }
    setLendo(false);
  }

  async function escolherFoto() {
    const r = await emFluxoExterno(() => DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true }));
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    if ((a.size ?? 0) > 9_000_000) { Alert.alert('Foto grande demais', 'Até 9 MB.'); return; }
    try { await lerFicha({ mime: a.mimeType ?? 'image/jpeg', base64: await new File(a.uri).base64() }); } catch (err) { Alert.alert('Não consegui ler a foto', errMessage(err)); }
  }

  async function salvarFicha() {
    if (!ficha) return;
    try {
      setEstado(await callRpc(pairing, 'academia.salvarFicha', { treinos: ficha.treinos }, { timeoutMs: 15000 }));
      setFicha(null); setFichaAberta(false); setFichaTexto('');
      void haptica.sucesso();
    } catch (e) { Alert.alert('Não salvei', errMessage(e)); }
  }

  const caixa = { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.md };
  const botao = (rotulo: string, aoTocar: () => void, principal = false, icone?: keyof typeof Feather.glyphMap) => (
    <Pressable onPress={aoTocar} accessibilityRole="button" hitSlop={6}
      style={[styles.botao, { backgroundColor: principal ? palette.primary : 'transparent', borderColor: principal ? palette.primary : palette.border }]}>
      {icone && <Feather name={icone} size={15} color={principal ? palette.onPrimary : palette.text} />}
      <Text variant="label" color={principal ? palette.onPrimary : palette.text}>{rotulo}</Text>
    </Pressable>
  );
  const chip = (r: RegistroAcademia, comNome = false) => (
    <View key={r.id} style={[styles.chip, { backgroundColor: palette.primarySoft }]}>
      <Text variant="caption" color={palette.primary}>{comNome ? `${r.exercicio} ` : ''}{descrever(r)}</Text>
      <Pressable onPress={() => void apagar(r.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Apagar">
        <Feather name="x" size={13} color={palette.textMuted} />
      </Pressable>
    </View>
  );

  if (erro) return <Text variant="body" color={palette.textMuted}>{erro}</Text>;
  if (!estado) return <ActivityIndicator color={palette.primary} />;

  if (fichaAberta) {
    if (ficha) {
      return (
        <View style={{ gap: 12 }}>
          <Text variant="body" color={palette.textMuted}>Confira o que li. Salvar troca a ficha atual (o histórico continua).</Text>
          {ficha.treinos.map((t) => (
            <View key={t.nome} style={{ gap: 2 }}>
              <Text variant="label">{t.nome} · {t.exercicios.length} exercício{t.exercicios.length === 1 ? '' : 's'}</Text>
              <Text variant="caption" color={palette.textMuted}>{t.exercicios.map((x) => `${x.nome} ${x.series}×${x.reps}${x.carga ? ` (${x.carga})` : ''}`).join(' · ')}</Text>
            </View>
          ))}
          <View style={styles.linha}>{botao('Salvar a ficha', () => void salvarFicha(), true, 'check')}{botao('Cancelar', () => setFicha(null))}</View>
        </View>
      );
    }
    return (
      <View style={{ gap: 12 }}>
        <Text variant="body" color={palette.textMuted}>Mande a foto da ficha ou cole o texto dela.</Text>
        {lendo ? <ActivityIndicator color={palette.primary} /> : (
          <>
            {botao('Escolher a foto', () => void escolherFoto(), true, 'camera')}
            <TextInput value={fichaTexto} onChangeText={setFichaTexto} multiline maxLength={6000} placeholder="Ou cole: Treino A: supino reto 4x10, crucifixo 3x12…" placeholderTextColor={palette.textMuted}
              style={[styles.campo, caixa, { color: palette.text, minHeight: 96, textAlignVertical: 'top' }]} />
            <View style={styles.linha}>
              {fichaTexto.trim() ? botao('Ler o texto', () => void lerFicha(), false, 'file-text') : null}
              {botao('Cancelar', () => setFichaAberta(false))}
            </View>
          </>
        )}
      </View>
    );
  }

  if (!estado.vez) {
    return (
      <View style={{ gap: 12 }}>
        <Text variant="body" color={palette.textMuted}>Ainda não há ficha. Mande a foto da ficha ou cole o texto dela.</Text>
        {botao('Mandar a ficha', () => setFichaAberta(true), true, 'camera')}
      </View>
    );
  }

  const nomes = new Set(estado.exercicios.map((x) => x.nome.toLowerCase()));
  const fora = estado.hoje.filter((r) => !nomes.has(r.exercicio.toLowerCase()));
  const vez = estado.vez;
  const temSessao = estado.sessao !== undefined;
  const falta = sessao?.descansoAte ? sessao.descansoAte - dif.current - agora : 0;
  const cores = { texto: palette.text, muted: palette.textMuted, borda: palette.border, primaria: palette.primary, sobre: palette.onPrimary };
  return (
    <View style={{ gap: 12 }}>
      {resumo && (
        <Pressable onPress={() => setResumo(null)} style={[styles.resumo, { backgroundColor: palette.primarySoft, borderRadius: tokens.radii.md }]} accessibilityRole="button" accessibilityHint="Fecha o resumo">
          <Feather name="award" size={16} color={palette.primary} />
          <Text variant="body" style={{ flex: 1 }}>{resumo}</Text>
        </Pressable>
      )}
      <View style={{ gap: 2 }}>
        <Text variant="subheading">{vez.treino.nome}</Text>
        <Text variant="caption" color={palette.textMuted}>{sessao ? 'em andamento' : vez.feitoHoje ? 'feito hoje' : 'o da vez'}{vez.proximo ? ` · depois: ${vez.proximo}` : ''} · {estado.treinosNoMes} este mês</Text>
      </View>
      {temSessao && (sessao ? (
        <View style={[styles.sessao, { backgroundColor: palette.primarySoft, borderRadius: tokens.radii.md }]}>
          <View style={{ gap: 1 }}>
            <Text variant="caption" color={palette.textMuted}>Treinando há</Text>
            <Text variant="heading" style={{ fontVariant: ['tabular-nums'] }}>{relogio(agora + dif.current - sessao.inicio)}</Text>
          </View>
          {falta > 0 && (
            <View style={{ gap: 4 }}>
              <Text variant="caption" color={palette.textMuted} numberOfLines={1}>Descanso{sessao.descansoDe ? ` · ${sessao.descansoDe}` : ''}</Text>
              <Text variant="heading" color={palette.primary} style={{ fontVariant: ['tabular-nums'] }}>{relogio(falta)}</Text>
              <View style={styles.linha}>
                <Pressable onPress={() => void sessaoRpc(() => callRpc(pairing, 'academia.descanso', { acao: 'mais30' }))} hitSlop={6} accessibilityRole="button"><Text variant="label" color={palette.primary}>+30 s</Text></Pressable>
                <Pressable onPress={() => void sessaoRpc(() => callRpc(pairing, 'academia.descanso', { acao: 'pular' }))} hitSlop={6} accessibilityRole="button"><Text variant="label" color={palette.primary}>Pular</Text></Pressable>
              </View>
            </View>
          )}
          {botao('Terminar', () => void terminar(), true, 'check')}
        </View>
      ) : (
        <View style={[styles.linha, { flexWrap: 'wrap' }]}>
          {botao('Começar o treino', () => { setResumo(null); void sessaoRpc(() => callRpc(pairing, 'academia.iniciar', {}, { timeoutMs: 15000 })); }, true, 'clock')}
          {estado.treinos.filter((t) => t.id !== vez.treino.id).map((t) => (
            <Pressable key={t.id} onPress={() => { setResumo(null); void sessaoRpc(() => callRpc(pairing, 'academia.iniciar', { treino: t.id }, { timeoutMs: 15000 })); }} hitSlop={4} accessibilityRole="button" accessibilityLabel={`Começar ${t.nome}`}
              style={[styles.chip, { backgroundColor: palette.primarySoft, paddingRight: 10 }]}>
              <Text variant="caption" color={palette.primary}>{t.nome.split(/\s+[—-]\s+/)[0]}</Text>
            </Pressable>
          ))}
        </View>
      ))}
      <View style={[styles.linha, { alignItems: 'stretch' }]}>
        <TextInput value={texto} onChangeText={setTexto} onSubmitEditing={() => void anotar()} returnKeyType="send" maxLength={300}
          placeholder='Anotar — "supino 4x10 com 40"' placeholderTextColor={palette.textMuted}
          style={[styles.campo, caixa, { flex: 1, color: palette.text }]} />
        <Pressable onPress={() => void anotar()} disabled={enviando} accessibilityRole="button" accessibilityLabel="Anotar"
          style={[styles.enviar, { backgroundColor: palette.primary, borderRadius: tokens.radii.md, opacity: enviando ? 0.5 : 1 }]}>
          <Feather name="plus" size={18} color={palette.onPrimary} />
        </Pressable>
      </View>
      {estado.exercicios.map((x, k) => (
        <View key={`${x.nome}${k}`} style={[styles.ex, { borderTopColor: palette.border, borderTopWidth: k ? StyleSheet.hairlineWidth : 0 }]}>
          <View style={[styles.linha, { justifyContent: 'space-between', alignItems: 'center' }]}>
            {x.guia ? (
              <Pressable onPress={() => setGuiaAberto(guiaAberto === x.guia!.id ? null : x.guia!.id)} accessibilityRole="button" accessibilityLabel={`Como fazer ${x.nome}`} accessibilityState={{ expanded: guiaAberto === x.guia.id }} hitSlop={4}
                style={[styles.thumb, { backgroundColor: palette.primarySoft, borderColor: guiaAberto === x.guia.id ? palette.primary : 'transparent' }]}>
                <Figura g={x.guia} tam={46} cor={palette.primary} />
              </Pressable>
            ) : null}
            <Text variant="body" style={{ flex: 1 }}>{x.nome}</Text>
            <Text variant="caption" color={palette.textMuted}>{x.aquecimento ? `${x.aquecimento} aquec. + ` : ''}{x.series}×{x.reps}{x.carga ? ` · ${x.carga}` : ''}</Text>
          </View>
          <Text variant="caption" color={palette.textMuted}>
            {x.ultimo ? `última (${dataCurta(x.ultimo.data)}): ${descrever(x.ultimo)}` : 'sem registro'}{x.recorde !== null ? ` · recorde ${kg(x.recorde)} kg` : ''}
            {x.sugestao ? <Text variant="caption" color={palette.primary}>{` · tenta ${kg(x.sugestao)} kg`}</Text> : null}
          </Text>
          <Grafico h={x.historico} cor={palette.primary} />
          {x.guia && guiaAberto === x.guia.id && <Guia g={x.guia} cores={{ texto: palette.text, muted: palette.textMuted, primaria: palette.primary, fundo: palette.primarySoft }} />}
          {sessao && <MarcarSerie key={`${x.nome}${x.hoje.length}`} x={x} cores={cores} aoMarcar={(n, k) => marcarSerie(x.nome, n, k)} />}
          {x.hoje.length > 0 && <View style={[styles.linha, { flexWrap: 'wrap', gap: 6 }]}>{x.hoje.map((r) => chip(r))}</View>}
        </View>
      ))}
      {fora.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text variant="caption" color={palette.textMuted} style={{ textTransform: 'uppercase', letterSpacing: 1 }}>Também hoje</Text>
          <View style={[styles.linha, { flexWrap: 'wrap', gap: 6 }]}>{fora.map((r) => chip(r, true))}</View>
        </View>
      )}
      <View style={[styles.linha, { flexWrap: 'wrap' }]}>
        {botao('Trocar a ficha', () => setFichaAberta(true), false, 'camera')}
        {estado.temFichaAnterior ? botao('Ficha anterior', () => void voltarFicha(), false, 'rotate-ccw') : null}
        {temSessao ? botao('Importar histórico', () => void importar(), false, 'upload') : null}
      </View>
      {temSessao && <Text variant="caption" color={palette.textMuted}>Pela Ely também: "começa o treino", "peguei 45 no supino", "muda o supino pra 4x8", "terminei o treino".</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  botao: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 14, minHeight: 40, borderRadius: 20, borderWidth: 1 },
  campo: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  enviar: { width: 46, alignItems: 'center', justifyContent: 'center' },
  ex: { gap: 3, paddingTop: 8 },
  thumb: { width: 52, height: 52, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  guia: { gap: 8, padding: 12, borderRadius: 12, marginTop: 6 },
  sessao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 12, flexWrap: 'wrap' },
  resumo: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12 },
  serieCampo: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, minWidth: 52, fontSize: 14, textAlign: 'center' },
  marcar: { width: 36, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 10, paddingRight: 6, paddingVertical: 3, borderRadius: 12 },
});
