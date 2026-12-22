import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { sincronizarAndamento, useAcademia } from '../../lib/academiaLocal';
import type { Pairing } from '../../lib/pairing';
import { esquecido, relogio } from '../../lib/treinoAtivo';
import { corDaArea, useTheme } from '../../theme';
import { useAoReativar } from '../AbaViva';
import { Text } from '../ui';

/** 21/12 (Etapa 3) — o treino minimizado: nome, tempo e descanso; tocar volta para ele. */
export function TreinoRodando({ pairing, onAbrir }: { pairing: Pairing; onAbrir: () => void }) {
  const { palette } = useTheme();
  const { ativo } = useAcademia();
  const [agora, setAgora] = useState(Date.now());
  // 21/12: o treino pode ter começado no PC (ou pela voz).
  useEffect(() => { void sincronizarAndamento(pairing); }, [pairing]);
  useAoReativar(() => { void sincronizarAndamento(pairing); });
  useEffect(() => {
    if (!ativo) return;
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [ativo]);
  if (!ativo) return null;
  const area = corDaArea('academia', palette);
  const resta = ativo.descansoAte ? ativo.descansoAte - agora : 0;
  const parado = !!esquecido(ativo, agora);
  return (
    <Pressable onPress={onAbrir} accessibilityRole="button" accessibilityLabel={`Treino ${ativo.nome} em andamento. Tocar volta para ele.`}
      style={[styles.barra, { backgroundColor: palette.surface, borderColor: area.cor }]}>
      <View style={[styles.icone, { backgroundColor: area.suave }]}><Feather name="activity" size={16} color={area.cor} /></View>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" numberOfLines={1}>{ativo.nome}</Text>
        <Text variant="micro">{resta > 0 ? `Descanso ${relogio(resta)}` : parado ? 'Esqueceu de terminar? Toque aqui' : 'Em andamento'}</Text>
      </View>
      <Text variant="numero" style={{ fontSize: 18 }}>{relogio(agora - ativo.inicio)}</Text>
      <Feather name="chevron-up" size={20} color={palette.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1 },
  icone: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
