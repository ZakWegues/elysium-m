import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { DESTAQUES, resumoDoTour, type Destaque } from '../lib/destaques';
import { escreverNoChat, irPara } from '../lib/irPara';
import { guardarVistos, lerVistos } from '../lib/tour';
import { haptica } from '../lib/haptica';
import { MOV } from '../lib/motion';
import { useTheme } from '../theme';
import { Figura } from './Desenho';
import { Button, Text } from './ui';

/**
 * 23/12 — "Conheça o ELYSIUM": a grade com o que ele faz de diferente e, tocando num, o destaque em
 * tela cheia, com um exemplo e o Experimentar (leva à tela ou deixa a frase escrita no Chat).
 *
 * `primeira`: logo depois de parear, com Pular à vista. `semAcoes`: antes de parear, só para ver.
 */
export function ConhecaElysium({ primeira, semAcoes, onClose }: { primeira?: boolean; semAcoes?: boolean; onClose: () => void }) {
  const { palette, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [vistos, setVistos] = useState<string[]>([]);
  const [atual, setAtual] = useState<number | null>(null);
  useEffect(() => { void lerVistos().then(setVistos); }, []);

  const mostrar = useCallback((i: number | null) => {
    haptica.tique();
    setAtual(i);
    if (i === null) return;
    setVistos((v) => {
      if (v.includes(DESTAQUES[i].id)) return v;
      const n = [...v, DESTAQUES[i].id];
      guardarVistos(n);
      return n;
    });
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (atual !== null) mostrar(null); else onClose(); return true; });
    return () => sub.remove();
  }, [atual, mostrar, onClose]);

  function experimentar(d: Destaque) {
    haptica.sucesso();
    onClose();
    if (d.fala) { irPara('chat'); escreverNoChat(d.fala); } else if (d.tela) irPara(d.tela.celular);
  }

  const proximoNovo = DESTAQUES.findIndex((d) => !vistos.includes(d.id));
  const lado = (width - 16 * 2 - 12) / 2;

  return (
    <Animated.View entering={FadeIn.duration(MOV.base).reduceMotion(ReduceMotion.System)} accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, { zIndex: 60, elevation: 60, backgroundColor: palette.background }]}>
      {atual === null ? (
        <>
          <View style={[styles.topo, { paddingTop: insets.top + 12 }]}>
            <View style={{ flex: 1 }}>
              <Text variant="heading">Conheça o ELYSIUM</Text>
              <Text variant="caption" color={palette.textMuted}>{resumoDoTour(vistos)}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={primeira ? 'Pular o tour' : 'Fechar'} style={styles.fechar}>
              {primeira ? <Text variant="label" color={palette.primary}>Pular</Text> : <Feather name="x" size={22} color={palette.text} />}
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.grade} showsVerticalScrollIndicator={false}>
            {DESTAQUES.map((d, i) => (
              <Pressable key={d.id} onPress={() => mostrar(i)} accessibilityRole="button" accessibilityLabel={`${d.titulo}${vistos.includes(d.id) ? ', visto' : ''}`}
                style={({ pressed }) => [{ width: lado, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                <LinearGradient colors={[...d.cores]} style={[styles.azulejo, { borderRadius: tokens.radii.xl }]}>
                  <Figura nome={d.desenho} lado={72} />
                  <Text variant="label" color="#fff" style={styles.azulejoTitulo}>{d.titulo}</Text>
                  {vistos.includes(d.id) && <View style={styles.visto}><Feather name="check" size={14} color="#fff" /></View>}
                </LinearGradient>
              </Pressable>
            ))}
          </ScrollView>
          <View style={[styles.pe, { paddingBottom: insets.bottom + 16 }]}>
            <Button largo title={vistos.length === 0 ? 'Começar o tour' : proximoNovo < 0 ? 'Ver de novo' : 'Continuar'} onPress={() => mostrar(Math.max(0, proximoNovo))} />
          </View>
        </>
      ) : (
        <Slides atual={atual} aoMudar={mostrar} largura={width} topo={insets.top} base={insets.bottom} semAcoes={semAcoes} aoExperimentar={experimentar} />
      )}
    </Animated.View>
  );
}

