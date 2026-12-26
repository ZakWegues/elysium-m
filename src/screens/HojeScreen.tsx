import { avisar } from '../lib/aviso';
import { erroDe } from '../lib/textos';
import { useFolgaDaBarra } from '../lib/folgaBarra';
import { useRolagemDaBarra } from '../lib/barraRolagem';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Icone, type NomeDeIcone } from '../components/Icone';
import { Pairing } from '../lib/pairing';
import { aoMudarClima, climaDoAparelho, lerClima } from '../lib/clima';
import { callRpc, Clima, Habito, Notado, PainelHoje, Plano, Revisao, Tarefa } from '../lib/rpc';
import { CartaoClima, MiniPlayer } from '../components/hoje/CartoesAgora';
import { CartaoEscola } from '../components/hoje/CartaoEscola';
import { CartaoAcademia } from '../components/hoje/CartaoAcademia';
import { useMusicaAgora } from '../lib/musicaAgora';
import { errMessage } from '../lib/errors';
import { haptica } from '../lib/haptica';
import { useTheme } from '../theme';
import { Button, Esqueleto, GlassModal, ScreenHeader, SectionHeader, Text, useFolgaDoTopo } from '../components/ui';
import { estourarNoToque, fogos } from '../components/Estouros';
import { useAbaAtiva, useAoReativar } from '../components/AbaViva';
import TarefasScreen from './TarefasScreen';
import PlanoScreen from './PlanoScreen';
import AvisoPcNovo from '../components/AvisoPcNovo';
import { criarPlanoAMao, usePlanosLocais } from '../lib/planoLocal';
import { carregarHojeOffline, copiaDoHoje, mudarHoje, sincronizarHoje, useHoje } from '../lib/hojeOffline';
import SincroniaDoHoje from '../components/SincroniaDoHoje';
import { linhaDoTotal, MODELOS, ROTULO_MODELO } from '../lib/planos';
import type { ModeloPlano } from '../lib/rpc';
import { atrasada, quandoTarefa } from '../lib/tarefasUi';
import { useAcademia } from '../lib/academiaLocal';
import { ehHoje, iconeDoNotado, prazosDoDia, TIPOS_DE_PLANO } from '../lib/hojeNova';
import { botaoDoDia, estadoDoBloco, montarDia, sobrouHoje, type BlocoDoDia, type ParaMontar } from '../lib/meuDia';
import { Desenho } from '../components/Desenho';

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

