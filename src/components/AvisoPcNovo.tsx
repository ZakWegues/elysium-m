import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import type { Pairing } from '../lib/pairing';
import { compararVersoes, instalarNoPc, situacaoAtualizacao } from '../lib/atualizacao';
import { errMessage } from '../lib/errors';
import { haptica } from '../lib/haptica';
import { useTheme } from '../theme';
import { Text } from './ui';

/**
 * 15/12: "PC tem a versão nova · Atualizar". A 2.78 ficou baixada no PC e o dono testou na 2.77
 * sem saber — o botão de instalar morava só na Saúde. Um toque instala; o PC fecha e volta.
 */
export function pcPrecisaAtualizar(pcAtual: string, nova: { versao: string } | null): boolean {
  return !!nova && compararVersoes(nova.versao, pcAtual) > 0;
}

export default function AvisoPcNovo({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [nova, setNova] = useState<string | null>(null);
  const [estado, setEstado] = useState<'parado' | 'instalando' | 'reiniciando'>('parado');
  const [erro, setErro] = useState<string | null>(null);

  const ler = useCallback(async () => {
    try {
      const s = await situacaoAtualizacao(pairing);
      setNova(pcPrecisaAtualizar(s.pcAtual, s.pcNova) ? s.pcNova!.versao : null);
      if (estado === 'reiniciando' && !s.pcNova) setEstado('parado');
    } catch { /* PC fora: sem aviso */ }
  }, [pairing, estado]);

  useEffect(() => {
    void ler();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void ler(); });
    const t = setInterval(() => void ler(), estado === 'reiniciando' ? 8000 : 10 * 60_000);
    return () => { sub.remove(); clearInterval(t); };
  }, [ler, estado]);

  async function instalar() {
    void haptica.medio();
    setEstado('instalando'); setErro(null);
    try { await instalarNoPc(pairing); setEstado('reiniciando'); }
    catch (e) { setEstado('parado'); setErro(errMessage(e)); }
  }

  if (!nova) return null;
  const texto = estado === 'reiniciando' ? `PC atualizando para a ${nova}… volta em instantes` : `O PC tem a versão ${nova} · Atualizar`;
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut}>
      <Pressable onPress={() => void instalar()} disabled={estado !== 'parado'} accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: tokens.radii.lg, borderWidth: 1, borderColor: palette.primary, backgroundColor: palette.primarySoft }}>
        {estado === 'parado' ? <Feather name="download" size={16} color={palette.primary} /> : <ActivityIndicator size="small" color={palette.primary} />}
        <View style={{ flex: 1 }}>
          <Text variant="label" color={palette.primary}>{texto}</Text>
          {erro && <Text variant="caption" color={palette.textMuted}>{erro}</Text>}
        </View>
      </Pressable>
    </Animated.View>
  );
}
