import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { registrarSessao, useEstudo } from '../../lib/estudoLocal';
import { corrigir, perguntaRapida, temaDe } from '../../lib/estudoSessao';
import { mistura } from '../../lib/ceu';
import { haptica } from '../../lib/haptica';
import { linhaDoDia, type EntradaPalco } from '../../lib/palco';
import { corDaMateria } from '../../lib/palcoArte';
import type { Pairing } from '../../lib/pairing';
import type { TelemetryFrame } from '../../lib/telemetry';
import { corDaArea, useTheme } from '../../theme';
import { EstadoPcLinha } from '../EstadoPc';
import { Card, Text } from '../ui';
import { RAIO, Titulo } from './pecas';

/** 22/12 — os cards vivos da Início nova: cada um diz a coisa de agora e age ali mesmo. */

/** O card liso, na cor do tema: só o que tem cor própria chama atenção. */
function Vivo({ children, onPress, rotulo }: { children: ReactNode; onPress?: () => void; rotulo?: string }) {
  const corpo = <Card glass style={{ borderRadius: RAIO, padding: 15, gap: 10 }}>{children}</Card>;
  return onPress
    ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }], opacity: pressed ? 0.94 : 1 })}>{corpo}</Pressable>
    : corpo;
}

/** A linha do tempo de hoje, com o "agora" andando. */
export function SeuDia({ entrada, onAbrir }: { entrada: EntradaPalco; onAbrir: () => void }) {
  const { palette } = useTheme();
  const dia = linhaDoDia(entrada);
  const ouro = corDaArea('hoje', palette).cor, solida = palette.claro ? '#FFFFFF' : '#1C1D21';
  // Só os dois próximos levam nome; o resto do dia são os pontos.
  const comNome = new Set([...dia.pontos.filter((p) => !p.passou), ...dia.pontos.filter((p) => p.passou).reverse()].slice(0, 2));
  const visiveis = dia.pontos.filter((p) => comNome.has(p));
  const falado = dia.pontos.length ? dia.pontos.map((p) => `${p.texto}, ${p.hora}${p.mais ? ` e mais ${p.mais}` : ''}`).join('; ') : 'nada com hora marcada';
  return (
    <Vivo onPress={onAbrir} rotulo={`Seu dia: ${falado}. Abrir o Hoje`}>
      <Titulo texto="Seu dia" cor={palette.textMuted} />
      {dia.pontos.length === 0 ? (
        <Text variant="body" color={palette.textMuted}>Nada com hora marcada hoje.</Text>
      ) : (
        <View style={styles.linha}>
          <View style={[styles.trilho, { backgroundColor: palette.selecaoBorda }]} />
          <View style={[styles.trilho, { right: undefined, width: `${dia.agora}%`, backgroundColor: ouro }]} />
          {dia.pontos.map((p) => {
            const { cor } = corDaArea(p.area, palette), i = visiveis.indexOf(p);
            // O nome usa o espaço livre até os vizinhos e, nas pontas, encosta na borda.
            const w = Math.min(46, Math.max(18, Math.min(p.x - (visiveis[i - 1]?.x ?? -60), (visiveis[i + 1]?.x ?? 160) - p.x) - 2));
            const lado = p.x < w / 2 ? 'left' : p.x > 100 - w / 2 ? 'right' : 'center';
            return (
              <View key={`${p.x}${p.texto}`} style={StyleSheet.absoluteFill}>
                {/* A bolinha é sólida: a linha não aparece por baixo. */}
                <View style={[styles.bola, { left: `${p.x}%`, borderColor: solida, backgroundColor: p.passou ? mistura(cor, solida, 0.5) : cor }]} />
                {i >= 0 && <View style={[styles.nome, { opacity: p.passou ? 0.6 : 1, width: `${w}%`, left: `${lado === 'left' ? 0 : lado === 'right' ? 100 - w : p.x - w / 2}%` }]}>
                  <Text variant="caption" color={palette.text} numberOfLines={1} style={{ textAlign: lado }}>{p.texto}</Text>
                  <Text variant="micro" numberOfLines={1} style={{ textAlign: lado }}>{p.hora}{p.mais ? ` +${p.mais}` : ''}</Text>
                </View>}
              </View>
            );
          })}
          <View style={[styles.agora, { left: `${dia.agora}%`, backgroundColor: palette.text }]} />
          <View style={[styles.etiqueta, { left: `${Math.min(92, Math.max(8, dia.agora))}%`, backgroundColor: ouro }]}><Text variant="micro" color={palette.claro ? '#fff' : '#1D1605'} style={{ fontWeight: '700' }}>agora</Text></View>
        </View>
      )}
    </Vivo>
  );
}