export default function HojeScreen({ pairing, pedidoTarefas = 0, pedidoPlano, onResponder, onAbrirRotinas, onPedir, onAbrirPlayer, onAbrirClima, onAbrirEstudo, onAbrirAcademia }: {
  pairing: Pairing; pedidoTarefas?: number; pedidoPlano?: { id: string; n: number } | null; onResponder?: (pergunta: string) => void; onAbrirRotinas?: () => void; onPedir?: (texto: string) => void;
  /** 02/12: a linha do topo abre o player de música e a página de clima. */
  onAbrirPlayer?: () => void; onAbrirClima?: () => void;
  /** 20/12: tocar num bloco do estudo do dia leva à aba Estudo. */
  onAbrirEstudo?: () => void;
  /** 21/12: a Academia em tela cheia (App.tsx). */
  onAbrirAcademia?: () => void;
}) {
  const { palette, tokens } = useTheme();
  const { ativo } = useAcademia();
  const folgaDaBarra = useFolgaDaBarra();
  const folgaTopo = useFolgaDoTopo();
  const aoRolar = useRolagemDaBarra();
  const { width: largura, height: altura } = useWindowDimensions();
  // 16/12: o Hoje mora numa cópia no celular (aparece sem internet) e as mudanças vão por uma fila.
  const hoje$ = useHoje();
  const painel: PainelHoje | null = hoje$.copia.painel;
  const planos: Plano[] | null = hoje$.copia.planos;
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
  const { musica, lerDoPc, tocarOuPausar } = useMusicaAgora(pairing);
  useEffect(() => { if (pedidoTarefas) setTarefasAbertas(true); }, [pedidoTarefas]);
  // 15/12: "Abrir" no cartão do chat — o plano pode ter acabado de nascer, então lê de novo do PC.
  useEffect(() => {
    if (!pedidoPlano) return;
    const local = locais.find((x) => x.id === pedidoPlano.id);
    if (local) { setPlanoAberto(local); return; }
    const ja = copiaDoHoje().planos?.find((x) => x.id === pedidoPlano.id);
    if (ja) { setPlanoAberto(ja); return; }
    void sincronizarHoje(pairing).then(() => {
      const p = copiaDoHoje().planos?.find((x) => x.id === pedidoPlano.id);
      if (p) setPlanoAberto(p);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoPlano]);

  const [versaoEscola, setVersaoEscola] = useState(0);
  const carregar = useCallback(async () => {
    setVersaoEscola((v) => v + 1);
    await carregarHojeOffline();
    void climaDoAparelho().then((c) => { if (c) setClima((x) => x ?? c); });
    // A fila sobe primeiro e depois relê tudo; sem o PC a cópia continua na tela.
    const [ok, no] = await Promise.allSettled([
      sincronizarHoje(pairing),
      callRpc(pairing, 'presenca.agora', {}, { timeoutMs: 15000 }),
    ]);
    setErro(ok.status === 'fulfilled' && ok.value ? null : 'sem conexão');
    if (no.status === 'fulfilled') setNotados(no.value.notados);
    void lerClima(pairing).catch(climaDoAparelho).then((c) => { if (c) setClima(c); });
    void lerDoPc();
  }, [pairing, lerDoPc]);

  useEffect(() => aoMudarClima(setClima), []);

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
    if (!h.feitoHoje) {
      void haptica.sucesso();
      estourarNoToque();
      const outros = (painel?.habitos ?? []).filter((x) => x.valeHoje && x.id !== h.id);
      if (outros.length && outros.every((x) => x.feitoHoje)) setTimeout(() => fogos(largura, altura), 250);
    }
    try { await mudarHoje(pairing, 'habitos.marcar', { id: h.id, feito: !h.feitoHoje }); }
    catch (e) { avisar(erroDe('marcar', errMessage(e))); }
  }

  async function concluir(t: Tarefa) {
    void haptica.sucesso();
    estourarNoToque();
    try { await mudarHoje(pairing, 'tarefas.concluir', { id: t.id }); }
    catch (e) { avisar(erroDe('concluir', errMessage(e))); }
  }

  // 20/12 (Fase 3): prazo da ETEC e bloco do estudo marcados aqui, com ou sem internet.
  async function marcarEtec(plano: string, item: string, feito: boolean) {
    if (feito) { void haptica.sucesso(); estourarNoToque(); } else void haptica.medio();
    try { await mudarHoje(pairing, 'planos.marcar', { plano, item, feito }); }
    catch (e) { avisar(erroDe('marcar', errMessage(e))); }
  }
  async function marcarBloco(bloco: string, feito: boolean) {
    if (feito) { void haptica.sucesso(); estourarNoToque(); } else void haptica.medio();
    try { await mudarHoje(pairing, 'estudo.marcar', { bloco, feito }); }
    catch (e) { avisar(erroDe('marcar', errMessage(e))); }
  }

  async function marcarTreino(id: string, feito: boolean) {
    if (feito) { void haptica.sucesso(); estourarNoToque(); } else void haptica.medio();
    try { await mudarHoje(pairing, 'treinos.marcar', { id, feito }); }
    catch (e) { avisar(erroDe('marcar', errMessage(e))); }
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

  // 26/12: "Montar meu dia" põe hora em cada coisa de hoje; "Fechar o dia" leva o que ficou para amanhã.
  async function guardarDia(blocos: BlocoDoDia[]) {
    try { await mudarHoje(pairing, 'hoje.guardarDia', { blocos }); }
    catch (e) { avisar(erroDe('guardar o dia', errMessage(e))); }
  }
  async function fecharODia(ts: Tarefa[]) {
    haptica.sucesso();
    try { await Promise.all([...ts.map((t) => mudarHoje(pairing, 'tarefas.adiar', { id: t.id, para: 'amanha' })), guardarDia([])]); }
    catch (e) { avisar(erroDe('levar tudo para amanhã', errMessage(e))); }
  }
  function marcarDoDia(b: BlocoDoDia, id: string, feito: boolean) {
    if (b.tipo === 'escola') { if (planoEtec) void marcarEtec(planoEtec.id, id, feito); }
    else if (b.tipo === 'estudo') void marcarBloco(id, feito);
    else if (b.tipo === 'treino') void marcarTreino(id, feito);
    else if (feito) { const t = painel?.tarefas?.find((x) => x.id === id); if (t) void concluir(t); }
    else mudarHoje(pairing, 'tarefas.reabrir', { id }).catch((e) => avisar(erroDe('reabrir', errMessage(e))));
  }

  const planoEtec = painel?.paraHoje?.etec ? planos?.find((p) => p.id === painel.paraHoje!.etec!.plano) : undefined;
  const doDia: ParaMontar = {
    tarefas: painel?.tarefas ?? [], escola: (planoEtec ? prazosDoDia(planoEtec.itens) : []).map((i) => ({ item: i.id, titulo: i.titulo, prazo: i.prazo!, feito: i.feito })),
    estudo: painel?.paraHoje?.estudo ?? [], treino: painel?.paraHoje?.treino ?? null, jogo: painel?.paraHoje?.jogo ?? null,
  };
  const montado = painel?.meuDia && ehHoje(new Date(`${painel.meuDia.dia}T12:00`).getTime()) ? painel.meuDia.blocos : [];
  const noDia = new Set(montado.map((b) => b.ref));
  const botao = botaoDoDia(doDia, montado.length > 0), sobrou = sobrouHoje(doDia.tarefas);
  const hoje = (painel?.tarefas ?? []).filter((t) => !t.feita && t.prazo && (ehHoje(t.prazo) || atrasada(t)) && !noDia.has(`tarefa:${t.id}`));
  const habitos = (painel?.habitos ?? []).filter((h) => h.valeHoje);
  const semPrazo = (painel?.tarefas ?? []).filter((t) => !t.feita && !t.prazo).length;
  const prazosEtec = planoEtec ? prazosDoDia(planoEtec.itens).filter((i) => !noDia.has(`escola:${i.id}`)) : [];
  const blocosEstudo = doDia.estudo.filter((b) => !noDia.has(`estudo:${b.id}`));
  const treinoDia = painel?.paraHoje?.treino ?? null;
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
        {!painel && !erro && <View accessibilityLabel="Carregando o Hoje" style={{ gap: 28, paddingTop: 8 }}><Esqueleto linhas={2} /><Esqueleto linhas={4} /><Esqueleto linhas={3} /></View>}
        {/* 13/12: PC fora não é erro vermelho — o Hoje mora no PC e volta com ele. */}
        {erro && !painel && !listaPlanos?.length && (
          <View style={{ alignItems: 'center', gap: 8, marginTop: 48, paddingHorizontal: 24 }}>
            <Icone name="sun" size={22} color={palette.textMuted} />
            <Text variant="label">O Hoje mora no PC</Text>
            <Text variant="caption" color={palette.textMuted} style={{ textAlign: 'center' }}>
              Ainda não há uma cópia do Hoje neste celular. Ela fica guardada na primeira vez que o PC responder; depois o Hoje abre mesmo sem internet.
            </Text>
          </View>
        )}
        <SincroniaDoHoje pairing={pairing} />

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
        {/* 22/12: a Academia toda num bloco, na largura da linha de cima (também sem a cópia do Hoje, se há treino rodando). */}
        {(painel || ativo) && <CartaoAcademia pairing={pairing} treino={treinoDia} onAbrir={() => onAbrirAcademia?.()} onMarcar={(id, feito) => void marcarTreino(id, feito)} />}

        {/* O que a Ely notou */}
        {notados.length > 0 && (
          <View style={{ gap: 8 }}>
            <SectionHeader titulo="A Ely notou" />
            {notados.map((n) => (
              <Animated.View key={n.id} layout={LinearTransition} entering={FadeIn} exiting={FadeOut}
                style={[styles.notado, { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.lg }]}>
                <View style={[styles.icone, { backgroundColor: palette.primarySoft }]}>
                  <Icone name={iconeDoNotado(n.tipo)} size={16} color={palette.primary} />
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
                  <Icone name="x" size={16} color={palette.textMuted} />
                </Pressable>
              </Animated.View>
            ))}
          </View>
        )}

        {/* Hoje */}
        {painel && (
          <View style={{ gap: 8 }}>
            <SectionHeader titulo="Para hoje" acao={montado.length ? { rotulo: 'Desfazer', onPress: () => void guardarDia([]) } : undefined} />
            {montado.length === 0 && hoje.length === 0 && habitos.length === 0 && painel.timers.length === 0 && prazosEtec.length === 0 && blocosEstudo.length === 0 && (
              <Text variant="body" color={palette.textMuted}>Nada marcado para hoje.</Text>
            )}
            {painel.timers.map((t) => (
              <View key={t.id} style={styles.linha}>
                <Icone name="clock" size={15} color={palette.primary} />
                <Text variant="body">{t.nome} · termina {new Date(t.fimEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</Text>
              </View>
            ))}
            {montado.map((b) => {
              const e = estadoDoBloco(b, doDia);
              return e && (
                <Animated.View key={b.ref} layout={LinearTransition} style={styles.tarefa}>
                  <Text variant="label" color={palette.textMuted} style={styles.hora}>{b.hora}</Text>
                  {b.tipo === 'jogo' ? <View style={styles.semCheck}><Icone name="gamepad" size={20} color={palette.primary} /></View> : (
                    <Pressable onPress={() => marcarDoDia(b, e.id, !e.feito)} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: e.feito }} accessibilityLabel={b.titulo}
                      style={[styles.check, { borderColor: e.feito ? palette.primary : palette.textMuted, backgroundColor: e.feito ? palette.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }]}>
                      {e.feito && <Icone name="check" size={14} color={palette.onPrimary} />}
                    </Pressable>
                  )}
                  <Text variant="body" color={e.feito ? palette.textMuted : palette.text} style={[{ flex: 1 }, e.feito && { textDecorationLine: 'line-through' }]}>{b.titulo}</Text>
                </Animated.View>
              );
            })}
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
            {prazosEtec.length > 0 && <Text variant="label" color={palette.textMuted} style={styles.sub}>ETEC</Text>}
            {planoEtec && prazosEtec.map((i) => {
              const atras = !i.feito && i.prazo! < Date.now();
              return (
                <Animated.View key={i.id} layout={LinearTransition} style={styles.tarefa}>
                  <Pressable onPress={() => void marcarEtec(planoEtec.id, i.id, !i.feito)} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: i.feito }} accessibilityLabel={i.titulo}
                    style={[styles.check, { borderColor: i.feito ? palette.primary : atras ? palette.error : palette.textMuted, backgroundColor: i.feito ? palette.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }]}>
                    {i.feito && <Icone name="check" size={14} color={palette.onPrimary} />}
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Text variant="body" color={i.feito ? palette.textMuted : palette.text} style={i.feito ? { textDecorationLine: 'line-through' } : undefined}>{i.titulo}</Text>
                    <Text variant="caption" color={atras ? palette.error : palette.textMuted}>{i.secao ? `${i.secao} · ` : ''}{atras ? 'atrasada · ' : ''}{quandoTarefa(i.prazo!)}</Text>
                  </View>
                </Animated.View>
              );
            })}
            {blocosEstudo.length > 0 && <Text variant="label" color={palette.textMuted} style={styles.sub}>Estudo</Text>}
            {blocosEstudo.map((b) => (
              <Animated.View key={b.id} layout={LinearTransition} style={styles.tarefa}>
                <Pressable onPress={() => void marcarBloco(b.id, !b.feito)} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: b.feito }} accessibilityLabel={b.titulo}
                  style={[styles.check, { borderColor: b.feito ? palette.primary : palette.textMuted, backgroundColor: b.feito ? palette.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }]}>
                  {b.feito && <Icone name="check" size={14} color={palette.onPrimary} />}
                </Pressable>
                <Pressable onPress={() => onAbrirEstudo?.()} hitSlop={{ top: 11, bottom: 11 }} style={{ flex: 1 }} accessibilityRole="button" accessibilityHint="Abre a aba Estudo">
                  <Text variant="body" color={b.feito ? palette.textMuted : palette.text} style={b.feito ? { textDecorationLine: 'line-through' } : undefined}>{b.titulo}</Text>
                </Pressable>
              </Animated.View>
            ))}
            {habitos.length > 0 && (
              <View style={[styles.linha, { flexWrap: 'wrap', gap: 8, paddingTop: 4 }]}>
                {habitos.map((h) => (
                  <Pressable key={h.id} onPress={() => void marcarHabito(h)} accessibilityRole="checkbox" accessibilityState={{ checked: h.feitoHoje }}
                    style={[styles.habito, { borderColor: h.feitoHoje ? palette.primary : palette.border, backgroundColor: h.feitoHoje ? palette.primarySoft : 'transparent' }]}>
                    {h.icone && !/^[a-z0-9-]+$/i.test(h.icone) ? <Desenho emoji={h.icone} lado={22} /> : null}
                    <Text variant="label" color={h.feitoHoje ? palette.primary : palette.text}>{h.nome}</Text>
                    {h.sequencia > 1 ? <><Desenho emoji="🔥" lado={18} /><Text variant="label" color={h.feitoHoje ? palette.primary : palette.text}>{h.sequencia}</Text></> : null}
                  </Pressable>
                ))}
              </View>
            )}
            {botao && (
              <Button size="g" icone={botao === 'fechar' ? 'moon' : 'calendar'} style={{ marginTop: 8 }}
                title={botao === 'montar' ? 'Montar meu dia' : `Fechar o dia · ${sobrou.length} para amanhã`}
                onPress={() => void (botao === 'montar' ? guardarDia(montarDia(doDia)) : fecharODia(sobrou))} />
            )}
          </View>
        )}

        {/* Planos */}
        {listaPlanos && (
          <View style={{ gap: 8 }}>
            <SectionHeader titulo="Planos" acao={{ rotulo: '+ Novo plano', onPress: () => setCriando(true) }} />
            {listaPlanos.length === 0 && (
              <Text variant="body" color={palette.textMuted}>Diga à Ely o que você quer fazer, como "comprar o material de matemática", e ela monta aqui.</Text>
            )}
            {listaPlanos.map((p) => {
              const feitos = p.itens.filter((i) => i.feito).length;
              const prox = p.itens.find((i) => !i.feito);
              const fr = p.itens.length ? feitos / p.itens.length : 0;
              const total = linhaDoTotal(p);
              return (
                <Pressable key={p.id} onPress={() => setPlanoAberto(p)} accessibilityRole="button"
                  style={({ pressed }) => [styles.plano, { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.lg, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
                  <Desenho emoji={p.emoji} lado={42} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.linha}>
                      <Text variant="subheading" numberOfLines={2} style={{ flex: 1 }}>{p.titulo}</Text>
                      <Text variant="caption" color={palette.textMuted}>{p.itens.length ? `${feitos}/${p.itens.length}` : ''}</Text>
                    </View>
                    <View style={[styles.trilho, { backgroundColor: palette.border }]}>
                      <View style={[styles.barra, { width: `${Math.round(fr * 100)}%`, backgroundColor: palette.primary }]} />
                    </View>
                    <Text variant="caption" color={palette.textMuted} numberOfLines={1}>
                      {p.pendente ? 'Fichas a caminho…' : prox ? `Próximo: ${prox.titulo}` : 'Completo'}{p.lembrete ? ` · às ${p.lembrete.hora}` : ''}
                    </Text>
                    {total ? <Text variant="caption" color={palette.primary} numberOfLines={1}>{total}</Text> : null}
                    {p.local ? <Text variant="caption" color={palette.textMuted} numberOfLines={1}>☁︎ Sobe quando o PC voltar</Text> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        <CartaoEscola pairing={pairing} versao={versaoEscola} aoAtualizar={() => void sincronizarHoje(pairing)} />

        {painel && (
          <View style={[styles.linha, { flexWrap: 'wrap', gap: 10, justifyContent: 'center', paddingTop: 4 }]}>
            <Rodape icone="check-square" rotulo={`Todas as tarefas${semPrazo ? ` (${semPrazo} sem data)` : ''}`} onPress={() => setTarefasAbertas(true)} />
            {onAbrirRotinas && <Rodape icone="repeat" rotulo="Automações" onPress={onAbrirRotinas} />}
            {!treinoDia && <Rodape icone="activity" rotulo="Academia" onPress={() => onAbrirAcademia?.()} />}
            {fimDeSemana && <Rodape icone="calendar" rotulo="Sua semana" onPress={() => { void callRpc(pairing, 'hoje.revisao').then(setRevisao).catch((e) => avisar(erroDe('abrir a semana', errMessage(e)))); }} />}
          </View>
        )}
      </ScrollView>

      <GlassModal title="Novo plano" visible={criando} onClose={() => setCriando(false)}>
        {criando && <NovoPlano pairing={pairing} aoCriarLocal={(p) => { setCriando(false); setPlanoAberto(p); }} aoCriar={(ps, msg) => { setCriando(false); void sincronizarHoje(pairing); const novo = ps[0]; if (novo) setPlanoAberto(novo); if (msg) Alert.alert('Pronto', msg); }} />}
      </GlassModal>
      <GlassModal title="Sua semana" visible={revisao !== null} onClose={() => setRevisao(null)}>
        {revisao && <Text variant="body" style={{ lineHeight: 22 }}>{revisao.texto}</Text>}
      </GlassModal>
      {tarefasAbertas && <TarefasScreen pairing={pairing} onClose={() => { setTarefasAbertas(false); void carregar(); }} onMudou={() => { /* recarrega ao fechar */ }} />}
      {planoAberto && (
        <PlanoScreen pairing={pairing} plano={planoAberto} onClose={() => { setPlanoAberto(null); void carregar(); }}
          onMudou={() => { /* a cópia do Hoje já mudou pela fila */ }}
          onPedir={(t) => { setPlanoAberto(null); onPedir?.(t); }} />
      )}
    </View>
  );

  function Rodape({ icone, rotulo, onPress }: { icone: NomeDeIcone; rotulo: string; onPress: () => void }) {
    return (
      <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" style={[styles.rodape, { borderColor: palette.border }]}>
        <Icone name={icone} size={14} color={palette.textMuted} />
        <Text variant="caption" color={palette.textMuted}>{rotulo}</Text>
      </Pressable>
    );
  }
}

function NovoPlano({ pairing, aoCriar, aoCriarLocal }: { pairing: Pairing; aoCriar: (planos: Plano[], mensagem: string) => void; aoCriarLocal: (p: Plano) => void }) {
  const { palette, tokens } = useTheme();
  const [pedido, setPedido] = useState('');
  // 16/12: sem internet a Ely não monta — escrevendo à mão (um item por linha) o plano fica no celular e sobe depois.
  const [aMao, setAMao] = useState(false);
  const [titulo, setTitulo] = useState('');
  function criarAMao() {
    const p = criarPlanoAMao(titulo, pedido, modelo);
    if (!p) { avisar('Escreva os itens, um por linha.'); return; }
    void haptica.sucesso();
    aoCriarLocal(p);
  }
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
    } catch (e) {
      setMontando(false);
      // Sem conexão: oferece escrever à mão em vez de só falhar.
      Alert.alert('Não consegui falar com o PC', `${errMessage(e)}\n\nQuer escrever o plano você mesmo? Fica no celular e sobe quando o PC voltar.`, [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Escrever eu mesmo', onPress: () => { setAMao(true); setTitulo(''); } },
      ]);
    }
  }
  return (
    <View style={{ gap: tokens.spacing.md }}>
      {aMao && (
        <TextInput value={titulo} onChangeText={setTitulo} placeholder="Nome do plano (ex.: Xbox)" placeholderTextColor={palette.textMuted}
          style={[styles.campo, { color: palette.text, borderColor: palette.border, borderRadius: tokens.radii.md }]} />
      )}
      <TextInput value={pedido} onChangeText={setPedido} multiline placeholder={aMao ? 'Um item por linha:\nbaixar o tema\npendrive R$ 30\nlimpeza R$ 100' : 'O que você quer? "ver os filmes do Tim Burton, já vi o Edward"'} placeholderTextColor={palette.textMuted}
        style={[styles.campo, { color: palette.text, borderColor: palette.border, borderRadius: tokens.radii.md, minHeight: 80, textAlignVertical: 'top' }]} />
      <Pressable onPress={() => setAMao((v) => !v)} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-start' }}>
        <Text variant="caption" color={palette.primary}>{aMao ? 'Deixar a Ely montar' : 'Escrever eu mesmo (funciona sem internet)'}</Text>
      </Pressable>
      {!aMao && <View style={[styles.linha, { flexWrap: 'wrap', gap: 6 }]}>
        {TIPOS_DE_PLANO.map((t) => {
          const on = t.id === tipo;
          return (
            <Pressable key={t.id} onPress={() => setTipo(t.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[styles.habito, { borderColor: on ? palette.primary : palette.border, backgroundColor: on ? palette.primarySoft : 'transparent' }]}>
              <Desenho emoji={t.emoji} lado={22} />
              <Text variant="label" color={on ? palette.primary : palette.text}>{t.rotulo}</Text>
            </Pressable>
          );
        })}
      </View>}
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
      {!aMao && <TextInput value={hora} onChangeText={(t) => setHora(t.replace(/[^\d:]/g, '').slice(0, 5))} keyboardType="numbers-and-punctuation" placeholder="Lembrete todo dia às… (opcional, ex.: 19:00)" placeholderTextColor={palette.textMuted}
        style={[styles.campo, { color: palette.text, borderColor: palette.border, borderRadius: tokens.radii.md }]} />}
      {aMao ? <Button title="Criar" onPress={criarAMao} /> : montando ? (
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
  hora: { width: 46, fontVariant: ['tabular-nums'] },
  semCheck: { width: 26, alignItems: 'center' },
  // 21/12: subgrupo do "Para hoje" — abaixo do título da seção (overline), sem competir com ele.
  sub: { paddingTop: 6 },
  habito: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, minHeight: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  plano: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  trilho: { height: 4, borderRadius: 2, overflow: 'hidden' },
  barra: { height: 4, borderRadius: 2 },
  rodape: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth },
  campo: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
});
