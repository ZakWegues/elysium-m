import { useEffect, useState } from 'react';
import { AppState, BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, FadeOut, ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { irPara } from '../../lib/irPara';
import { abrirLume, lerEstadoDoLume, useAjusteDoLume, usePedidoDeAbrir } from '../../lib/lume';
import type { Pairing } from '../../lib/pairing';
import { Text } from '../ui';
import { BotaoAoVivo, Controles, OlhoDoLume, Redondo } from './Controles';
import { Funcoes } from './Funcoes';
import { Ceu, Selo, usePeleDoLume } from './pecas';
import { TelaDoLume } from './TelaDoLume';
import { useConversaDoLume } from './useConversaDoLume';

/**
 * O Lume no celular (24/12). O botão mora no topo (`BotaoDoLume`); aqui ficam:
 *  - o painel, com as funções de um toque, a conversa e o microfone;
 *  - a faixa fina embaixo do topo, só enquanto ele trabalha, com o passo e o Parar;
 *  - a tela cheia, com a tela do PC ao vivo.
 */
export function LumeDoApp({ pairing, visivel }: { pairing: Pairing; visivel: boolean }) {
  const insets = useSafeAreaInsets();
  const pele = usePeleDoLume();
  const { ligado } = useAjusteDoLume();
  const [modo, setModo] = useState<'' | 'painel' | 'tela'>('');
  const [escrito, setEscrito] = useState<{ texto: string; n: number } | null>(null);
  const aberto = !!modo && visivel;
  const c = useConversaDoLume(pairing, aberto);
  const [teclado, setTeclado] = useState(0);

  const pedido = usePedidoDeAbrir();
  useEffect(() => {
    if (!pedido) return;
    if (!c.trabalhando) c.limpar();
    setEscrito(null); setModo(pedido.modo === 'tela' ? 'tela' : 'painel');
    if (pedido.modo === 'voz' && c.fase === 'parada' && !c.trabalhando) c.microfone();
  }, [pedido]); // eslint-disable-line react-hooks/exhaustive-deps

  // Uma olhada ao aparecer e ao voltar para o app: a faixa também mostra o que começou no PC.
  useEffect(() => {
    if (!visivel || !ligado) return;
    void lerEstadoDoLume(pairing);
    const s = AppState.addEventListener('change', (v) => { if (v === 'active') void lerEstadoDoLume(pairing); });
    return () => s.remove();
  }, [visivel, ligado, pairing]);

  const espera = c.estado?.confirma || c.estado?.pergunta || '';
  // Ele parou para perguntar: o painel abre, senão ninguém responde.
  useEffect(() => { if (c.trabalhando && espera) setModo((m) => m || 'painel'); }, [espera]); // eslint-disable-line react-hooks/exhaustive-deps

  const fechar = () => { Keyboard.dismiss(); setModo(''); };
  useEffect(() => {
    if (!aberto || modo === 'tela') return;
    const volta = BackHandler.addEventListener('hardwareBackPress', () => { fechar(); return true; });
    const sobe = Keyboard.addListener('keyboardDidShow', (e) => setTeclado(e.endCoordinates.height)), desce = Keyboard.addListener('keyboardDidHide', () => setTeclado(0));
    return () => { volta.remove(); sobe.remove(); desce.remove(); setTeclado(0); };
  }, [aberto, modo]);

  if (!visivel || !ligado) return null;
  if (modo === 'tela') return <TelaDoLume pairing={pairing} c={c} pele={pele} onRecolher={() => setModo('painel')} onFechar={fechar} />;
  if (!modo) {
    if (!c.trabalhando && !c.aoVivo) return null;
    return (
      <Animated.View entering={FadeInUp.duration(220).reduceMotion(ReduceMotion.System)} exiting={FadeOut.duration(140)} style={[styles.faixa, { top: insets.top + 56, borderColor: pele.borda }]}>
        <Ceu pele={pele} />
        <Pressable onPress={() => abrirLume('painel')} accessibilityRole="button" accessibilityLabel={`Lume: ${c.linha}. Toque para abrir`} style={styles.faixaTexto}>
          <Selo tamanho={32} pele={pele} ativo />
          <Text color={pele.texto} numberOfLines={2} style={{ flex: 1, fontWeight: '600', fontSize: 14 }}>{c.linha}</Text>
        </Pressable>
        <Redondo icone="square" rotulo={c.trabalhando ? 'Parar o Lume' : 'Desligar a conversa ao vivo'} pele={pele} parar tamanho={40} onPress={c.trabalhando ? c.parar : c.alternarAoVivo} />
      </Animated.View>
    );
  }
  const ultimaFala = c.falas[c.falas.length - 1];
  const livre = !c.trabalhando && !c.aoVivo && c.fase === 'parada';
  return (
    <>
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.veu}><Pressable accessibilityRole="button" style={{ flex: 1 }} onPress={fechar} accessibilityLabel="Fechar o Lume" /></Animated.View>
      <Animated.View entering={SlideInDown.duration(240).reduceMotion(ReduceMotion.System)} exiting={FadeOut.duration(120)}
        style={[styles.painel, { bottom: teclado ? teclado + 10 : insets.bottom + 92, borderColor: pele.borda }]}>
        <Ceu pele={pele} />
        <View style={styles.topo}>
          <Selo tamanho={38} pele={pele} ativo={!livre} />
          <Text variant="subheading" color={pele.texto} style={{ flex: 1 }}>Lume</Text>
          {c.trabalhando ? <Redondo icone="maximize-2" rotulo="Ver a tela do PC" pele={pele} tamanho={38} onPress={() => { Keyboard.dismiss(); setModo('tela'); }} /> : null}
          <BotaoAoVivo c={c} pele={pele} tamanho={38} />
          <Redondo icone="x" rotulo="Fechar" pele={pele} tamanho={38} onPress={fechar} />
        </View>
        {c.linha ? <Animated.View key={c.linha} entering={FadeIn.duration(140)}><Text color={pele.texto} numberOfLines={5} style={{ fontWeight: '600' }}>{c.linha}</Text></Animated.View> : null}
        {ultimaFala && !c.trabalhando ? (
          <ScrollView style={{ maxHeight: 130, flexGrow: 0 }} keyboardShouldPersistTaps="handled">
            <Text color={ultimaFala.de === 'eu' ? pele.fraco : pele.texto} selectable>{ultimaFala.texto}</Text>
          </ScrollView>
        ) : null}
        {livre && !teclado ? (
          <Funcoes pairing={pairing} pele={pele} pedir={(t) => { void c.mandar(t); }} onVerPc={() => setModo('tela')} onMostrar={() => setEscrito({ texto: 'Mostra como ', n: Date.now() })} onEscrever={(texto) => setEscrito({ texto, n: Date.now() })} vigias={c.estado?.vigias} onJogos={() => { fechar(); irPara('jogos/lume'); }} />
        ) : null}
        <OlhoDoLume c={c} pele={pele} />
        <Controles key={escrito?.n ?? 0} c={c} pele={pele} focar={!!escrito} inicio={escrito?.texto} />
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  veu: { ...StyleSheet.absoluteFill, zIndex: 40, backgroundColor: '#00000059' },
  faixa: { position: 'absolute', left: 16, right: 16, zIndex: 39, minHeight: 56, borderRadius: 28, borderWidth: 1, paddingLeft: 11, paddingRight: 7, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 10, overflow: 'hidden', elevation: 8 },
  faixaTexto: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  painel: { position: 'absolute', left: 12, right: 12, zIndex: 41, borderRadius: 28, borderWidth: 1, padding: 14, gap: 12, overflow: 'hidden', elevation: 14 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
