import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icone } from '../Icone';
import type { Pairing } from '../../lib/pairing';
import type { CopiaAcademia, SerieFeita, TipoSerie } from '../../lib/rpc';
import { lerNumero, mostrarNumero, passar } from '../../lib/numeros';
import { haptica } from '../../lib/haptica';
import { bateuRecorde, sinalDaSerie } from '../../lib/sinais';
import {
  adicionarSerie, alternarFeita, anteriorDoExercicio, compararComAntes, copiarAnterior, editarSerie, feitasDoExercicio, naSemanaLeve, parDe, relogio, removerSerie, trocarTipo, valorDaVez,
  type TreinoAtivo,
} from '../../lib/treinoAtivo';
import { guiaDe, usaAnilhas } from '../../lib/academiaExtras';
import { corDaArea, useTheme } from '../../theme';
import { Button, IconButton, Text } from '../ui';
import { Miniatura } from './Biblioteca';

/**
 * 21/12 (Etapa 3) — um exercício do treino, como no Hevy: miniatura, nome, ⋯, a tabela
 * SÉRIE · ANTERIOR · KG · REPS · ✓ e "+ Série". Serve ao treino em andamento e à edição do histórico.
 */

const LETRA: Record<TipoSerie, string> = { aquecimento: 'A', normal: '', falha: 'F', drop: 'D' };
const NOME_TIPO: Record<TipoSerie, string> = { aquecimento: 'aquecimento', normal: 'normal', falha: 'até a falha', drop: 'drop set' };

export type Foco = { ex: number; i: number; campo: 'kg' | 'reps' } | null;

const curto = (s: SerieFeita | null) => (s ? `${s.kg !== undefined ? `${mostrarNumero(s.kg)} × ` : ''}${s.reps}` : '—');

