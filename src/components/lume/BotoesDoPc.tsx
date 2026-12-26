import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { haptica } from '../../lib/haptica';
import type { PeleDoLume } from '../../lib/lumeRegras';
import type { Pairing } from '../../lib/pairing';
import { callRpc, type BotaoDoPc, type TelaDoPc } from '../../lib/rpc';
import { Icone } from '../Icone';
import { Text } from '../ui';

type Props = { pairing: Pairing; pele: PeleDoLume; altura?: number; /** Clicou num campo: agora é escrever nele. */ onCampo?: () => void };

/** Os botões que estão na tela do PC, para tocar pelo nome (26/12). Não gasta IA e funciona até em menu de jogo. */
export function BotoesDoPc({ pairing, pele, altura, onCampo }: Props) {
  const [tela, setTela] = useState<TelaDoPc | null>(null);
  const [aviso, setAviso] = useState('');
  const [tocando, setTocando] = useState('');
  const vivo = useRef(true), vez = useRef(0);
  const ler = useCallback(async () => {
    const n = ++vez.current;
    try { const r = await callRpc(pairing, 'lume.tela', {}, { timeoutMs: 15000 }); if (vivo.current && n === vez.current) setTela(r); }
    catch { if (vivo.current && n === vez.current) setAviso('Não consegui falar com o PC agora.'); }
  }, [pairing]);
  useEffect(() => { vivo.current = true; void ler(); return () => { vivo.current = false; }; }, [ler]);

  const tocar = async (b: BotaoDoPc) => {
    if (tocando) return;
    void haptica.leve(); setTocando(b.nome); setAviso('');
    try {
      const r = await callRpc(pairing, 'lume.tocar', { nome: b.nome, x: b.x, y: b.y }, { confirmed: true, timeoutMs: 15000 });
      if (!vivo.current) return;
      setAviso(r.texto); void (r.fim === 'feito' ? haptica.sucesso() : haptica.erro());
      if (r.fim === 'feito' && b.tipo === 'campo') onCampo?.();
      await ler();
    } catch { if (vivo.current) setAviso('Não consegui falar com o PC agora.'); }
    finally { if (vivo.current) setTocando(''); }
  };
  const copiar = async () => { if (!tela?.texto) return; await Clipboard.setStringAsync(tela.texto); void haptica.sucesso(); setAviso('Copiei o texto da tela.'); };

  const vazio = !tela ? (aviso ? '' : 'Olhando a tela do PC…') : tela.ocupado ? 'O Lume está no meio de uma tarefa.' : tela.bloqueada ? 'Esse programa está na sua lista de bloqueados.' : tela.botoes.length ? '' : 'Não achei nenhum botão nesta tela.';
  const botoes = tela?.botoes.map((b) => (
      <Pressable key={`${b.nome}${b.x}${b.y}`} onPress={() => { void tocar(b); }} disabled={!!tocando} accessibilityRole="button" accessibilityLabel={`${b.tipo === 'campo' ? 'Campo' : 'Clicar em'} ${b.nome}`}
        style={({ pressed }) => [styles.botao, { backgroundColor: tocando === b.nome ? pele.destaque : pele.campo, opacity: pressed || (tocando && tocando !== b.nome) ? 0.6 : 1 }]}>
        {b.tipo === 'campo' ? <Icone name="edit-3" size={15} color={pele.fraco} /> : null}
        <Text color={tocando === b.nome ? pele.sobreDestaque : pele.texto} numberOfLines={1} style={{ flexShrink: 1, fontWeight: b.tipo === 'texto' ? '500' : '700', fontSize: 14 }}>{b.nome}</Text>
      </Pressable>
    ));
  return (
    <View style={{ gap: 10, flexShrink: 1 }}>
      <View style={styles.acoes}>
        <Text color={pele.fraco} numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{aviso || tela?.titulo || ' '}</Text>
        {tela?.texto ? <Acao icone="copy" rotulo="Copiar o texto da tela" pele={pele} onPress={copiar} /> : null}
        <Acao icone="refresh-cw" rotulo="Olhar de novo" pele={pele} onPress={() => { void haptica.leve(); setAviso(''); void ler(); }} />
      </View>
      {vazio ? <Text color={pele.fraco}>{vazio}</Text> : null}
      {tela?.administrador ? <Text color={pele.fraco}>Essa janela é de administrador: o Windows não deixa clicar nela daqui.</Text> : null}
      {altura ? <ScrollView style={{ maxHeight: altura }} contentContainerStyle={styles.lista} keyboardShouldPersistTaps="handled">{botoes}</ScrollView> : <View style={styles.lista}>{botoes}</View>}
    </View>
  );
}

function Acao({ icone, rotulo, pele, onPress }: { icone: 'copy' | 'refresh-cw'; rotulo: string; pele: PeleDoLume; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={rotulo} style={({ pressed }) => [styles.acao, { backgroundColor: pele.campo, opacity: pressed ? 0.7 : 1 }]}>
      <Icone name={icone} size={18} color={pele.texto} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  acoes: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  acao: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  lista: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  botao: { minHeight: 46, maxWidth: '100%', borderRadius: 16, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
