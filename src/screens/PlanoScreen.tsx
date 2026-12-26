import { avisar } from '../lib/aviso';
import { erroDe } from '../lib/textos';
import { useContext, useEffect, useState } from 'react';
import { Alert, BackHandler, Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, LinearTransition, SlideInRight, SlideOutRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../components/Icone';
import { Pairing } from '../lib/pairing';
import { callRpc, ItemPlano, ModeloPlano, Plano } from '../lib/rpc';
import { comModelo, dataDaEtapa, ICONE_MODELO, linhaDoTotal, modeloDe, MODELOS, precoDe, precoDoItem, ROTULO_MODELO, secoesDoPlano } from '../lib/planos';
import { mudarPlanoLocal } from '../lib/planoLocal';
import { mudarHoje, useHoje } from '../lib/hojeOffline';
import { secoesSugeridas, tirarPreco } from '../lib/planos';
import { errMessage } from '../lib/errors';
import { haptica } from '../lib/haptica';
import { useTheme } from '../theme';
import { GlassModal, SobreposicaoContext, Text, Button } from '../components/ui';
import { useAbaAtiva } from '../components/AbaViva';
import { Desenho } from '../components/Desenho';

/**
 * 01/12 — um plano aberto: as fichas ("Filmes do Tim Burton" → cada filme com ano, gênero, nota,
 * onde assistir e o resumo), marcar o que fez, o lembrete e "pedir à Ely" para mexer.
 * 14/12: desenha pelo modelo — fichas (como antes), seções dobráveis com preço e total (Xbox:
 * Baixar / Comprar / Fazer), checklist simples e etapas em linha do tempo. O modelo troca no topo.
 * Plano feito sem o PC (`local`) mexe na fila do celular em vez do RPC.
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
  const [pLocal, setP] = useState(inicial);
  // 16/12: plano do PC mora na cópia do Hoje (muda pela fila, com ou sem internet); o feito sem o PC, na fila de planos locais.
  const doHoje = useHoje().copia.planos?.find((x) => x.id === inicial.id);
  const p = inicial.local ? pLocal : doHoje ?? pLocal;
  const [novoItem, setNovoItem] = useState('');
  const [aberto, setAberto] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [lembrete, setLembrete] = useState<{ hora: string; dias: number[] } | null>(null);
  const [escolhendoModelo, setEscolhendoModelo] = useState(false);
  const [fechadas, setFechadas] = useState<Set<string>>(new Set());
  // 15/12: segurar um item abre o menu (mover de seção, preço, renomear, tirar) — sem precisar da Ely.
  const [menu, setMenu] = useState<ItemPlano | null>(null);
  const [editando, setEditando] = useState<{ campo: 'preco' | 'titulo' | 'secao'; valor: string } | null>(null);
  const modelo = modeloDe(p);
  const total$ = linhaDoTotal(p);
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
    if (p.local) { mudarPlanoLocal(p.id, () => otimista); onMudou(otimista); return; }
    try { await mudarHoje(pairing, 'planos.marcar', { plano: p.id, item: i.id, feito: !i.feito }); }
    catch (e) { setP(p); setErro(errMessage(e)); }
  }
  async function remover(i: ItemPlano) {
    if (!(await perguntar(`Tirar "${i.titulo}" do plano?`, 'Tirar'))) return;
    if (p.local) { const n = mudarPlanoLocal(p.id, (x) => ({ ...x, itens: x.itens.filter((y) => y.id !== i.id) })); if (n) { setP(n); onMudou(n); } return; }
    try { await mudarHoje(pairing, 'planos.removerItem', { plano: p.id, item: i.id }); }
    catch (e) { setErro(errMessage(e)); }
  }
  async function salvarLembrete(l: { hora: string; dias: number[] } | null) {
    if (p.local) { setLembrete(null); return; }
    setLembrete(null);
    try { await mudarHoje(pairing, 'planos.editar', { id: p.id, lembrete: l }); }
    catch (e) { setErro(errMessage(e)); }
  }
  async function apagar() {
    if (!(await perguntar(`Apagar o plano "${p.titulo}"?`, 'Apagar'))) return;
    if (p.local) { mudarPlanoLocal(p.id, () => null); onMudou(null); onClose(); return; }
    onClose();
    try { await mudarHoje(pairing, 'planos.apagar', { id: p.id }); onMudou(null); }
    catch (e) { avisar(erroDe('apagar', errMessage(e))); }
  }

  async function trocarModelo(m: ModeloPlano) {
    setEscolhendoModelo(false);
    if (m === modelo) return;
    void haptica.leve();
    // 15/12: virando seções, cada item ganha a sua pelo nome (antes ia tudo para "Outros").
    const otimista = comModelo(p, m);
    setP(otimista);
    if (p.local) { mudarPlanoLocal(p.id, () => otimista); onMudou(otimista); return; }
    try { await mudarHoje(pairing, 'planos.editar', { id: p.id, modelo: m }); }
    catch (e) { setP(p); setErro(errMessage(e)); }
  }

  /** Muda um item (preço, nome, seção) — no PC ou na fila local. */
  async function mudarItem(i: ItemPlano, m: { preco?: number | null; titulo?: string; secao?: string }) {
    setMenu(null); setEditando(null);
    void haptica.leve();
    const otimista = { ...p, itens: p.itens.map((x) => (x.id === i.id ? { ...x, ...m, ...(m.preco === null ? { preco: undefined, precoEstimado: undefined } : m.preco !== undefined ? { precoEstimado: undefined } : {}) } as ItemPlano : x)) };
    setP(otimista);
    if (p.local) { mudarPlanoLocal(p.id, () => otimista); onMudou(otimista); return; }
    try { await mudarHoje(pairing, 'planos.editarItem', { plano: p.id, item: i.id, ...m }); }
    catch (e) { setP(p); setErro(errMessage(e)); }
  }

  /** 16/12: pôr um item à mão ("+ Adicionar"), com ou sem internet; em seções, cai na seção pelo nome. */
  async function adicionar() {
    const dito = novoItem.trim();
    if (!dito) return;
    const titulo = tirarPreco(dito);
    setNovoItem('');
    void haptica.leve();
    const secao = modelo === 'secoes' ? secoesSugeridas([...p.itens, { titulo }], p.tipo).at(-1) : undefined;
    const precoDito = precoDe(dito);
    if (p.local) {
      const n = mudarPlanoLocal(p.id, (x) => ({ ...x, itens: [...x.itens, { id: `l-${Date.now().toString(36)}`, titulo, feito: false, ...(secao ? { secao } : {}), ...(precoDito !== null ? { preco: precoDito } : {}) }] }));
      if (n) { setP(n); onMudou(n); }
      return;
    }
    try { await mudarHoje(pairing, 'planos.adicionarItem', { plano: p.id, titulo, ...(secao ? { secao } : {}), ...(precoDito !== null ? { preco: precoDito } : {}) }); }
    catch (e) { setErro(errMessage(e)); }
  }
  function salvarEdicao() {
    if (!menu || !editando) return;
    const v = editando.valor.trim();
    if (editando.campo === 'preco') { const n = v ? precoDe(v.includes('R$') ? v : `R$ ${v}`) : null; void mudarItem(menu, { preco: v ? n : null }); return; }
    if (!v) { setEditando(null); return; }
    void mudarItem(menu, editando.campo === 'titulo' ? { titulo: v } : { secao: v.charAt(0).toUpperCase() + v.slice(1) });
  }

  /** Caixa de marcar (as quatro formas usam). */
  const caixa = (i: ItemPlano, tam = 30) => (
    <Pressable onPress={() => void marcar(i)} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: i.feito }} accessibilityLabel={i.titulo}
      style={[styles.check, { width: tam, height: tam, borderRadius: tam / 2, borderColor: i.feito ? palette.primary : palette.textMuted, backgroundColor: i.feito ? palette.primary : 'transparent' }]}>
      {i.feito && <Icone name="check" size={tam * 0.53} color={palette.onPrimary} />}
    </Pressable>
  );

  /** Linha simples (checklist e seções): caixa, nome, preço; segurar tira; link abre. */
  const linhaSimples = (i: ItemPlano, n: number) => {
    const preco = precoDoItem(i);
    return (
      <Animated.View key={i.id} layout={LinearTransition} entering={FadeIn.delay(Math.min(n, 10) * 20)} style={[styles.linha, styles.linhaSimples, { opacity: i.feito ? 0.6 : 1 }]}>
        {caixa(i, 26)}
        <Pressable accessibilityRole="button" onPress={() => (i.link ? void Linking.openURL(i.link) : void marcar(i))} onLongPress={() => { void haptica.medio(); setMenu(i); }} hitSlop={{ top: 11, bottom: 11 }} style={{ flex: 1 }} accessibilityHint="Segure para mais opções">
          <Text variant="body" style={i.feito ? { textDecorationLine: 'line-through' } : undefined}>{i.titulo}{i.link ? ' ↗' : ''}</Text>
        </Pressable>
        {preco ? <Text variant="label" color={i.precoEstimado && typeof i.preco !== 'number' ? palette.textMuted : palette.text}>{preco}</Text> : null}
      </Animated.View>
    );
  };

  const fracao = total ? feitos / total : 0;
  return (
    <Animated.View entering={SlideInRight.duration(220)} exiting={SlideOutRight.duration(180)} style={[StyleSheet.absoluteFill, styles.camada, { backgroundColor: palette.background }]}>
      <View style={[styles.topo, { paddingTop: insets.top + 8, borderBottomColor: palette.border }]}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Voltar" style={styles.icone}>
          <Icone name="arrow-left" size={22} color={palette.text} />
        </Pressable>
        <Desenho emoji={p.emoji} lado={32} />
        <Text variant="heading" numberOfLines={2} style={{ flex: 1, fontSize: 20, lineHeight: 25 }}>{p.titulo}</Text>
        <Pressable onPress={() => void apagar()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Apagar o plano" style={styles.icone}>
          <Icone name="trash-2" size={19} color={palette.textMuted} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: tokens.spacing.lg, gap: tokens.spacing.md, paddingBottom: insets.bottom + 40 }}>
        {p.descricao ? <Text variant="caption" color={palette.textMuted}>{p.descricao}</Text> : null}
        <View style={{ gap: 6 }}>
          <View style={styles.linha}>
            <Text variant="label" style={{ flex: 1 }}>{feitos} de {total}{total && feitos === total ? ' · completo' : ''}</Text>
            <Pressable onPress={() => setEscolhendoModelo(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Modelo: ${ROTULO_MODELO[modelo]}. Toque para trocar`} style={[styles.pilula, { borderColor: palette.border }]}>
              <Icone name={ICONE_MODELO[modelo] as 'layers'} size={13} color={palette.textMuted} />
              <Text variant="caption" color={palette.textMuted}>{ROTULO_MODELO[modelo]}</Text>
            </Pressable>
            <Pressable onPress={() => setLembrete(p.lembrete ?? { hora: '19:00', dias: [] })} hitSlop={8} accessibilityRole="button" style={[styles.pilula, { borderColor: palette.border }]}>
              <Icone name={p.lembrete ? 'bell' : 'bell-off'} size={13} color={p.lembrete ? palette.primary : palette.textMuted} aceso={!!p.lembrete} />
              <Text variant="caption" color={p.lembrete ? palette.primary : palette.textMuted}>
                {p.lembrete ? `${p.lembrete.hora}${p.lembrete.dias.length ? ` · ${p.lembrete.dias.map((d) => DIAS[d]).join('')}` : ' · todo dia'}` : 'Sem lembrete'}
              </Text>
            </Pressable>
          </View>
          <View style={[styles.trilho, { backgroundColor: palette.border }]}>
            <Animated.View layout={LinearTransition} style={[styles.barra, { width: `${Math.round(fracao * 100)}%`, backgroundColor: palette.primary }]} />
          </View>
        </View>
        {total$ ? <Text variant="label" color={palette.primary}>{total$}</Text> : null}
        {p.local ? <Text variant="caption" color={palette.textMuted}>☁︎ Feito sem o PC. Sobe quando ele voltar.</Text> : null}
        {erro && <Text variant="caption" color={palette.error}>{erro}</Text>}

        {modelo === 'checklist' && <View style={[styles.cartao, { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.lg, paddingVertical: 4 }]}>{p.itens.map(linhaSimples)}</View>}

        {modelo === 'secoes' && secoesDoPlano(p).map((sec) => {
          const fechada = fechadas.has(sec.nome);
          const feitas = sec.itens.filter((i) => i.feito).length;
          const sub = sec.itens.reduce((n, i) => n + (typeof i.preco === 'number' ? i.preco : 0), 0);
          return (
            <Animated.View key={sec.nome} layout={LinearTransition} style={[styles.cartao, { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.lg, paddingVertical: 6 }]}>
              <Pressable onPress={() => setFechadas((f) => { const n = new Set(f); if (n.has(sec.nome)) n.delete(sec.nome); else n.add(sec.nome); return n; })}
                accessibilityRole="button" accessibilityState={{ expanded: !fechada }} style={[styles.linha, { minHeight: 40 }]}>
                <Text variant="subheading" style={{ flex: 1 }}>{sec.nome}</Text>
                {sub > 0 ? <Text variant="caption" color={palette.textMuted}>{precoDoItem({ id: '', titulo: '', feito: false, preco: sub })}</Text> : null}
                <Text variant="caption" color={feitas === sec.itens.length ? palette.primary : palette.textMuted}>{feitas}/{sec.itens.length}</Text>
                <Icone name={fechada ? 'chevron-down' : 'chevron-up'} size={18} color={palette.textMuted} />
              </Pressable>
              {!fechada && sec.itens.map(linhaSimples)}
            </Animated.View>
          );
        })}

        {modelo === 'etapas' && (
          <View style={{ paddingLeft: 4 }}>
            {p.itens.map((i, n) => {
              const data = dataDaEtapa(i);
              const ultima = n === p.itens.length - 1;
              return (
                <Animated.View key={i.id} layout={LinearTransition} entering={FadeIn.delay(Math.min(n, 10) * 25)} style={[styles.linha, { alignItems: 'flex-start', gap: 12 }]}>
                  <View style={{ alignItems: 'center', alignSelf: 'stretch' }}>
                    {caixa(i, 26)}
                    {!ultima && <View style={{ flex: 1, width: 2, minHeight: 18, backgroundColor: i.feito ? palette.primary : palette.border, marginVertical: 2 }} />}
                  </View>
                  <Pressable onLongPress={() => { void haptica.medio(); setMenu(i); }} style={{ flex: 1, paddingBottom: ultima ? 0 : 14, gap: 2, opacity: i.feito ? 0.6 : 1 }} accessibilityHint="Segure para mais opções">
                    <Text variant="body" style={i.feito ? { textDecorationLine: 'line-through' } : undefined}>{i.titulo}</Text>
                    {data ? <Text variant="caption" color={data.atrasada ? palette.error : palette.textMuted}>{data.atrasada ? `atrasada · ${data.texto}` : data.texto}</Text> : null}
                    {i.resumo ? <Text variant="caption" color={palette.textMuted}>{i.resumo}</Text> : null}
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
        )}

        {modelo === 'fichas' && p.itens.map((i, n) => {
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
                  {i.feito && <Icone name="check" size={16} color={palette.onPrimary} />}
                </Pressable>
                <Pressable onPress={() => setAberto(abertoAqui ? null : i.id)} onLongPress={() => { void haptica.medio(); setMenu(i); }} hitSlop={{ top: 11, bottom: 11 }} style={{ flex: 1, gap: 4 }} accessibilityRole="button" accessibilityHint="Toque para ver a ficha; segure para mais opções">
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
                  <Icone name={abertoAqui ? 'chevron-up' : 'chevron-down'} size={20} color={palette.textMuted} />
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
                      <Icone name="external-link" size={14} color={palette.primary} />
                      <Text variant="caption" color={palette.primary}>Abrir</Text>
                    </Pressable>
                  ) : null}
                </Animated.View>
              )}
            </Animated.View>
          );
        })}

        <View style={[styles.pedir, { borderColor: palette.border, borderRadius: tokens.radii.lg, paddingVertical: 0 }]}>
          <Icone name="plus" size={16} color={palette.primary} />
          <TextInput value={novoItem} onChangeText={setNovoItem} onSubmitEditing={() => void adicionar()} returnKeyType="done" blurOnSubmit={false}
            placeholder="Adicionar item" placeholderTextColor={palette.textMuted} accessibilityLabel="Adicionar item ao plano"
            style={{ flex: 1, color: palette.text, paddingVertical: 12, fontSize: 15 }} />
        </View>

        <Pressable onPress={() => onPedir(`no plano ${p.titulo}, `)} accessibilityRole="button" style={[styles.pedir, { borderColor: palette.border, borderRadius: tokens.radii.lg }]}>
          <Icone name="message-circle" size={16} color={palette.primary} />
          <Text variant="label" color={palette.primary}>Pedir à Ely (pôr mais, mudar a ordem…)</Text>
        </Pressable>
      </ScrollView>

      <GlassModal title={menu?.titulo ?? ''} visible={!!menu} onClose={() => { setMenu(null); setEditando(null); }}>
        {menu && !editando && (
          <View style={{ gap: 8 }}>
            {modelo === 'secoes' && (
              <View style={{ gap: 6 }}>
                <Text variant="caption" color={palette.textMuted}>Mover para</Text>
                <View style={[styles.linha, { flexWrap: 'wrap', gap: 8 }]}>
                  {[...new Set([...secoesDoPlano(p).map((s) => s.nome), 'Baixar', 'Comprar', 'Fazer'])].map((nome) => {
                    const aqui = (menu.secao ?? '') === nome;
                    return (
                      <Pressable key={nome} onPress={() => (aqui ? setMenu(null) : void mudarItem(menu, { secao: nome }))} accessibilityRole="button" accessibilityState={{ selected: aqui }}
                        style={[styles.pilula, { borderColor: aqui ? palette.primary : palette.border, backgroundColor: aqui ? palette.primarySoft : 'transparent', paddingVertical: 8 }]}>
                        <Text variant="label" color={aqui ? palette.primary : palette.text}>{nome}</Text>
                      </Pressable>
                    );
                  })}
                  <Pressable onPress={() => setEditando({ campo: 'secao', valor: '' })} accessibilityRole="button" style={[styles.pilula, { borderColor: palette.border, paddingVertical: 8 }]}>
                    <Icone name="plus" size={13} color={palette.textMuted} />
                    <Text variant="label" color={palette.textMuted}>Nova</Text>
                  </Pressable>
                </View>
              </View>
            )}
            {[
              { icone: 'dollar-sign', rotulo: typeof menu.preco === 'number' ? `Preço (${precoDoItem(menu)})` : 'Pôr preço', acao: () => setEditando({ campo: 'preco', valor: typeof menu.preco === 'number' ? String(menu.preco).replace('.', ',') : '' }) },
              { icone: 'edit-3', rotulo: 'Renomear', acao: () => setEditando({ campo: 'titulo', valor: menu.titulo }) },
              { icone: 'trash-2', rotulo: 'Tirar do plano', acao: () => { const i = menu; setMenu(null); void remover(i); } },
            ].map((o) => (
              <Pressable key={o.rotulo} onPress={o.acao} accessibilityRole="button" style={[styles.linha, styles.opcao, { borderColor: palette.border, borderRadius: tokens.radii.md }]}>
                <Icone name={o.icone as 'edit-3'} size={17} color={o.icone === 'trash-2' ? palette.error : palette.text} />
                <Text variant="body" color={o.icone === 'trash-2' ? palette.error : palette.text}>{o.rotulo}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {menu && editando && (
          <View style={{ gap: 10 }}>
            <Text variant="caption" color={palette.textMuted}>{editando.campo === 'preco' ? 'Preço em reais (vazio tira o preço)' : editando.campo === 'titulo' ? 'Novo nome' : 'Nome da seção'}</Text>
            <TextInput autoFocus value={editando.valor} onChangeText={(v) => setEditando({ ...editando, valor: v })} onSubmitEditing={salvarEdicao}
              keyboardType={editando.campo === 'preco' ? 'decimal-pad' : 'default'} returnKeyType="done" placeholder={editando.campo === 'preco' ? '30' : ''} placeholderTextColor={palette.textMuted}
              style={[styles.opcao, { borderColor: palette.border, borderRadius: tokens.radii.md, color: palette.text, fontSize: 17 }]} />
            <Button title="Salvar" onPress={salvarEdicao} />
          </View>
        )}
      </GlassModal>

      <GlassModal title="Como mostrar o plano" visible={escolhendoModelo} onClose={() => setEscolhendoModelo(false)}>
        <View style={{ gap: 8 }}>
          {MODELOS.map((m) => {
            const on = m === modelo;
            const dica = { fichas: 'Cada item com detalhes (filmes, livros, jogos)', secoes: 'Grupos dobráveis com preço e total', checklist: 'Lista simples de marcar', etapas: 'Passo a passo com datas' }[m];
            return (
              <Pressable key={m} onPress={() => void trocarModelo(m)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={[styles.linha, styles.opcao, { borderColor: on ? palette.primary : palette.border, backgroundColor: on ? palette.primarySoft : 'transparent', borderRadius: tokens.radii.md }]}>
                <Icone name={ICONE_MODELO[m] as 'layers'} size={18} color={on ? palette.primary : palette.textMuted} aceso={!!on} />
                <View style={{ flex: 1 }}>
                  <Text variant="label" color={on ? palette.primary : palette.text}>{ROTULO_MODELO[m]}</Text>
                  <Text variant="caption" color={palette.textMuted}>{dica}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </GlassModal>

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
  linhaSimples: { minHeight: 44, paddingVertical: 4 },
  opcao: { padding: 12, borderWidth: 1 },
  check: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  etiqueta: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  pedir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed' },
  campo: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  dia: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
