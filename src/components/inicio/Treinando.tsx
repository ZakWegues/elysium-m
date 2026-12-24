import Feather from '@expo/vector-icons/Feather';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { definirAtivo, useAcademia } from '../../lib/academiaLocal';
import { haptica } from '../../lib/haptica';
import { ajustarDescanso, ajustarSerie, marcarNaInicio, painelDoTreino, relogio, type TreinoAtivo } from '../../lib/treinoAtivo';
import { useAVista } from '../AbaViva';
import { LUZ_DA_CENA } from '../../lib/palco';
import { Text } from '../ui';
import { usePele } from './pecas';

/** 22/12 — o treino inteiro dentro da Início: séries, peso, repetições, descanso e troca de exercício. */
const numero = (n: number) => String(n).replace('.', ',');

export function Treinando({ ativo }: { ativo: TreinoAtivo }) {
  const { basico, forte, fraco, trilho, meio, sobreLuz, ...pele } = usePele(), luz = pele.luz(LUZ_DA_CENA.treino);
  const { copia } = useAcademia();
  /** O exercício que ele escolheu ver; nulo = o da vez. */
  const [vendo, setVendo] = useState<number | null>(null);
  const [agora, setAgora] = useState(Date.now());
  const aVista = useAVista();
  useEffect(() => {
    if (!aVista) return;
    setAgora(Date.now());
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [aVista]);
  const p = painelDoTreino(ativo, copia, vendo);
  if (!p) return null;
  const resta = ativo.descansoAte ? ativo.descansoAte - agora : 0;

  function marcar(i: number) {
    const novo = marcarNaInicio(ativo, copia, p!.ex, i, Date.now());
    if (!novo) { Alert.alert('Quantas repetições?', 'Ajuste as repetições no + e no − antes de marcar.'); return; }
    if (novo.exercicios[p!.ex]!.series[i]!.feita) void haptica.sucesso(); else void haptica.leve();
    definirAtivo(novo);
    // Acabou o exercício: volta a seguir a ordem do treino.
    if (painelDoTreino(novo, copia, p!.ex)?.i === null) setVendo(null);
  }
  const ajustar = (campo: 'kg' | 'reps', dir: 1 | -1) => { void haptica.leve(); definirAtivo(ajustarSerie(ativo, copia, p.ex, campo, dir)); };
  const descanso = (d: number | 'pular') => { void haptica.leve(); definirAtivo(ajustarDescanso(ativo, d, Date.now())); };
  const ver = (dir: 1 | -1) => { void haptica.leve(); setVendo(Math.min(p.nExercicios - 1, Math.max(0, p.ex + dir))); };

  const vidro = { backgroundColor: basico ? trilho : '#0A342AB8' };
  const Passo = ({ campo, valor }: { campo: 'kg' | 'reps'; valor: string }) => (
    <View style={[styles.passo, vidro]}>
      <Pressable onPress={() => ajustar(campo, -1)} accessibilityRole="button" accessibilityLabel={`Diminuir ${campo === 'kg' ? 'o peso' : 'as repetições'}`} style={styles.mais}><Feather name="minus" size={18} color={forte} /></Pressable>
      <Text variant="label" color={forte} numberOfLines={1} style={styles.valor}>{valor}<Text variant="caption" color={fraco}> {campo}</Text></Text>
      <Pressable onPress={() => ajustar(campo, 1)} accessibilityRole="button" accessibilityLabel={`Aumentar ${campo === 'kg' ? 'o peso' : 'as repetições'}`} style={styles.mais}><Feather name="plus" size={18} color={forte} /></Pressable>
    </View>
  );

  return (
    <View style={{ gap: 14 }} pointerEvents="box-none">
      <View style={styles.linha} pointerEvents="box-none">
        <Text variant="display" color={forte} style={styles.tempo} accessibilityLabel={resta > 0 ? `Descanso, faltam ${relogio(resta)}` : `Treinando há ${relogio(agora - ativo.inicio)}`}>{relogio(resta > 0 ? resta : agora - ativo.inicio)}</Text>
        {resta > 0 && ([[15, '+15 s'], ['pular', 'Pular']] as const).map(([d, t]) => (
          <Pressable key={t} onPress={() => descanso(d)} hitSlop={6} accessibilityRole="button" style={[styles.pilula, { backgroundColor: trilho }]}><Text variant="caption" color={forte}>{t}</Text></Pressable>
        ))}
      </View>
      <View style={{ gap: 8 }} pointerEvents="box-none">
        <View style={styles.linha} pointerEvents="box-none">
          <Text variant="subheading" color={forte} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.nome} accessibilityRole="header">{p.exercicio}</Text>
          {([[-1, 'chevron-left', 'Exercício anterior', p.ex === 0], [1, 'chevron-right', 'Próximo exercício', p.ex >= p.nExercicios - 1]] as const).map(([d, icone, rotulo, fim]) => (
            <Pressable key={icone} onPress={() => ver(d)} disabled={fim} hitSlop={8} accessibilityRole="button" accessibilityLabel={rotulo} style={{ opacity: fim ? 0.3 : 0.9 }}><Feather name={icone} size={22} color={forte} /></Pressable>
          ))}
        </View>
        {/* Um traço por série: cheio é feita. Tocar marca ou desmarca. */}
        <View style={styles.series} pointerEvents="box-none">
          {p.series.map((s, i) => (
            <Pressable key={i} onPress={() => marcar(i)} hitSlop={{ top: 12, bottom: 12 }} accessibilityRole="checkbox" accessibilityState={{ checked: s.feita }} accessibilityLabel={`Série ${i + 1}${s.reps ? `, ${s.kg === null ? '' : `${numero(s.kg)} kg, `}${s.reps} repetições` : ''}`}
              style={[styles.serie, { backgroundColor: s.feita ? luz : s.atual ? meio : trilho }]} />
          ))}
        </View>
      </View>
      {p.i !== null && (
        <View style={styles.linha}>
          <Passo campo="kg" valor={p.kg === null ? '–' : numero(p.kg)} />
          <Passo campo="reps" valor={p.reps === null ? '–' : String(p.reps)} />
        </View>
      )}
      {(p.i !== null || p.proximo) && (
        <Pressable onPress={() => (p.i !== null ? marcar(p.i) : setVendo(null))} accessibilityRole="button" style={({ pressed }) => [styles.feita, { backgroundColor: luz, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
          <Text variant="label" color={basico ? sobreLuz : '#0A342A'} style={{ fontSize: 15 }}>{p.i !== null ? 'Série feita' : 'Próximo exercício'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tempo: { fontSize: 44, lineHeight: 50, fontWeight: '700', fontVariant: ['tabular-nums'], marginRight: 6 },
  pilula: { minHeight: 34, paddingHorizontal: 10, borderRadius: 11, justifyContent: 'center' },
  nome: { flexShrink: 1, marginRight: 4, fontSize: 18, lineHeight: 22, fontWeight: '700' },
  series: { flexDirection: 'row', gap: 6, maxWidth: '70%' },
  serie: { flex: 1, maxWidth: 44, height: 7, borderRadius: 4 },
  passo: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 4 },
  mais: { width: 38, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  valor: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  feita: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
