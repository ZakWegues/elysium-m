import { useFolgaDaBarra } from '../lib/folgaBarra';
import { useRolagemDaBarra } from '../lib/barraRolagem';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { Pairing } from '../lib/pairing';
import { callRpc, Clima, Habito, Notado, PainelHoje, Plano, Revisao, Tarefa } from '../lib/rpc';
import { CartaoClima, MiniPlayer, type MusicaAgora } from '../components/hoje/CartoesAgora';
import { useMidiaDoCelular } from '../lib/midiaCelular';
import { errMessage } from '../lib/errors';
import { haptica } from '../lib/haptica';
import { useTheme } from '../theme';
import { Button, GlassModal, ScreenHeader, Text, useFolgaDoTopo } from '../components/ui';
import { estourarNoToque, fogos } from '../components/Estouros';
import { useAbaAtiva, useAoReativar, useAVista } from '../components/AbaViva';
import TarefasScreen from './TarefasScreen';
import PlanoScreen from './PlanoScreen';
import AvisoPcNovo from '../components/AvisoPcNovo';
import { usePlanosLocais } from '../lib/planoLocal';
import { linhaDoTotal, MODELOS, ROTULO_MODELO } from '../lib/planos';
import type { ModeloPlano } from '../lib/rpc';
import { atrasada, quandoTarefa } from '../lib/tarefasUi';
import { ehHoje, iconeDoNotado, TIPOS_DE_PLANO } from '../lib/hojeNova';

/**
 * Hoje (repaginada em 01/12). O dono: "tem coisa que não faz sentido — bolota no canto, textão,
 * 'briefing', 'despejar', ler o briefing, botão de atualizar, avisos de Tailscale e de chaves,
 * modo estudo… muita coisa". E: "rotina, lembrete e to-do num só, personalizado".
 *
 * Fica só o que serve ao dia, nesta ordem:
 *  1. bom dia + o tempo, numa linha;
 *  2. o que a Ely notou (só com motivo real, cada um com o que ela pode fazer);
 *  3. hoje: o que vence hoje (e o atrasado), os hábitos do dia como toques rápidos;
 *  4. planos: cada um com o progresso e o próximo item; "+" cria (a Ely monta as fichas);
 *  5. rodapé discreto: todas as tarefas, automações e, no fim de semana, a revisão da semana.
 * Atualizar = puxar a tela para baixo. Os avisos técnicos do PC moram nos Ajustes.
 */

