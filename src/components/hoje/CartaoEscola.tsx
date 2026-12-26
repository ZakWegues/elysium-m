import { avisar } from '../../lib/aviso';
import { erroDe } from '../../lib/textos';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Icone } from '../Icone';
import { Text } from '../ui';
import { useTheme } from '../../theme';
import { callRpc, type EscolaStatus } from '../../lib/rpc';
import type { Pairing } from '../../lib/pairing';
import { haptica } from '../../lib/haptica';
import { errMessage } from '../../lib/errors';

/**
 * 20/12 — Escola no Hoje: próxima entrega do Classroom e menções/faltas do NSA. As atividades em
 * si estão no plano ETEC (logo acima). Só aparece com Classroom ou NSA ligado no PC; lê só quando
 * ele toca em Atualizar (nada de aviso sozinho).
 */
export function CartaoEscola({ pairing, versao, aoAtualizar }: { pairing: Pairing; versao: number; aoAtualizar: () => void }) {
  const { palette, tokens } = useTheme();
  const [e, setE] = useState<EscolaStatus | null>(null);
  const [lendo, setLendo] = useState(false);

  const ler = useCallback(() => { void callRpc(pairing, 'escola.status', {}, { timeoutMs: 10000 }).then(setE).catch(() => {}); }, [pairing]);
  useEffect(() => { ler(); }, [ler, versao]);

  if (!e || !(e.classroom.conectado || e.nsa.entrou)) return null;
  const prox = e.classroom.pendentes[0];
  const alerta = e.nsa.materias.filter((m) => m.mencoes.at(-1) === 'I' || (m.cabem ?? 99) <= 2);

  async function atualizar() {
    void haptica.leve();
    setLendo(true);
    try {
      const r = await callRpc(pairing, 'escola.atualizar', {}, { timeoutMs: 120000 });
      const erros = [e!.classroom.conectado && r.erroClassroom ? `Classroom: ${r.erroClassroom}` : '', e!.nsa.entrou && r.erroNsa ? `NSA: ${r.erroNsa}` : ''].filter(Boolean);
      if (erros.length) Alert.alert('Não deu tudo', erros.join('\n'), r.erroNsa?.includes('venceu') ? [{ text: 'Depois' }, { text: 'Entrar no NSA (no PC)', onPress: () => { void callRpc(pairing, 'escola.entrarNsa').then((x) => Alert.alert('NSA', x.mensagem)).catch((erro) => avisar(erroDe('abrir o NSA', errMessage(erro)))); } }] : undefined);
      ler();
      aoAtualizar();
    } catch (err) { avisar(erroDe('atualizar a escola', errMessage(err))); }
    setLendo(false);
  }

  return (
    <View style={[styles.cartao, { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.lg }]}>
      <View style={styles.linha}>
        <Text variant="label" color={palette.textMuted} style={{ flex: 1 }}>Escola</Text>
        <Pressable onPress={atualizar} disabled={lendo} hitSlop={10} accessibilityRole="button" accessibilityLabel="Atualizar Classroom e NSA" style={styles.linha}>
          {lendo ? <ActivityIndicator size="small" color={palette.primary} /> : <Icone name="refresh-cw" size={15} color={palette.primary} />}
          <Text variant="label" color={palette.primary}>{lendo ? 'Lendo…' : 'Atualizar'}</Text>
        </Pressable>
      </View>
      {prox ? (
        <Pressable onPress={() => void Linking.openURL(prox.link)} accessibilityRole="link" style={styles.linha}>
          <Icone name="clock" size={15} color={prox.atrasada ? palette.error : palette.textMuted} />
          <Text variant="body" numberOfLines={2} style={{ flex: 1 }}>
            {prox.titulo} <Text variant="caption" color={palette.textMuted}>· {prox.materia} · {prox.quando}{e.classroom.pendentes.length > 1 ? ` · +${e.classroom.pendentes.length - 1}` : ''}</Text>
          </Text>
        </Pressable>
      ) : e.classroom.conectado && e.classroom.lidoEm ? <Text variant="caption" color={palette.textMuted}>Nada pendente no Classroom.</Text> : null}
      {e.nsa.materias.length > 0 && (
        <View style={styles.chips}>
          {e.nsa.materias.map((m) => {
            const ruim = alerta.includes(m);
            return (
              <View key={m.nome} style={[styles.chip, { borderColor: ruim ? palette.error : palette.border }]}>
                <Text variant="caption" color={ruim ? palette.error : palette.text} numberOfLines={1}>
                  {m.nome} <Text variant="caption" style={{ fontWeight: '700' }}>{m.mencoes.at(-1) ?? '—'}</Text>{m.cabem !== null ? ` · ${m.cabem} falta${m.cabem === 1 ? '' : 's'}` : ''}
                </Text>
              </View>
            );
          })}
        </View>
      )}
      {!prox && !e.nsa.materias.length && !e.classroom.lidoEm && !e.nsa.lidoEm && <Text variant="caption" color={palette.textMuted}>Toque em Atualizar para ler o Classroom e o NSA.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  cartao: { gap: 10, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, minHeight: 28, borderRadius: 14, borderWidth: 1, justifyContent: 'center' },
});