function Slides({ atual, aoMudar, largura, topo, base, semAcoes, aoExperimentar }: {
  atual: number; aoMudar: (i: number | null) => void; largura: number; topo: number; base: number; semAcoes?: boolean; aoExperimentar: (d: Destaque) => void;
}) {
  const rolagem = useRef<ScrollView>(null);
  const primeiro = useRef<number | null>(atual);
  const [altura, setAltura] = useState(useWindowDimensions().height);
  const ultimo = atual === DESTAQUES.length - 1;
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setAltura(e.nativeEvent.layout.height)}>
      <ScrollView ref={rolagem} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => { if (primeiro.current === null) return; rolagem.current?.scrollTo({ x: primeiro.current * largura, animated: false }); primeiro.current = null; }}
        onMomentumScrollEnd={(e) => { const p = Math.round(e.nativeEvent.contentOffset.x / largura); if (p !== atual && DESTAQUES[p]) aoMudar(p); }}>
        {DESTAQUES.map((d, i) => (
          <LinearGradient key={d.id} colors={[...d.cores]} style={{ width: largura, height: altura }}>
            {Math.abs(i - atual) <= 1 && (
              <ScrollView contentContainerStyle={[styles.slide, { paddingTop: topo + 76, paddingBottom: base + 150 }]} showsVerticalScrollIndicator={false}>
                <Figura nome={d.desenho} lado={172} />
                <Text variant="display" color="#fff" style={styles.centro}>{d.titulo}</Text>
                <Text variant="body" color="#fff" style={[styles.centro, { lineHeight: 25 }]}>{d.texto}</Text>
                {d.fala && <View style={styles.fala}><Text variant="body" color="#fff" style={styles.centro}>“{d.fala}”</Text></View>}
                {d.precisa && <Text variant="caption" color="#fff" style={styles.centro}>{d.precisa}</Text>}
              </ScrollView>
            )}
          </LinearGradient>
        ))}
      </ScrollView>

      <View style={[styles.topoSlide, { top: topo + 12 }]} pointerEvents="box-none">
        <Pressable onPress={() => aoMudar(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Voltar aos destaques" style={styles.fechar}>
          <Feather name="arrow-left" size={24} color="#fff" />
        </Pressable>
        <View style={styles.tracos} accessibilityLabel={`${atual + 1} de ${DESTAQUES.length}`}>
          {DESTAQUES.map((d, i) => <View key={d.id} style={[styles.traco, { opacity: i <= atual ? 1 : 0.32 }]} />)}
        </View>
      </View>

      <View style={[styles.acoes, { bottom: base + 20 }]}>
        {!semAcoes && (
          <Pressable onPress={() => aoExperimentar(DESTAQUES[atual])} accessibilityRole="button" style={({ pressed }) => [styles.principal, { opacity: pressed ? 0.85 : 1 }]}>
            <Text variant="label" color={DESTAQUES[atual].cores[1]} style={{ fontSize: 16 }}>Experimentar</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" style={({ pressed }) => [semAcoes ? styles.principal : styles.segundo, { opacity: pressed ? 0.85 : 1 }]}
          onPress={() => {
            if (ultimo) { aoMudar(null); return; }
            rolagem.current?.scrollTo({ x: (atual + 1) * largura, animated: true });
            aoMudar(atual + 1);
          }}>
          <Text variant="label" color={semAcoes ? DESTAQUES[atual].cores[1] : '#fff'} style={{ fontSize: 16 }}>{ultimo ? 'Terminar' : 'Próximo'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, gap: 12 },
  fechar: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16, paddingBottom: 16 },
  azulejo: { minHeight: 148, padding: 14, alignItems: 'center', justifyContent: 'center', gap: 10 },
  azulejoTitulo: { textAlign: 'center', fontSize: 15, lineHeight: 20 },
  visto: { position: 'absolute', top: 10, right: 10, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.24)', alignItems: 'center', justifyContent: 'center' },
  pe: { paddingHorizontal: 16, paddingTop: 12 },
  slide: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 18 },
  centro: { textAlign: 'center' },
  fala: { borderRadius: 18, paddingVertical: 12, paddingHorizontal: 18, backgroundColor: 'rgba(0,0,0,0.22)' },
  topoSlide: { position: 'absolute', left: 8, right: 24, flexDirection: 'row', alignItems: 'center', gap: 8 },
  tracos: { flex: 1, flexDirection: 'row', gap: 4 },
  traco: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#fff' },
  acoes: { position: 'absolute', left: 24, right: 24, gap: 10 },
  principal: { minHeight: 54, borderRadius: 27, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  segundo: { minHeight: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
});