export default function HojeScreen({ pairing, pedidoTarefas = 0, pedidoPlano, onResponder, onAbrirRotinas, onPedir, onAbrirPlayer, onAbrirClima }: {
  pairing: Pairing; pedidoTarefas?: number; pedidoPlano?: { id: string; n: number } | null; onResponder?: (pergunta: string) => void; onAbrirRotinas?: () => void; onPedir?: (texto: string) => void;
  /** 02/12: a linha do topo abre o player de música e a página de clima. */
  onAbrirPlayer?: () => void; onAbrirClima?: () => void;
}) {
  const { palette, tokens } = useTheme();
  const folgaDaBarra = useFolgaDaBarra();
  const folgaTopo = useFolgaDoTopo();
  const aoRolar = useRolagemDaBarra();
  const { width: largura, height: altura } = useWindowDimensions();
  const [painel, setPainel] = useState<PainelHoje | null>(null);
  const [planos, setPlanos] = useState<Plano[] | null>(null);
  // 14/12: planos montados sem o PC (sobem quando ele voltar) aparecem junto.
  const locais = usePlanosLocais();
  const listaPlanos = locais.length ? [...locais, ...(planos ?? [])] : planos;
  const [notados, setNotados] = useState<Notado[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [atualizando, setAtualizando] = useState(false);
  const [tarefasAbertas, setTarefasAbertas] = useState(false);
  const [planoAberto, setPlanoAberto] = useState<Plano | null>(null);
  const [criando, setCriando] = useState(false);
  const [revisao, setRevisao] = useState<Revisao | null>(null);
  // 02/12 (o dono: "volta àquela simplicidade, com o mini player à esquerda e o clima à direita").
  const [clima, setClima] = useState<Clima | null>(null);
  const [musicaPc, setMusicaPc] = useState<MusicaAgora | null>(null);
  const { cel, controlar } = useMidiaDoCelular(useAVista());
  const musica: MusicaAgora | null = cel && (cel.tocando || !musicaPc?.tocando)
    ? { fonte: 'celular', faixa: cel.titulo, artista: cel.artista, tocando: cel.tocando, arte: cel.arte, cor: cel.cor, cores: cel.cores }
    : musicaPc;
  useEffect(() => { if (pedidoTarefas) setTarefasAbertas(true); }, [pedidoTarefas]);
  // 15/12: "Abrir" no cartão do chat — o plano pode ter acabado de nascer, então lê de novo do PC.
  useEffect(() => {
    if (!pedidoPlano) return;
    const local = locais.find((x) => x.id === pedidoPlano.id);
    if (local) { setPlanoAberto(local); return; }
    void callRpc(pairing, 'planos.listar', {}, { timeoutMs: 15000 }).then((r) => {
      setPlanos(r.planos);
      const p = r.planos.find((x) => x.id === pedidoPlano.id);
      if (p) setPlanoAberto(p);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoPlano]);

  const carregar = useCallback(async () => {
    const [p, pl, no] = await Promise.allSettled([
      callRpc(pairing, 'hoje.painel', {}, { timeoutMs: 15000 }),
      callRpc(pairing, 'planos.listar', {}, { timeoutMs: 15000 }),
      callRpc(pairing, 'presenca.agora', {}, { timeoutMs: 15000 }),
    ]);
    if (p.status === 'fulfilled') { setPainel(p.value); setErro(null); }
    else setErro(`Não consegui falar com o PC: ${errMessage(p.reason)}`);
    // PC antigo (sem planos/presença): as seções só não aparecem.
    if (pl.status === 'fulfilled') setPlanos(pl.value.planos);
    if (no.status === 'fulfilled') setNotados(no.value.notados);
    void callRpc(pairing, 'weather.now', {}, { timeoutMs: 10000 }).then((c) => setClima(c && typeof c.temperatura === 'number' ? c : null)).catch(() => {});
    void lerMusicaDoPc();
  }, [pairing]);

  const lerMusicaDoPc = useCallback(async () => {
    try {
      const { nowPlaying: n } = await callRpc(pairing, 'spotify.nowPlaying', {}, { timeoutMs: 8000 });
      setMusicaPc(n?.track ? { fonte: 'pc', faixa: n.track, artista: n.artist, tocando: n.isPlaying, arte: n.albumArt, cor: n.cor, cores: n.cores } : null);
    } catch { setMusicaPc(null); }
  }, [pairing]);

  async function tocarOuPausar() {
    if (!musica) return;
    void haptica.leve();
    if (musica.fonte === 'celular') { controlar('play'); return; }
    setMusicaPc({ ...musica, tocando: !musica.tocando });
    try { await callRpc(pairing, 'media.control', { operation: 'play' }, { timeoutMs: 8000 }); } catch { /* volta na próxima leitura */ }
    setTimeout(() => void lerMusicaDoPc(), 1200);
  }

  const ativaRef = useRef(true);
  useEffect(() => {
    void carregar();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && ativaRef.current) void carregar(); });
    return () => sub.remove();
  }, [carregar]);
  useAoReativar(() => { void carregar(); });
  ativaRef.current = useAbaAtiva();

  async function puxar() { setAtualizando(true); await carregar(); setAtualizando(false); }

  async function marcarHabito(h: Habito) {
    void haptica.medio();
    setPainel((p) => p && { ...p, habitos: p.habitos.map((x) => (x.id === h.id ? { ...x, feitoHoje: !x.feitoHoje } : x)) });
    try {
      const r = await callRpc(pairing, 'habitos.marcar', { id: h.id, feito: !h.feitoHoje });
      if (!h.feitoHoje) {
        void haptica.sucesso();
        estourarNoToque();
        const outros = (painel?.habitos ?? []).filter((x) => x.valeHoje && x.id !== h.id);
        if (outros.length && outros.every((x) => x.feitoHoje)) setTimeout(() => fogos(largura, altura), 250);
      }
      setPainel((p) => p && { ...p, habitos: p.habitos.map((x) => (x.id === h.id ? r.habito : x)) });
    } catch (e) { Alert.alert('Não deu para marcar', errMessage(e)); void carregar(); }
  }

  async function concluir(t: Tarefa) {
    void haptica.sucesso();
    estourarNoToque();
    setPainel((p) => p && { ...p, tarefas: p.tarefas?.map((x) => (x.id === t.id ? { ...x, feita: true } : x)) });
    try { await callRpc(pairing, 'tarefas.concluir', { id: t.id }); }
    catch (e) { Alert.alert('Não deu para concluir', errMessage(e)); }
    void carregar();
  }

  async function dispensar(n: Notado) {
    setNotados((ns) => ns.filter((x) => x.id !== n.id));
    try { await callRpc(pairing, 'presenca.dispensar', { id: n.id }); } catch { /* volta no próximo */ }
  }
  async function agir(n: Notado) {
    if (n.tipo === 'retomar') {
      try { const r = await callRpc(pairing, 'acompanhamento.abrir', { id: n.id.replace(/^r:/, '') }); onResponder?.(r.pergunta); }
      catch { onResponder?.(n.texto); }
      setNotados((ns) => ns.filter((x) => x.id !== n.id));
      return;
    }
    if (n.acao) { onPedir?.(n.acao.pedido); void dispensar(n); }
  }

  const hoje = (painel?.tarefas ?? []).filter((t) => !t.feita && t.prazo && (ehHoje(t.prazo) || atrasada(t)));
  const habitos = (painel?.habitos ?? []).filter((h) => h.valeHoje);
  const semPrazo = (painel?.tarefas ?? []).filter((t) => !t.feita && !t.prazo).length;
  const fimDeSemana = [0, 6].includes(new Date().getDay());

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Hoje" flutuante />
      <ScrollView
        onScroll={aoRolar}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: tokens.spacing.lg, paddingTop: folgaTopo, gap: tokens.spacing.lg, paddingBottom: Math.max(120, tokens.spacing.lg + folgaDaBarra) }}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={puxar} tintColor={palette.primary} colors={[palette.primary]} />}
      >
        {!painel && !erro && <ActivityIndicator color={palette.primary} style={{ marginTop: 40 }} />}
        {/* 13/12: PC fora não é erro vermelho — o Hoje mora no PC e volta com ele. */}
        {erro && !painel && (
          <View style={{ alignItems: 'center', gap: 8, marginTop: 48, paddingHorizontal: 24 }}>
            <Feather name="sun" size={22} color={palette.textMuted} />
            <Text variant="label">O Hoje mora no PC</Text>
            <Text variant="caption" color={palette.textMuted} style={{ textAlign: 'center' }}>
              Ele está fora agora. As tarefas, a agenda e o resumo voltam quando ele ligar. Enquanto isso, a Ely responde pelo Chat.
            </Text>
          </View>
        )}
        {erro && painel && <Text variant="caption" color={palette.textMuted}>{erro}</Text>}

        {painel && (
          <Animated.View entering={FadeIn.duration(260)} style={{ gap: 4 }}>
            <Text variant="caption" color={palette.textMuted}>{painel.data}</Text>
            <Text variant="display" style={{ fontSize: 28, lineHeight: 34 }}>{painel.saudacao}</Text>
          </Animated.View>
        )}

        {painel && <AvisoPcNovo pairing={pairing} />}

        {/* A música agora e o tempo: cada um abre a sua página. */}
        {painel && (
          <View style={[styles.linha, { gap: 10, alignItems: 'stretch' }]}>
            <MiniPlayer m={musica} onAbrir={() => onAbrirPlayer?.()} onPlay={() => void tocarOuPausar()} />
            <CartaoClima c={clima} onAbrir={() => onAbrirClima?.()} />
          </View>
        )}

        {/* O que a Ely notou */}
        {notados.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text variant="label" color={palette.textMuted}>A Ely notou</Text>
            {notados.map((n) => (
              <Animated.View key={n.id} layout={LinearTransition} entering={FadeIn} exiting={FadeOut}
                style={[styles.notado, { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.lg }]}>
                <View style={[styles.icone, { backgroundColor: palette.primarySoft }]}>
                  <Feather name={iconeDoNotado(n.tipo)} size={16} color={palette.primary} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text variant="label" numberOfLines={1}>{n.titulo}</Text>
                  <Text variant="body" style={{ lineHeight: 20 }}>{n.texto}</Text>
                  {(n.acao || n.tipo === 'retomar') && (
                    <Pressable onPress={() => void agir(n)} hitSlop={8} accessibilityRole="button" style={[styles.acao, { backgroundColor: palette.primary }]}>
                      <Text variant="label" color={palette.onPrimary} style={{ fontSize: 13 }}>{n.tipo === 'retomar' ? 'Contar' : n.acao!.rotulo}</Text>
                    </Pressable>
                  )}
                </View>
                <Pressable onPress={() => void dispensar(n)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dispensar">
                  <Feather name="x" size={16} color={palette.textMuted} />
                </Pressable>
              </Animated.View>
            ))}
          </View>
        )}

        {/* Hoje */}
        {painel && (
          <View style={{ gap: 8 }}>
            <Text variant="label" color={palette.textMuted}>Para hoje</Text>
            {hoje.length === 0 && habitos.length === 0 && painel.timers.length === 0 && (
              <Text variant="body" color={palette.textMuted}>Nada marcado para hoje.</Text>
            )}
            {painel.timers.map((t) => (
              <View key={t.id} style={styles.linha}>
                <Feather name="clock" size={15} color={palette.primary} />
                <Text variant="body">{t.nome} · termina {new Date(t.fimEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</Text>
              </View>
            ))}
            {hoje.map((t) => (
              <Animated.View key={t.id} layout={LinearTransition} style={styles.tarefa}>
                <Pressable onPress={() => void concluir(t)} hitSlop={10} accessibilityRole="checkbox" accessibilityLabel={t.texto}
                  style={[styles.check, { borderColor: atrasada(t) ? palette.error : palette.textMuted }]} />
                <View style={{ flex: 1 }}>
                  <Text variant="body">{t.texto}</Text>
                  <Text variant="caption" color={atrasada(t) ? palette.error : palette.textMuted}>{quandoTarefa(t.prazo!, t.semHora)}</Text>
                </View>
              </Animated.View>
            ))}
            {habitos.length > 0 && (
              <View style={[styles.linha, { flexWrap: 'wrap', gap: 8, paddingTop: 4 }]}>
                {habitos.map((h) => (
                  <Pressable key={h.id} onPress={() => void marcarHabito(h)} accessibilityRole="checkbox" accessibilityState={{ checked: h.feitoHoje }}
                    style={[styles.habito, { borderColor: h.feitoHoje ? palette.primary : palette.border, backgroundColor: h.feitoHoje ? palette.primarySoft : 'transparent' }]}>
                    <Text variant="label" color={h.feitoHoje ? palette.primary : palette.text}>{h.icone && !/^[a-z0-9-]+$/i.test(h.icone) ? `${h.icone} ` : ''}{h.nome}{h.sequencia > 1 ? ` · ${h.sequencia}🔥` : ''}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Planos */}
        {listaPlanos && (
          <View style={{ gap: 8 }}>
            <View style={styles.linha}>
              <Text variant="label" color={palette.textMuted} style={{ flex: 1 }}>Planos</Text>
              <Pressable onPress={() => setCriando(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Novo plano" style={styles.linha}>
                <Feather name="plus" size={16} color={palette.primary} />
                <Text variant="label" color={palette.primary}>Novo</Text>
              </Pressable>
            </View>
            {listaPlanos.length === 0 && (
              <Text variant="body" color={palette.textMuted}>Diga à Ely o que você quer fazer — "quero ver os filmes do Tim Burton", "comprar o material de matemática" — e ela monta aqui, com tudo.</Text>
            )}
            {listaPlanos.map((p) => {
              const feitos = p.itens.filter((i) => i.feito).length;
              const prox = p.itens.find((i) => !i.feito);
              const fr = p.itens.length ? feitos / p.itens.length : 0;
              const total = linhaDoTotal(p);
              return (
                <Pressable key={p.id} onPress={() => setPlanoAberto(p)} accessibilityRole="button"
                  style={({ pressed }) => [styles.plano, { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.lg, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
                  <Text style={{ fontSize: 26 }}>{p.emoji}</Text>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.linha}>
                      <Text variant="subheading" numberOfLines={1} style={{ flex: 1 }}>{p.titulo}</Text>
                      <Text variant="caption" color={palette.textMuted}>{p.itens.length ? `${feitos}/${p.itens.length}` : ''}</Text>
                    </View>
                    <View style={[styles.trilho, { backgroundColor: palette.border }]}>
                      <View style={[styles.barra, { width: `${Math.round(fr * 100)}%`, backgroundColor: palette.primary }]} />
                    </View>
                    <Text variant="caption" color={palette.textMuted} numberOfLines={1}>
                      {p.pendente ? 'Fichas a caminho…' : prox ? `Próximo: ${prox.titulo}` : 'Completo 🎉'}{p.lembrete ? ` · 🔔 ${p.lembrete.hora}` : ''}
                    </Text>
                    {total ? <Text variant="caption" color={palette.primary} numberOfLines={1}>{total}</Text> : null}
                    {p.local ? <Text variant="caption" color={palette.textMuted} numberOfLines={1}>☁︎ Sobe quando o PC voltar</Text> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {painel && (
          <View style={[styles.linha, { flexWrap: 'wrap', gap: 10, justifyContent: 'center', paddingTop: 4 }]}>
            <Rodape icone="check-square" rotulo={`Todas as tarefas${semPrazo ? ` (${semPrazo} sem data)` : ''}`} onPress={() => setTarefasAbertas(true)} />
            {onAbrirRotinas && <Rodape icone="repeat" rotulo="Automações" onPress={onAbrirRotinas} />}
            {fimDeSemana && <Rodape icone="calendar" rotulo="Sua semana" onPress={() => { void callRpc(pairing, 'hoje.revisao').then(setRevisao).catch((e) => Alert.alert('Não consegui', errMessage(e))); }} />}
          </View>
        )}
      </ScrollView>

      <GlassModal title="Novo plano" visible={criando} onClose={() => setCriando(false)}>
        {criando && <NovoPlano pairing={pairing} aoCriar={(ps, msg) => { setCriando(false); setPlanos(ps); const novo = ps[0]; if (novo) setPlanoAberto(novo); if (msg) Alert.alert('Pronto', msg); }} />}
      </GlassModal>
      <GlassModal title="Sua semana" visible={revisao !== null} onClose={() => setRevisao(null)}>
        {revisao && <Text variant="body" style={{ lineHeight: 22 }}>{revisao.texto}</Text>}
      </GlassModal>
      {tarefasAbertas && <TarefasScreen pairing={pairing} onClose={() => { setTarefasAbertas(false); void carregar(); }} onMudou={() => { /* recarrega ao fechar */ }} />}
      {planoAberto && (
        <PlanoScreen pairing={pairing} plano={planoAberto} onClose={() => { setPlanoAberto(null); void carregar(); }}
          onMudou={(p) => setPlanos((ps) => ps && (p ? ps.map((x) => (x.id === p.id ? p : x)) : ps.filter((x) => x.id !== planoAberto.id)))}
          onPedir={(t) => { setPlanoAberto(null); onPedir?.(t); }} />
      )}
    </View>
  );

  function Rodape({ icone, rotulo, onPress }: { icone: keyof typeof Feather.glyphMap; rotulo: string; onPress: () => void }) {
    return (
      <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" style={[styles.rodape, { borderColor: palette.border }]}>
        <Feather name={icone} size={14} color={palette.textMuted} />
        <Text variant="caption" color={palette.textMuted}>{rotulo}</Text>
      </Pressable>
    );
  }
}

function NovoPlano({ pairing, aoCriar }: { pairing: Pairing; aoCriar: (planos: Plano[], mensagem: string) => void }) {
  const { palette, tokens } = useTheme();
  const [pedido, setPedido] = useState('');
  const [tipo, setTipo] = useState<string>('geral');
  const [hora, setHora] = useState('');
  // 14/12: o jeito do plano (vazio = a Ely escolhe pelo pedido).
  const [modelo, setModelo] = useState<ModeloPlano | ''>('');
  const [montando, setMontando] = useState(false);
  async function criar() {
    if (!pedido.trim() || montando) return;
    setMontando(true);
    try {
      const r = await callRpc(pairing, 'planos.criar', { pedido: pedido.trim(), tipo, ...(modelo ? { modelo } : {}), ...(hora.trim() ? { hora: hora.trim() } : {}) }, { timeoutMs: 150000 });
      aoCriar(r.planos, r.mensagem);
    } catch (e) { Alert.alert('Não consegui montar', errMessage(e)); setMontando(false); }
  }
  return (
    <View style={{ gap: tokens.spacing.md }}>
      <TextInput value={pedido} onChangeText={setPedido} multiline placeholder='O que você quer? "ver os filmes do Tim Burton, já vi o Edward"' placeholderTextColor={palette.textMuted}
        style={[styles.campo, { color: palette.text, borderColor: palette.border, borderRadius: tokens.radii.md, minHeight: 80, textAlignVertical: 'top' }]} />
      <View style={[styles.linha, { flexWrap: 'wrap', gap: 6 }]}>
        {TIPOS_DE_PLANO.map((t) => {
          const on = t.id === tipo;
          return (
            <Pressable key={t.id} onPress={() => setTipo(t.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[styles.habito, { borderColor: on ? palette.primary : palette.border, backgroundColor: on ? palette.primarySoft : 'transparent' }]}>
              <Text variant="label" color={on ? palette.primary : palette.text}>{t.emoji} {t.rotulo}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.linha, { flexWrap: 'wrap', gap: 6 }]}>
        {(['', ...MODELOS] as (ModeloPlano | '')[]).map((m) => {
          const on = m === modelo;
          return (
            <Pressable key={m || 'auto'} onPress={() => setModelo(m)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[styles.habito, { borderColor: on ? palette.primary : palette.border, backgroundColor: on ? palette.primarySoft : 'transparent' }]}>
              <Text variant="label" color={on ? palette.primary : palette.textMuted}>{m ? ROTULO_MODELO[m] : 'A Ely escolhe'}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextInput value={hora} onChangeText={(t) => setHora(t.replace(/[^\d:]/g, '').slice(0, 5))} keyboardType="numbers-and-punctuation" placeholder="Lembrete todo dia às… (opcional, ex.: 19:00)" placeholderTextColor={palette.textMuted}
        style={[styles.campo, { color: palette.text, borderColor: palette.border, borderRadius: tokens.radii.md }]} />
      {montando ? (
        <View style={[styles.linha, { justifyContent: 'center', minHeight: 48 }]}>
          <ActivityIndicator color={palette.primary} />
          <Text variant="body" color={palette.textMuted}>A Ely está montando o plano…</Text>
        </View>
      ) : <Button title="Criar" onPress={() => void criar()} />}
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notado: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  icone: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  acao: { alignSelf: 'flex-start', paddingHorizontal: 14, minHeight: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  tarefa: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5 },
  habito: { paddingHorizontal: 12, minHeight: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  plano: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  trilho: { height: 4, borderRadius: 2, overflow: 'hidden' },
  barra: { height: 4, borderRadius: 2 },
  rodape: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth },
  campo: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
});
