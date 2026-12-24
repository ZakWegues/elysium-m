import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAcademia } from '../../lib/academiaLocal';
import { andamentoDaMesa, type AndamentoMesa, type FocoETimer } from '../../lib/mesa';
import type { Pairing } from '../../lib/pairing';
import { callRpc } from '../../lib/rpc';
import { relogio } from '../../lib/treinoAtivo';
import { useDesign } from '../../lib/designs';
import { comAlfa, useTheme } from '../../theme';
import { Figura } from '../Desenho';
import { Text } from '../ui';

const VAZIO: FocoETimer = { foco: null, timer: null, diferenca: 0 };

/** O foco e o timer que correm no PC: lê ao abrir, a cada 30 s e depois de cada toque numa tecla. */
export function useFocoETimer(pairing: Pairing, ligado: boolean): FocoETimer & { reler: () => void } {
  const [e, setE] = useState<FocoETimer>(VAZIO);
  const reler = useCallback(() => {
    void Promise.all([
      callRpc(pairing, 'foco.status', {}, { timeoutMs: 6000 }).catch(() => null),
      callRpc(pairing, 'timers.list', {}, { timeoutMs: 6000 }).catch(() => null),
    ]).then(([f, t]) => {
      if (!f && !t) return;
      const primeiro = t?.timers.slice().sort((a, b) => a.fimEm - b.fimEm)[0];
      setE({
        foco: f?.ativo && f.ate ? { ate: f.ate, minutos: f.minutos ?? 25 } : null,
        timer: primeiro ? { nome: primeiro.nome, fimEm: primeiro.fimEm, duracaoMs: primeiro.duracaoMs } : null,
        diferenca: t ? t.agora - Date.now() : 0,
      });
    });
  }, [pairing]);
  useEffect(() => {
    if (!ligado) return;
    reler();
    const id = setInterval(reler, 30_000);
    return () => clearInterval(id);
  }, [ligado, reler]);
  return { ...e, reler };
}

/** O que está correndo agora: treino, foco ou timer. O relógio anda sozinho, a cada segundo. */
export function useAndamento(pc: FocoETimer, ligado: boolean): AndamentoMesa | null {
  const { ativo } = useAcademia();
  const [agora, setAgora] = useState(Date.now());
  const tem = ligado && !!(ativo || pc.foco || pc.timer);
  useEffect(() => {
    if (!tem) return;
    setAgora(Date.now());
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [tem]);
  return tem ? andamentoDaMesa(ativo, pc, agora) : null;
}

const CORES = { treino: ['#2B8B5C', '#0F4A31'], foco: ['#3F7FE0', '#1C3F88'], timer: ['#E0803A', '#8C3C0E'] } as const;
const FIGURA = { treino: 'haltere', foco: 'alvo', timer: 'cronometro' } as const;

/** A faixa do que corre agora: desenho, nome, o tempo grande e quanto já foi. */
export function FaixaDoAndamento({ pc, ligado, baixa }: { pc: FocoETimer; ligado: boolean; baixa?: boolean }) {
  const a = useAndamento(pc, ligado);
  const { palette } = useTheme(), basico = useDesign('mesa') === 'basico';
  if (!a) return null;
  const cores = CORES[a.tipo], forte = basico ? palette.text : '#fff';
  return (
    <View style={[styles.faixa, baixa && { height: 44 }, basico && { backgroundColor: palette.surfaceRaised }]} accessible accessibilityLabel={`${a.titulo}. ${a.detalhe}. ${relogio(a.ms)}`}>
      {basico ? null : <LinearGradient colors={cores} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
      <Figura nome={FIGURA[a.tipo]} lado={baixa ? 30 : 36} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="label" color={forte} numberOfLines={1} style={{ fontWeight: '700' }}>{a.titulo}</Text>
        <Text variant="caption" color={basico ? palette.textMuted : '#FFFFFFD6'} numberOfLines={1}>{a.detalhe}</Text>
      </View>
      <Text variant="numero" color={forte} style={styles.tempo}>{relogio(a.ms)}</Text>
      <View style={[styles.trilho, basico && { backgroundColor: comAlfa(palette.text, 0.12) }]}><View style={{ width: `${Math.round(a.medida * 100)}%`, height: '100%', backgroundColor: basico ? palette.primary : '#fff', borderRadius: 2 }} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  faixa: { height: 54, borderRadius: 18, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 10, paddingRight: 16 },
  tempo: { fontSize: 22, lineHeight: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  trilho: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.25)' },
});
