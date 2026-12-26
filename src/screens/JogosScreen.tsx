import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Topo } from '../components/jogos/Topo';
import { ComLume, FichaDoLume, LumeAgora, LumeParou } from '../components/jogos/ComLume';
import { FichaDoJogo, MeusJogos, SemJogos } from '../components/jogos/MeusJogos';
import { FolhaDoAlvo, Ofertas } from '../components/jogos/Ofertas';
import { Cartao, Companheira, Situacao } from '../components/jogos/pecas';
import { Esqueleto, IconButton, Snackbar, Text, useDesfazer } from '../components/ui';
import { abrirLinkSeguro } from '../lib/abrirLink';
import { errMessage } from '../lib/errors';
import { useEstadoPc } from '../lib/estadoPc';
import { atualizarJogos, atualizarOfertas, carregarJogos, confirmarAchado, marcarJogo, mudarDesejo, useJogos } from '../lib/jogos';
import { horaDaCopia, oDoTopo } from '../lib/jogosTexto';
import { ModoMesa } from './ModoMesa';
import { abrirLume, pararLume, pedirAoLume, useAjusteDoLume, useEstadoDoLume } from '../lib/lume';
import type { Pairing } from '../lib/pairing';
import { callRpc, RpcHttpError, type Desejo, type JogoDoLume, type JogoNaTela } from '../lib/rpc';
import { SEM_PC } from '../lib/textos';
import { useTheme } from '../theme';

type Props = { pairing: Pairing; visible: boolean; /** Abrir já em "Jogar com o Lume". */ noLume?: boolean; onClose: () => void };

/**
 * 25/12 — Jogos em tela cheia, o mesmo conteúdo da aba do PC: o topo com um botão, os meus jogos,
 * jogar com o Lume e as ofertas. Jogar abre no computador; sem ele, fica a última cópia.
 */
export function JogosScreen({ visible, onClose, ...p }: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider><Dentro {...p} onClose={onClose} /></SafeAreaProvider>
    </Modal>
  );
}

