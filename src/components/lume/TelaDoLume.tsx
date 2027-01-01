import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboard } from '../../lib/useKeyboard';
import type { PeleDoLume } from '../../lib/lumeRegras';
import type { Pairing } from '../../lib/pairing';
import { QuadroDaPrevia } from '../pc/QuadroDaPrevia';
import { usePrevia } from '../pc/usePrevia';
import { Text } from '../ui';
import { AjustesDoLume } from './AjustesDoLume';
import { BotoesDoPc } from './BotoesDoPc';
import { LumeNosApps } from './LumeNosApps';
import { BotaoAoVivo, Controles, OlhoDoLume, Redondo } from './Controles';
import { Ceu, Selo } from './pecas';
import type { ConversaDoLume } from './useConversaDoLume';

type Props = { pairing: Pairing; c: ConversaDoLume; pele: PeleDoLume; onRecolher: () => void; onFechar: () => void };

/** O Lume em tela cheia: a tela do PC ao vivo (com o cursor dele), a conversa, os passos e Parar. */
export function TelaDoLume(p: Props) {
  return (
    <Modal visible animationType="slide" onRequestClose={p.onRecolher} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider><Dentro {...p} /></SafeAreaProvider>
    </Modal>
  );
}

function Dentro({ pairing, c, pele, onRecolher, onFechar }: Props) {
  const insets = useSafeAreaInsets();
  const [ajustes, setAjustes] = useState(false);
  const previa = usePrevia(pairing, !ajustes, () => {});
  const teclado = useKeyboard().visible;
  const rolo = useRef<ScrollView>(null);
  const passos = c.estado?.trabalhando || c.estado?.fim ? c.estado.passos : [];
  useEffect(() => { rolo.current?.scrollToEnd({ animated: true }); }, [passos.length, c.falas.length]);
  // Trabalhando, a prévia não dorme: é para acompanhar.
  useEffect(() => { if (c.trabalhando) previa.tocou(); }, [passos.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ flex: 1, backgroundColor: pele.ceu[0], paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }}>
      <Ceu pele={pele} />
      <View style={styles.topo}>
        <Redondo icone={ajustes ? 'chevron-left' : 'minimize-2'} rotulo={ajustes ? 'Voltar' : 'Voltar à cápsula'} pele={pele} tamanho={42} onPress={ajustes ? () => setAjustes(false) : onRecolher} />
        <Text variant="heading" color={pele.texto} style={{ flex: 1, textAlign: 'center' }}>{ajustes ? 'Ajustes do Lume' : 'Lume'}</Text>
        {ajustes ? null : <BotaoAoVivo c={c} pele={pele} tamanho={42} />}
        {ajustes ? <View style={{ width: 42 }} /> : <Redondo icone="settings" rotulo="Ajustes do Lume" pele={pele} tamanho={42} onPress={() => setAjustes(true)} />}
        {ajustes ? null : <Redondo icone="x" rotulo="Fechar" pele={pele} tamanho={42} onPress={onFechar} />}
      </View>
      {ajustes ? (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 26 }} keyboardShouldPersistTaps="handled"><LumeNosApps pele={pele} /><AjustesDoLume pairing={pairing} pele={pele} /></ScrollView>
      ) : (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingHorizontal: 14, gap: 12 }}>
          <View style={[styles.previa, { borderColor: pele.borda }]}><QuadroDaPrevia previa={previa} /></View>
          <ScrollView ref={rolo} style={{ flex: 1 }} contentContainerStyle={{ gap: 10, paddingVertical: 4 }} keyboardShouldPersistTaps="handled">
            {!c.trabalhando && !teclado ? <BotoesDoPc pairing={pairing} pele={pele} /> : null}
            {!c.falas.length && !passos.length && teclado ? (
              <View style={styles.vazio}>
                <Selo tamanho={64} pele={pele} />
                <Text color={pele.texto} style={{ textAlign: 'center', fontWeight: '600' }}>Peça e veja o cursor trabalhar no PC.</Text>
                <Text color={pele.fraco} style={{ textAlign: 'center' }}>"Abre o Chrome e pesquisa ônibus para o centro"</Text>
              </View>
            ) : null}
            {c.falas.map((f, i) => (
              <View key={i} style={[styles.fala, f.de === 'eu' ? { alignSelf: 'flex-end', backgroundColor: pele.campo } : { paddingHorizontal: 4 }]}>
                <Text color={pele.texto} selectable>{f.texto}</Text>
              </View>
            ))}
            {c.trabalhando ? passos.slice(-8).map((p, i, l) => (
              <View key={p.em + i} style={styles.passo}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === l.length - 1 ? pele.destaque : pele.borda }} />
                <Text variant="caption" color={i === l.length - 1 ? pele.texto : pele.fraco} style={{ flex: 1 }}>{p.texto}</Text>
              </View>
            )) : null}
          </ScrollView>
          {c.linha ? (
            <View style={styles.passo}><Selo tamanho={26} pele={pele} ativo /><Text color={pele.texto} style={{ flex: 1, fontWeight: '600' }} numberOfLines={2}>{c.linha}</Text></View>
          ) : null}
          <OlhoDoLume c={c} pele={pele} />
          <Controles c={c} pele={pele} />
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingBottom: 12 },
  previa: { borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  fala: { maxWidth: '88%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  passo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  vazio: { alignItems: 'center', gap: 12, paddingVertical: 28, paddingHorizontal: 20 },
});