export function CartaoExercicio({ pairing, a, ex, copia, mudar, modo, foco, setFoco, onGuia, onMenu, onDescanso, onPedirReps, onAnilhas }: {
  pairing: Pairing;
  a: TreinoAtivo;
  ex: number;
  copia: CopiaAcademia | null;
  mudar: (f: (a: TreinoAtivo) => TreinoAtivo | null) => void;
  modo: 'ativo' | 'editar';
  foco: Foco;
  setFoco: (f: Foco) => void;
  onGuia: () => void;
  onMenu: () => void;
  onDescanso: () => void;
  onPedirReps: () => void;
  /** 21/12: a conta das anilhas; `usar` põe o peso na série. */
  onAnilhas: (kg: number, usar: (kg: number) => void) => void;
}) {
  const { palette, tokens } = useTheme();
  const e = a.exercicios[ex];
  const guia = guiaDe(copia, e.nome);
  const anteriores = anteriorDoExercicio(copia, e.nome);
  const sugestao = naSemanaLeve(copia?.preferencias, a.inicio) ? null : copia?.exercicios[e.nome]?.sugestao;
  const mudou = modo === 'ativo' ? compararComAntes(feitasDoExercicio(e), anteriores) : null, par = a.exercicios[parDe(a, ex)];
  const cores: Record<TipoSerie, string> = { aquecimento: palette.warning, normal: palette.textMuted, falha: palette.error, drop: corDaArea('ely', palette).cor };
  const [apagando, setApagando] = useState<number | null>(null);
  let n = 0;

  return (
    <View style={[styles.cartao, { backgroundColor: palette.surface, borderRadius: 16 }]}>
      <View style={styles.cabeca}>
        <Pressable onPress={onGuia} accessibilityRole="button" accessibilityLabel={`Como fazer ${e.nome}`} hitSlop={4}>
          <Miniatura pairing={pairing} nome={e.nome} guia={guia} />
        </Pressable>
        <Pressable onPress={onGuia} hitSlop={{ top: 12, bottom: 12 }} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={`Como fazer ${e.nome}`}>
          <Text variant="bodyStrong" color={palette.primary} numberOfLines={2}>{e.nome}</Text>
        </Pressable>
        <IconButton icone="more-horizontal" rotulo={`Opções de ${e.nome}`} onPress={onMenu} />
      </View>
      {e.nota ? <Text variant="caption" style={{ marginTop: -4 }}>{e.nota}</Text> : null}
      <View style={styles.infos}>
        {modo === 'ativo' ? (
          <Pressable onPress={onDescanso} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Descanso ${relogio(e.descansoS * 1000)}, tocar para mudar`} style={styles.linhaInfo}>
            <Icone name="clock" size={13} color={palette.textMuted} />
            <Text variant="micro">Descanso {relogio(e.descansoS * 1000)}</Text>
          </Pressable>
        ) : null}
        {par ? (
          <View style={[styles.linhaInfo, { flexShrink: 1 }]}>
            <Icone name="link" size={13} color={palette.primary} />
            <Text variant="micro" color={palette.primary} numberOfLines={1} style={{ flexShrink: 1 }}>Em dupla com {par.nome}</Text>
          </View>
        ) : null}
        {mudou ? (
          <View style={styles.linhaInfo}>
            <Icone name={mudou.sinal > 0 ? 'arrow-up' : mudou.sinal < 0 ? 'arrow-down' : 'check'} size={13} color={mudou.sinal > 0 ? palette.success : palette.textMuted} />
            <Text variant="micro" color={mudou.sinal > 0 ? palette.success : palette.textMuted}>{mudou.texto}</Text>
          </View>
        ) : null}
        {sugestao && !mudou && modo === 'ativo' ? (
          <View style={styles.linhaInfo}>
            <Icone name="trending-up" size={13} color={palette.success} />
            <Text variant="micro" color={palette.success}>Tente {mostrarNumero(sugestao)} kg</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.linha}>
        <Text variant="overline" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.cSerie}>Série</Text>
        <Text variant="overline" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.cAntCab}>Anterior</Text>
        <Text variant="overline" numberOfLines={1} style={styles.cNum}>Kg</Text>
        <Text variant="overline" numberOfLines={1} style={styles.cNum}>Reps</Text>
        <View style={styles.cOk}><Icone name="check" size={14} color={palette.textMuted} /></View>
      </View>

      {e.series.map((s, i) => {
        if (s.tipo !== 'aquecimento') n++;
        const ant = anteriores[i] ?? null, vale = modo === 'ativo' ? valorDaVez(a, copia, ex, i) : ant;
        const focado = foco?.ex === ex && foco.i === i;
        const campo = (qual: 'kg' | 'reps') => {
          const v = s[qual];
          const sombra = qual === 'kg' ? vale?.kg : vale?.reps;
          const ativo = focado && foco?.campo === qual;
          return (
            <TextInput
              value={v === null ? '' : mostrarNumero(v)}
              onChangeText={(t) => mudar((x) => editarSerie(x, ex, i, qual, lerNumero(t)))}
              onFocus={() => setFoco({ ex, i, campo: qual })}
              placeholder={sombra !== undefined ? mostrarNumero(sombra) : '–'}
              placeholderTextColor={palette.textMuted}
              keyboardType={qual === 'kg' ? 'decimal-pad' : 'number-pad'}
              selectTextOnFocus
              maxLength={qual === 'kg' ? 6 : 3}
              accessibilityLabel={`${qual === 'kg' ? 'Carga' : 'Repetições'} da série ${i + 1}`}
              style={[styles.campo, styles.cNum, {
                color: palette.text, backgroundColor: s.feita ? 'transparent' : palette.surface3,
                borderColor: ativo ? palette.primary : 'transparent',
              }]}
            />
          );
        };
        return (
          <View key={i}>
            <View style={[styles.linha, styles.linhaSerie, s.feita && { backgroundColor: palette.primarySoft }]}>
              <Pressable
                onPress={() => { void haptica.leve(); mudar((x) => trocarTipo(x, ex, i)); }}
                onLongPress={() => setApagando(i)}
                accessibilityRole="button" accessibilityLabel={`Série ${i + 1}, ${NOME_TIPO[s.tipo]}. Tocar troca o tipo; segurar apaga.`}
                style={[styles.cSerie, styles.centro]} hitSlop={6}>
                <Text variant="numero" style={{ fontSize: 16 }} color={s.tipo === 'normal' ? palette.text : cores[s.tipo]}>{LETRA[s.tipo] || n}</Text>
              </Pressable>
              <Pressable onPress={() => { if (ant) { void haptica.leve(); mudar((x) => copiarAnterior(x, ex, i, ant)); } }} disabled={!ant}
                accessibilityRole="button" accessibilityLabel={ant ? `Anterior ${curto(ant)}, tocar copia` : 'Sem anterior'} style={styles.cAnt} hitSlop={4}>
                <Text variant="micro" numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>{curto(ant)}</Text>
              </Pressable>
              {campo('kg')}
              {campo('reps')}
              <Pressable
                onPress={() => {
                  const r = alternarFeita(a, ex, i, vale, Date.now());
                  if (!r) { onPedirReps(); return; }
                  if (!s.feita) {
                    void haptica.sucesso();
                    if (modo === 'ativo') sinalDaSerie(bateuRecorde(r, ex, i, copia));
                  } else void haptica.leve();
                  setFoco(null);
                  mudar(() => (modo === 'editar' ? { ...r, descansoAte: a.descansoAte, descansoTotal: a.descansoTotal, ultimaSerieEm: a.ultimaSerieEm } : r));
                }}
                accessibilityRole="checkbox" accessibilityState={{ checked: s.feita }} accessibilityLabel={`Série ${i + 1} de ${e.nome} feita`}
                style={[styles.cOk, styles.ok, { backgroundColor: s.feita ? palette.primary : palette.surface3 }]} hitSlop={6}>
                <Icone name="check" size={18} color={s.feita ? palette.onPrimary : palette.textMuted} />
              </Pressable>
            </View>
            {focado && foco ? (
              <View style={styles.passos}>
                {foco.campo === 'kg' && usaAnilhas(e.nome) ? (
                  <View style={{ flex: 1, alignItems: 'flex-start' }}>
                    <Button title="Anilhas" icone="disc" variant="ghost" size="p" onPress={() => onAnilhas(s.kg ?? vale?.kg ?? 0, (kg) => mudar((x) => editarSerie(x, ex, i, 'kg', kg)))} />
                  </View>
                ) : null}
                {(foco.campo === 'kg' ? [-2.5, 2.5] : [-1, 1]).map((p) => (
                  <Pressable key={p} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${p > 0 ? 'Mais' : 'Menos'} ${Math.abs(p)}`}
                    onPress={() => {
                      void haptica.leve();
                      const base = s[foco.campo] ?? (foco.campo === 'kg' ? vale?.kg : vale?.reps) ?? 0;
                      mudar((x) => editarSerie(x, ex, i, foco.campo, lerNumero(passar(mostrarNumero(base), p, foco.campo === 'reps' ? 1 : 0, foco.campo === 'kg' ? 500 : 100))));
                    }}
                    style={[styles.passo, { backgroundColor: palette.surface3, borderRadius: 10 }]}>
                    <Text variant="label" style={{ fontVariant: ['tabular-nums'] }}>{p > 0 ? '+' : '−'}{mostrarNumero(Math.abs(p))}{foco.campo === 'kg' ? ' kg' : ''}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => setFoco(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Fechar" style={styles.passo}>
                  <Text variant="label" color={palette.textMuted}>Ok</Text>
                </Pressable>
              </View>
            ) : null}
            {apagando === i ? (
              <View style={styles.passos}>
                <Text variant="caption" style={{ flex: 1 }}>Apagar a série {i + 1}?</Text>
                <Button title="Apagar" variant="destructive" size="p" onPress={() => { setApagando(null); setFoco(null); mudar((x) => removerSerie(x, ex, i)); }} />
                <Button title="Cancelar" variant="ghost" size="p" onPress={() => setApagando(null)} />
              </View>
            ) : null}
          </View>
        );
      })}
      <Button title="Série" icone="plus" variant="ghost" size="p" onPress={() => { void haptica.leve(); mudar((x) => adicionarSerie(x, ex)); }} />
      <View style={{ height: tokens.spacing.xs }} />
    </View>
  );
}

const styles = StyleSheet.create({
  cartao: { padding: 14, gap: 8 },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  infos: { flexDirection: 'row', columnGap: 14, flexWrap: 'wrap' },
  linhaInfo: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 24 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  linhaSerie: { minHeight: 48, borderRadius: 10 },
  centro: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  cSerie: { width: 40, textAlign: 'center' },
  cAnt: { flex: 1, minWidth: 64, justifyContent: 'center', minHeight: 44 },
  cAntCab: { flex: 1, minWidth: 64 },
  cNum: { width: 66, textAlign: 'center' },
  cOk: { width: 40, alignItems: 'center' },
  campo: { height: 40, borderRadius: 8, fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'], borderWidth: 1.5, paddingVertical: 0 },
  ok: { height: 40, borderRadius: 8, justifyContent: 'center' },
  passos: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, paddingVertical: 6, paddingHorizontal: 4 },
  passo: { minHeight: 40, minWidth: 64, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
});