function Dentro({ pairing, noLume, onClose }: Omit<Props, 'visible'>) {
  const { palette } = useTheme(), insets = useSafeAreaInsets(), e = useJogos(), toast = useDesfazer();
  const pcSumiu = useEstadoPc().online === false, situacao = e.pc === 'procurando' && pcSumiu ? 'fora' : e.pc, ligado = situacao === 'ligado';
  const [ficha, setFicha] = useState<string | null>(null), [noFicha, setNoFicha] = useState<JogoDoLume | null>(null), [alvo, setAlvo] = useState<Desejo | null>(null), [puxando, setPuxando] = useState(false);
  const [mesa, setMesa] = useState(false);
  const rolo = useRef<ScrollView>(null), jaRolou = useRef(!noLume);
  const { ligado: comLume } = useAjusteDoLume(), lume = useEstadoDoLume(pairing, ligado), jogando = ligado && !!lume?.trabalhando;
  const [meuPedido, setMeuPedido] = useState(''), parou = !jogando && meuPedido && lume?.pedido === meuPedido && lume.fim && lume.fim.fim !== 'feito' ? lume.fim.texto : '';

  const atualizar = useCallback(() => atualizarJogos(pairing), [pairing]);
  useEffect(() => {
    void carregarJogos().then(() => { void atualizar(); void atualizarOfertas(); });
    // Na primeira vez o PC ainda está olhando as pastas.
    const logo = setTimeout(atualizar, 5000), sempre = setInterval(atualizar, 30_000);
    return () => { clearTimeout(logo); clearInterval(sempre); };
  }, [atualizar]);
  // O Lume terminou: o placar é outro.
  useEffect(() => { if (!jogando && e.pc === 'ligado') void atualizar(); }, [jogando]); // eslint-disable-line react-hooks/exhaustive-deps

  const semPc = situacao === 'fora' ? 'O PC está fora do ar. Dá para jogar quando ele voltar.' : situacao === 'antigo' ? 'Atualize o ELYSIUM do PC para jogar por aqui.' : null;
  const topo = oDoTopo(e.meus, e.ofertas.gratis, ligado), noTopo = topo && topo.tipo !== 'gratis' ? topo.jogo.id : undefined;
  const fazer = async (f: () => Promise<string | void>) => {
    try { const t = await f(); if (t) toast.mostrar(t); } catch (x) { setFicha(null); toast.mostrar(x instanceof RpcHttpError ? errMessage(x) : SEM_PC); }
  };
  const jogar = (id: string) => fazer(async () => { setFicha(null); const r = await callRpc(pairing, 'jogos.abrir', { id }, { timeoutMs: 15_000 }); setTimeout(atualizar, 15_000); return `Abrindo ${r.nome} no computador.`; });
  const marcar = (j: JogoNaTela, muda: { favorito?: boolean; escondido?: boolean }) => fazer(async () => {
    await marcarJogo(pairing, j.id, muda);
    if (muda.escondido === undefined) return;
    setFicha(null);
    if (muda.escondido) toast.mostrar('Saiu da lista. O jogo continua instalado.', () => void marcar(j, { escondido: false }));
  });
  const desejar = (d: Desejo, por: boolean) => {
    void mudarDesejo(pairing, d.appid, por ? d : null);
    if (por) toast.mostrar(`${d.nome} entrou na sua lista. Aviso quando baixar.`); else toast.mostrar('Saiu da sua lista.', () => void mudarDesejo(pairing, d.appid, d));
  };
  const puxar = async () => { setPuxando(true); await Promise.all([atualizar(), atualizarOfertas(true)]); setPuxando(false); };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: palette.background }}>
      <View style={[styles.cabeca, { paddingTop: insets.top + 6 }]}>
        <IconButton icone="chevron-down" rotulo="Fechar Jogos" onPress={onClose} tamanho={24} />
        <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }}>Jogos</Text>
      </View>
      <ScrollView ref={rolo} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.corpo, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={<RefreshControl refreshing={puxando} onRefresh={() => void puxar()} tintColor={palette.primary} colors={[palette.primary]} progressBackgroundColor={palette.surface} />}>
        {semPc && e.meus ? <Situacao icone="monitor" titulo={situacao === 'fora' ? 'Sem o PC agora' : 'O PC precisa de atualização'} texto={`Esta é a lista de ${horaDaCopia(e.em)}.`} /> : null}
        {!e.pronto || (!e.meus && situacao === 'procurando') ? <Cartao style={{ paddingVertical: 34 }}><Esqueleto linhas={4} /></Cartao>
          : topo ? <Topo pairing={pairing} topo={topo} jogando={e.meus?.jogando ?? null} ligado={ligado} semPc={semPc} onJogar={(id) => void jogar(id)} onFicha={setFicha} onPegar={abrirLinkSeguro} /> : null}
        {ligado && e.meus?.jogando ? (
          <Companheira onSom={() => setMesa(true)} onTela={() => { onClose(); abrirLume('tela'); }}
            onAvisar={() => void fazer(async () => { await pedirAoLume(pairing, 'Me avisa quando a partida for encontrada'); return 'Estou de olho. Aviso aqui quando achar a partida.'; })}
            onPausa={() => void fazer(async () => { await callRpc(pairing, 'timers.start', { minutos: 60, nome: 'Pausa do jogo' }, { timeoutMs: 8000 }); return 'Aviso em 1 hora para dar uma pausa.'; })} />
        ) : null}
        {e.pronto && !e.meus?.jogos.length && situacao !== 'procurando' ? <Cartao><SemJogos conhece={!!e.meus} onDenovo={() => void atualizar()} /></Cartao> : null}
        {e.meus?.jogos.length ? <MeusJogos pairing={pairing} e={e} ligado={ligado} topo={noTopo} onFicha={setFicha} onAchado={(id, sim) => void fazer(() => confirmarAchado(pairing, id, sim))} /> : null}
        <View style={{ gap: 14 }} onLayout={(v) => { if (!jaRolou.current && e.pronto) { jaRolou.current = true; rolo.current?.scrollTo({ y: v.nativeEvent.layout.y - 12, animated: false }); } }}>
          {jogando && lume ? <LumeAgora lume={lume} onParar={() => void fazer(async () => { await pararLume(pairing); })} onVer={() => { onClose(); abrirLume(lume.confirma || lume.pergunta ? 'painel' : 'tela'); }} /> : parou ? <LumeParou texto={parou} onFechar={() => setMeuPedido('')} /> : null}
          <ComLume placares={e.placares} onAbrir={setNoFicha} />
        </View>
        <Ofertas e={e} noTopo={topo?.tipo === 'gratis' ? topo.jogo.nome : undefined} onAbrir={abrirLinkSeguro} onDesejo={desejar} onAlvo={setAlvo} />
      </ScrollView>

      <FichaDoJogo pairing={pairing} jogo={e.meus?.jogos.find((j) => j.id === ficha) ?? null} contaDesde={e.meus?.contaDesde ?? null} ligado={ligado} semPc={semPc} onFechar={() => setFicha(null)} onJogar={(id) => void jogar(id)} onMarcar={(j, muda) => void marcar(j, muda)} />
      <FichaDoLume jogo={noFicha} placares={e.placares} semPc={semPc} onFechar={() => setNoFicha(null)} onPedir={(p) => void fazer(async () => { setNoFicha(null); setMeuPedido((await callRpc(pairing, 'jogos.jogarComLume', p)).pedido); return 'O Lume vai começar no computador.'; })} />
      <FolhaDoAlvo desejo={alvo} onFechar={() => setAlvo(null)} onGuardar={(d) => { setAlvo(null); void mudarDesejo(pairing, d.appid, d); }} />
      <ModoMesa pairing={pairing} visivel={mesa} origem={null} aoFechar={() => setMesa(false)} />
      <Snackbar estado={toast} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingBottom: 6 },
  corpo: { paddingHorizontal: 16, paddingTop: 6, gap: 26 },
});