/** Uma questão curta, respondida ali. Conta no desempenho e vai para o PC como qualquer outra. */
export function UmaRapida({ pairing, onAbrir }: { pairing: Pairing; onAbrir: () => void }) {
  const { palette } = useTheme();
  const { copia, prova, pronto } = useEstudo();
  const [n, setN] = useState(0);
  const [q, setQ] = useState<ReturnType<typeof perguntaRapida>>(null);
  const [marcou, setMarcou] = useState<number | null>(null);
  const pulos = useRef(0);
  // A pergunta fica parada na tela: só troca quando ele pede.
  useEffect(() => { if (pronto) { setQ(perguntaRapida(copia, pulos.current)); setMarcou(null); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [n, pronto]);
  if (!q) return null;
  // A cor é a da matéria: dá para saber o assunto antes de ler.
  const claro = palette.claro, tema = temaDe(q.tema), cor = corDaMateria(tema?.materia)[claro ? 'claro' : 'escuro'];
  const base = claro ? '#FFFFFF' : '#1C1D21', texto = claro ? '#1B1D22' : '#F4F4F6', fraco = `${texto}B8`;
  const certa = marcou === q.c;

  function responder(i: number) {
    if (marcou !== null || !q) return;
    setMarcou(i);
    if (i === q.c) void haptica.sucesso(); else void haptica.erro();
    void registrarSessao(pairing, corrigir({ id: `r-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, tipo: 'rapida', prova, questoes: [q] }, { [q.id]: i }));
  }
  function outra() { void haptica.leve(); pulos.current = marcou === null ? pulos.current + 1 : 0; setN((v) => v + 1); }

  return (
    <View style={[styles.rapida, { borderColor: `${cor}42` }]}>
      <LinearGradient colors={[mistura(base, cor, 0.26), mistura(base, cor, 0.1)]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.titulo}>
        <Text variant="label" color={fraco} style={{ flex: 1 }}>Uma rápida</Text>
        <Text variant="label" color={cor} numberOfLines={1} style={{ flexShrink: 1 }}>{tema?.nomeMateria}</Text>
        <Pressable onPress={outra} hitSlop={12} accessibilityRole="button" accessibilityLabel={marcou === null ? 'Trocar a pergunta' : 'Outra pergunta'}><Feather name="refresh-cw" size={15} color={fraco} /></Pressable>
      </View>
      <Text variant="bodyStrong" color={texto}>{q.e.replace(/\*+/g, '')}</Text>
      <View style={styles.opcoes}>
        {q.opcoes.map((i) => {
          const verde = marcou !== null && i === q.c, vermelha = marcou === i && !certa;
          return (
            <Pressable key={i} onPress={() => responder(i)} disabled={marcou !== null} accessibilityRole="button"
              accessibilityLabel={`${q.a[i]!.replace(/\*+/g, '')}${verde ? ', certa' : vermelha ? ', errada' : ''}`}
              style={({ pressed }) => [styles.opcao, { backgroundColor: verde ? '#2A9C65' : vermelha ? '#B8433F' : mistura(base, cor, 0.3), opacity: marcou !== null && !verde && !vermelha ? 0.5 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
              {verde || vermelha ? <Feather name={verde ? 'check' : 'x'} size={12} color="#fff" style={styles.marca} /> : null}
              <Text variant="label" color={verde || vermelha ? '#fff' : texto} style={{ textAlign: 'center', flexShrink: 1 }}>{q.a[i]!.replace(/\*+/g, '').replace(/\.$/, '')}</Text>
            </Pressable>
          );
        })}
      </View>
      {marcou !== null && (
        <Animated.View entering={FadeIn.duration(220)} style={{ gap: 8 }}>
          <Text variant="caption" color={texto} style={{ lineHeight: 18 }}>{q.x.replace(/\*+/g, '')}</Text>
          <View style={{ flexDirection: 'row', gap: 18 }}>
            <Pressable onPress={outra} hitSlop={10} accessibilityRole="button"><Text variant="label" color={cor}>Mais uma</Text></Pressable>
            <Pressable onPress={onAbrir} hitSlop={10} accessibilityRole="button"><Text variant="label" color={fraco}>Abrir o Estudo</Text></Pressable>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

/** O PC num card só: em que pé está, processador e memória; fechado, o botão de abrir. */
export function Computador({ frame, online, onAbrir, onAcordar }: { frame: TelemetryFrame | null; online: boolean; onAbrir: () => void; onAcordar: () => void }) {
  const { palette } = useTheme();
  const num = (k: string) => (online && typeof frame?.[k] === 'number' ? Math.round(frame[k] as number) : null);
  const cpu = num('cpu_pct'), ram = num('ram_pct'), temp = num('cpu_temp');
  return (
    <Vivo>
      <Titulo texto="Computador" cor={palette.textMuted} direita={temp === null ? undefined : `${temp}°C`} />
      <EstadoPcLinha />
      {cpu !== null || ram !== null ? (
        <Pressable onPress={onAbrir} accessibilityRole="button" accessibilityLabel={`Processador ${cpu ?? 0}%, memória ${ram ?? 0}%. Abrir a aba PC`} style={{ flexDirection: 'row', gap: 14 }}>
          <Medida nome="Processador" v={cpu ?? 0} />
          <Medida nome="Memória" v={ram ?? 0} />
        </Pressable>
      ) : !online ? (
        <Pressable onPress={onAcordar} accessibilityRole="button" style={({ pressed }) => [styles.acordar, { backgroundColor: palette.primarySoft, opacity: pressed ? 0.8 : 1 }]}>
          <Feather name="power" size={15} color={palette.primary} /><Text variant="label" color={palette.primary}>Abrir o ELYSIUM no PC</Text>
        </Pressable>
      ) : null}
    </Vivo>
  );
}
function Medida({ nome, v }: { nome: string; v: number }) {
  const { palette } = useTheme();
  const cores = v >= 90 ? (['#FF9A7A', '#D4452F'] as const) : (['#8FC0FF', '#3F7FE0'] as const);
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <View style={styles.titulo}><Text variant="caption" style={{ flex: 1 }}>{nome}</Text><Text variant="label">{v}%</Text></View>
      <View style={[styles.barra, { backgroundColor: palette.selecaoBorda }]}><LinearGradient colors={cores} style={{ width: `${Math.max(3, v)}%`, height: '100%', borderRadius: 5 }} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  titulo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  linha: { height: 64, marginTop: 24 },
  trilho: { position: 'absolute', left: 0, right: 0, top: 7, height: 4, borderRadius: 2 },
  nome: { position: 'absolute', top: 23, gap: 2 },
  bola: { position: 'absolute', top: 0, width: 18, height: 18, marginLeft: -9, borderRadius: 9, borderWidth: 2 },
  agora: { position: 'absolute', top: 1, width: 3, height: 16, borderRadius: 2, marginLeft: -1 },
  etiqueta: { position: 'absolute', top: -22, width: 46, marginLeft: -23, alignItems: 'center', paddingVertical: 2, borderRadius: 8 },
  rapida: { borderRadius: RAIO, borderWidth: 1, padding: 14, gap: 11, overflow: 'hidden' },
  opcoes: { flexDirection: 'row', gap: 7 },
  opcao: { flex: 1, minHeight: 46, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  marca: { position: 'absolute', top: 5, right: 6 },
  acordar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: 22 },
  barra: { height: 8, borderRadius: 5, overflow: 'hidden' },
});
