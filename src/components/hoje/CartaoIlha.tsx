import { avisar } from '../../lib/aviso';
import { erroDe } from '../../lib/textos';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { fromByteArray } from 'base64-js';
import { Text } from '../ui';
import { useTheme } from '../../theme';
import { callRpc } from '../../lib/rpc';
import type { Pairing } from '../../lib/pairing';
import { salvarNoCelular } from '../../lib/anexos';
import { haptica } from '../../lib/haptica';
import {
  definirModoDaIlha, diagnosticoDaIlha, modoDaIlha, MODOS_DA_ILHA, TEM_ILHA, testarIlha, tradutoresHyperBridge, type ModoIlha,
} from '../../lib/ilha';

/**
 * 07/12 — a Hyper Island nos Ajustes (seção da Ely): o modo (para testar no aparelho qual a HyperOS
 * aceita), "Testar a ilha", o diagnóstico (vai também para o log do PC) e os tradutores do HyperBridge.
 */
export function CartaoIlha({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [modo, setModo] = useState<ModoIlha>(modoDaIlha());
  const [diag, setDiag] = useState<string | null>(null);
  if (!TEM_ILHA) return null;

  async function escolher(m: ModoIlha) {
    void haptica.leve();
    setModo(m);
    await definirModoDaIlha(m);
  }

  function testar() {
    void haptica.medio();
    testarIlha();
    const d = diagnosticoDaIlha();
    const linha = Object.entries(d).map(([k, v]) => `${k}=${String(v)}`).join(' ');
    setDiag(linha);
    void callRpc(pairing, 'diag.registrar', { origem: 'ilha', linhas: [`teste ${linha}`] }, { timeoutMs: 4000 }).catch(() => {});
  }

  async function exportar() {
    try {
      let pasta = '';
      const lista = tradutoresHyperBridge();
      for (const t of lista) {
        pasta = await salvarNoCelular(t.nome, 'application/json', fromByteArray(new TextEncoder().encode(t.json)));
      }
      Alert.alert('Tradutores salvos', `${lista.length} arquivos em "${pasta}". No HyperBridge: Design → Tradutores → Importar, um de cada vez.`);
    } catch (e) {
      avisar(erroDe('salvar', String((e as Error)?.message ?? e)));
    }
  }

  return (
    <View style={[styles.cartao, { borderRadius: tokens.radii.md, borderColor: palette.border }]}>
      <View style={styles.linha}>
        <Feather name="disc" size={17} color={modo === 'desligado' ? palette.textMuted : palette.primary} />
        <View style={{ flex: 1 }}>
          <Text variant="body">Hyper Island</Text>
          <Text variant="caption" color={palette.textMuted}>A Ely trabalhando, timers, lembretes chegando e arquivos aparecem na ilha do topo.</Text>
        </View>
      </View>
      <View style={styles.modos}>
        {MODOS_DA_ILHA.map((m) => (
          <Pressable key={m.id} onPress={() => void escolher(m.id)} accessibilityRole="radio" accessibilityState={{ selected: modo === m.id }}
            style={[styles.modo, { borderRadius: tokens.radii.full, borderColor: modo === m.id ? palette.primary : palette.border, backgroundColor: modo === m.id ? palette.primarySoft : 'transparent' }]}>
            <Text variant="caption" color={modo === m.id ? palette.primary : palette.text}>{m.rotulo}</Text>
          </Pressable>
        ))}
      </View>
      <Text variant="caption" color={palette.textMuted}>{MODOS_DA_ILHA.find((m) => m.id === modo)?.dica}</Text>
      <View style={styles.linha}>
        <Pressable onPress={testar} accessibilityRole="button" style={[styles.botao, { borderRadius: tokens.radii.full, backgroundColor: palette.primary }]}>
          <Feather name="play" size={14} color={palette.onPrimary} />
          <Text variant="label" color={palette.onPrimary} style={{ fontSize: 13 }}>Testar a ilha</Text>
        </Pressable>
        <Pressable onPress={() => void exportar()} accessibilityRole="button" style={[styles.botao, { borderRadius: tokens.radii.full, borderWidth: 1, borderColor: palette.border }]}>
          <Feather name="download" size={14} color={palette.text} />
          <Text variant="label" style={{ fontSize: 13 }}>Tradutor HyperBridge</Text>
        </Pressable>
      </View>
      {diag ? <Text variant="caption" color={palette.textMuted} selectable>{diag}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cartao: { borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  modos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modo: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  botao: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9 },
});
