import { useContext, useEffect, useState } from 'react';
import { Alert, BackHandler, Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, LinearTransition, SlideInRight, SlideOutRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { Pairing } from '../lib/pairing';
import { callRpc, ItemPlano, Plano } from '../lib/rpc';
import { errMessage } from '../lib/errors';
import { haptica } from '../lib/haptica';
import { useTheme } from '../theme';
import { GlassModal, SobreposicaoContext, Text, Button } from '../components/ui';
import { useAbaAtiva } from '../components/AbaViva';

/**
 * 01/12 — um plano aberto: as fichas ("Filmes do Tim Burton" → cada filme com ano, gênero, nota,
 * onde assistir e o resumo), marcar o que fez, o lembrete e "pedir à Ely" para mexer.
 */

const DIAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** Pergunta simples (sem biometria: tirar um filme da lista não precisa de digital). */
function perguntar(titulo: string, sim: string): Promise<boolean> {
  return new Promise((resolve) => Alert.alert(titulo, undefined, [
    { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
    { text: sim, style: 'destructive', onPress: () => resolve(true) },
  ], { cancelable: true, onDismiss: () => resolve(false) }));
}
/** Os campos que viram etiqueta curta; o resto vira linha. */
const ETIQUETAS = new Set(['Ano', 'Gênero', 'Nota', 'Duração', 'Temporadas', 'Páginas', 'Quantidade', 'Matéria', 'Tempo estimado']);

export default function PlanoScreen({ pairing, plano: inicial, onClose, onMudou, onPedir }: {
  pairing: Pairing; plano: Plano; onClose: () => void; onMudou: (p: Plano | null) => void; onPedir: (texto: string) => void;
}) {
  const { palette, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [p, setP] = useState(inicial);
  const [aberto, setAberto] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [lembrete, setLembrete] = useState<{ hora: string; dias: number[] } | null>(null);
  const sobreposicao = useContext(SobreposicaoContext);
  useEffect(() => {
    sobreposicao?.mais();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => { sobreposicao?.menos(); sub.remove(); };
  }, [sobreposicao, onClose]);
  const ativa = useAbaAtiva();
  useEffect(() => { if (!ativa) onClose(); }, [ativa, onClose]);

  const feitos = p.itens.filter((i) => i.feito).length;
  const total = p.itens.length;

  async function marcar(i: ItemPlano) {
    void (i.feito ? haptica.leve() : haptica.sucesso());
    const otimista = { ...p, itens: p.itens.map((x) => (x.id === i.id ? { ...x, feito: !x.feito } : x)) };
    setP(otimista);
    try { const r = await callRpc(pairing, 'planos.marcar', { plano: p.id, item: i.id, feito: !i.feito }); setP(r.plano); onMudou(r.plano); }
    catch (e) { setP(p); setErro(errMessage(e)); }
  }
  async function remover(i: ItemPlano) {
    if (!(await perguntar(`Tirar "${i.titulo}" do plano?`, 'Tirar'))) return;
    try { const r = await callRpc(pairing, 'planos.removerItem', { plano: p.id, item: i.id }); setP(r.plano); onMudou(r.plano); }
    catch (e) { setErro(errMessage(e)); }
  }
  async function salvarLembrete(l: { hora: string; dias: number[] } | null) {
    try { const r = await callRpc(pairing, 'planos.editar', { id: p.id, lembrete: l }); setP(r.plano); onMudou(r.plano); setLembrete(null); }
    catch (e) { setErro(errMessage(e)); }
  }
  async function apagar() {
    if (!(await perguntar(`Apagar o plano "${p.titulo}"?`, 'Apagar'))) return;
    try { await callRpc(pairing, 'planos.apagar', { id: p.id }); onMudou(null); onClose(); }
    catch (e) { setErro(errMessage(e)); }
  }

  const fracao = total ? feitos / total : 0;
  return (
    <Animated.View entering={SlideInRight.duration(220)} exiting={SlideOutRight.duration(180)} style={[StyleSheet.absoluteFill, styles.camada, { backgroundColor: palette.background }]}>
      <View style={[styles.topo, { paddingTop: insets.top + 8, borderBottomColor: palette.border }]}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Voltar" style={styles.icone}>
          <Feather name="arrow-left" size={22} color={palette.text} />
        </Pressable>
        <Text variant="heading" numberOfLines={1} style={{ flex: 1 }}>{p.emoji} {p.titulo}</Text>
        <Pressable onPress={() => void apagar()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Apagar o plano" style={styles.icone}>
          <Feather name="trash-2" size={19} color={palette.textMuted} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: tokens.spacing.lg, gap: tokens.spacing.md, paddingBottom: insets.bottom + 40 }}>
        {p.descricao ? <Text variant="caption" color={palette.textMuted}>{p.descricao}</Text> : null}
        <View style={{ gap: 6 }}>
          <View style={styles.linha}>
            <Text variant="label" style={{ flex: 1 }}>{feitos} de {total}{total && feitos === total ? ' · completo 🎉' : ''}</Text>
            <Pressable onPress={() => setLembrete(p.lembrete ?? { hora: '19:00', dias: [] })} hitSlop={8} accessibilityRole="button" style={[styles.pilula, { borderColor: palette.border }]}>
              <Feather name={p.lembrete ? 'bell' : 'bell-off'} size={13} color={p.lembrete ? palette.primary : palette.textMuted} />
              <Text variant="caption" color={p.lembrete ? palette.primary : palette.textMuted}>
                {p.lembrete ? `${p.lembrete.hora}${p.lembrete.dias.length ? ` · ${p.lembrete.dias.map((d) => DIAS[d]).join('')}` : ' · todo dia'}` : 'Sem lembrete'}
              </Text>
            </Pressable>
          </View>
          <View style={[styles.trilho, { backgroundColor: palette.border }]}>
            <Animated.View layout={LinearTransition} style={[styles.barra, { width: `${Math.round(fracao * 100)}%`, backgroundColor: palette.primary }]} />
          </View>
        </View>
        {erro && <Text variant="caption" color={palette.error}>{erro}</Text>}

        {p.itens.map((i, n) => {
          const abertoAqui = aberto === i.id;
          const campos = Object.entries(i.campos ?? {});
          const etiquetas = campos.filter(([k]) => ETIQUETAS.has(k));
          const linhas = campos.filter(([k]) => !ETIQUETAS.has(k));
          return (
            <Animated.View key={i.id} layout={LinearTransition} entering={FadeIn.delay(Math.min(n, 10) * 25)}
              style={[styles.cartao, { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.lg, opacity: i.feito ? 0.62 : 1 }]}>
              <View style={styles.linha}>
                <Pressable onPress={() => void marcar(i)} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: i.feito }} accessibilityLabel={i.titulo}
                  style={[styles.check, { borderColor: i.feito ? palette.primary : palette.textMuted, backgroundColor: i.feito ? palette.primary : 'transparent' }]}>
                  {i.feito && <Feather name="check" size={16} color={palette.onPrimary} />}
                </Pressable>
                <Pressable onPress={() => setAberto(abertoAqui ? null : i.id)} onLongPress={() => void remover(i)} style={{ flex: 1, gap: 4 }} accessibilityRole="button" accessibilityHint="Toque para ver a ficha; segure para tirar do plano">
                  <Text variant="subheading" style={i.feito ? { textDecorationLine: 'line-through' } : undefined}>{i.titulo}</Text>
                  {etiquetas.length > 0 && (
                    <View style={[styles.linha, { flexWrap: 'wrap', gap: 6 }]}>
                      {etiquetas.map(([k, v]) => (
                        <View key={k} style={[styles.etiqueta, { backgroundColor: palette.primarySoft }]}>
                          <Text variant="caption" color={palette.primary} style={{ fontSize: 12 }}>{k === 'Nota' ? `★ ${v}` : v}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </Pressable>
                {/* 01/12: a seta também abre a ficha (antes era só desenho — tocar nela não fazia nada). */}
                <Pressable onPress={() => setAberto(abertoAqui ? null : i.id)} hitSlop={14} accessibilityRole="button" accessibilityLabel={abertoAqui ? 'Fechar a ficha' : 'Abrir a ficha'}
                  style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
                  <Feather name={abertoAqui ? 'chevron-up' : 'chevron-down'} size={20} color={palette.textMuted} />
                </Pressable>
              </View>
              {abertoAqui && (
                <Animated.View entering={FadeIn.duration(160)} style={{ gap: 6, paddingTop: 8, paddingLeft: 40 }}>
                  {i.resumo ? <Text variant="body" style={{ lineHeight: 21 }}>{i.resumo}</Text> : null}
                  {linhas.map(([k, v]) => (
                    <Text key={k} variant="caption" color={palette.textMuted}><Text variant="caption" color={palette.text} style={{ fontWeight: '600' }}>{k}: </Text>{v}</Text>
                  ))}
                  {i.link ? (
                    <Pressable onPress={() => void Linking.openURL(i.link!)} hitSlop={8} accessibilityRole="link" style={styles.linha}>
                      <Feather name="external-link" size={14} color={palette.primary} />
                      <Text variant="caption" color={palette.primary}>Abrir</Text>
                    </Pressable>
                  ) : null}
                </Animated.View>
              )}
            </Animated.View>
          );
        })}

        <Pressable onPress={() => onPedir(`no plano ${p.titulo}, `)} accessibilityRole="button" style={[styles.pedir, { borderColor: palette.border, borderRadius: tokens.radii.lg }]}>
          <Feather name="message-circle" size={16} color={palette.primary} />
          <Text variant="label" color={palette.primary}>Pedir à Ely (pôr mais, mudar a ordem…)</Text>
        </Pressable>
      </ScrollView>

      <GlassModal title="Lembrete do plano" visible={lembrete !== null} onClose={() => setLembrete(null)}>
        {lembrete && (
          <View style={{ gap: tokens.spacing.md }}>
            <Text variant="caption" color={palette.textMuted}>Na hora, a Ely avisa com o próximo item do plano.</Text>
            <TextInput value={lembrete.hora} onChangeText={(t) => setLembrete({ ...lembrete, hora: t.replace(/[^\d:]/g, '').slice(0, 5) })} keyboardType="numbers-and-punctuation"
              placeholder="19:00" placeholderTextColor={palette.textMuted} style={[styles.campo, { color: palette.text, borderColor: palette.border, borderRadius: tokens.radii.md }]} />
            <View style={[styles.linha, { gap: 6 }]}>
              {DIAS.map((d, n) => {
                const on = lembrete.dias.includes(n);
                return (
                  <Pressable key={n} onPress={() => setLembrete({ ...lembrete, dias: on ? lembrete.dias.filter((x) => x !== n) : [...lembrete.dias, n].sort() })} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                    style={[styles.dia, { borderColor: on ? palette.primary : palette.border, backgroundColor: on ? palette.primarySoft : 'transparent' }]}>
                    <Text variant="label" color={on ? palette.primary : palette.textMuted}>{d}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text variant="caption" color={palette.textMuted}>{lembrete.dias.length ? 'Só nesses dias.' : 'Nenhum dia marcado = todo dia.'}</Text>
            <Button title="Salvar" onPress={() => void salvarLembrete(lembrete)} />
            {p.lembrete && <Button title="Tirar o lembrete" variant="secondary" onPress={() => void salvarLembrete(null)} />}
          </View>
        )}
      </GlassModal>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  camada: { zIndex: 26, elevation: 26 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  icone: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pilula: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, minHeight: 32, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  trilho: { height: 4, borderRadius: 2, overflow: 'hidden' },
  barra: { height: 4, borderRadius: 2 },
  cartao: { padding: 12, borderWidth: StyleSheet.hairlineWidth },
  check: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  etiqueta: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  pedir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed' },
  campo: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  dia: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
