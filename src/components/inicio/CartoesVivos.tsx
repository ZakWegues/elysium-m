import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient as Grad, Stop, SvgXml } from 'react-native-svg';
import { registrarSessao, useEstudo } from '../../lib/estudoLocal';
import { corrigir, perguntaRapida, temaDe } from '../../lib/estudoSessao';
import { mistura } from '../../lib/ceu';
import { haptica } from '../../lib/haptica';
import type { Tam } from '../../lib/gradeInicio';
import { agendaDeHoje, CORES_DA_CENA, LUZ_DA_CENA, type EntradaPalco } from '../../lib/palco';
import { ARTES, corDaMateria } from '../../lib/palcoArte';
import type { Pairing } from '../../lib/pairing';
import type { TelemetryFrame } from '../../lib/telemetry';
import { corDaArea, useTheme } from '../../theme';
import { Card, Sheet, Text } from '../ui';
import { Colorido, RAIO, Titulo, usePele } from './pecas';

/** 22/12 — os cards vivos da Início nova: cada um diz a coisa de agora e age ali mesmo. */

/** O card liso, na cor do tema: só o que tem cor própria chama atenção. `cheio` ocupa o tamanho dado pela grade. */
function Vivo({ children, onPress, rotulo, cheio, style }: { children: ReactNode; onPress?: () => void; rotulo?: string; cheio?: boolean; style?: StyleProp<ViewStyle> }) {
  const corpo = <Card glass style={[{ borderRadius: RAIO, padding: 14, gap: 10 }, cheio && { flex: 1 }, style]}>{children}</Card>;
  return onPress
    ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo} style={({ pressed }) => ({ ...(cheio ? { flex: 1 } : {}), transform: [{ scale: pressed ? 0.985 : 1 }], opacity: pressed ? 0.94 : 1 })}>{corpo}</Pressable>
    : corpo;
}

/** O que tem hora hoje: o próximo em destaque; maior, a lista toda, com os nomes inteiros. */
export function SeuDia({ entrada, tam, onAbrir }: { entrada: EntradaPalco; tam: Tam; onAbrir: () => void }) {
  const { palette } = useTheme();
  const itens = agendaDeHoje(entrada), vem = itens.filter((i) => !i.passou), prox = vem[0];
  const ouro = corDaArea('hoje', palette).cor;
  const falado = itens.length ? itens.map((i) => `${i.hora}, ${i.texto}`).join('; ') : 'nada com hora marcada';
  const props = { onPress: onAbrir, rotulo: `Seu dia: ${falado}. Abrir o Hoje` };
  // Um traço por compromisso: apagado o que já foi, aceso o que vem.
  const tracos = itens.length > 1 && (
    <View style={{ flexDirection: 'row', gap: 5 }}>
      {itens.map((i) => <View key={i.id} style={{ flex: 1, maxWidth: 44, height: 6, borderRadius: 3, backgroundColor: i.passou ? palette.selecaoBorda : corDaArea(i.area, palette).cor }} />)}
    </View>
  );
  const vazio = itens.length ? 'Tudo feito por hoje' : 'Dia livre';
  if (tam === 'p' || tam === 'l') {
    return (
      <Vivo {...props} cheio style={{ justifyContent: 'space-between' }}>
        {prox ? (
          <View style={tam === 'l' ? { flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 } : { flex: 1, justifyContent: 'center' }}>
            <Text variant="numero" color={ouro} style={{ fontSize: tam === 'l' ? 32 : 25, lineHeight: tam === 'l' ? 38 : 30 }}>{prox.hora}</Text>
            <Text variant="bodyStrong" color={palette.text} numberOfLines={tam === 'l' ? 3 : 2} adjustsFontSizeToFit minimumFontScale={0.75} style={tam === 'l' ? { flex: 1 } : { fontSize: 13.5, lineHeight: 18 }}>{prox.texto}</Text>
          </View>
        ) : <View style={{ flex: 1, justifyContent: 'center' }}><Text variant="subheading" color={palette.text} style={{ fontWeight: '700' }}>{vazio}</Text></View>}
        {tracos}
      </Vivo>
    );
  }
  // Cabe tudo no completo; no alto, os três que vêm.
  const mostra = tam === 'm' ? (vem.length ? vem : itens).slice(0, 3) : itens;
  return (
    <Vivo {...props} cheio={tam === 'm'}>
      <Titulo texto="Seu dia" cor={palette.textMuted} />
      {!mostra.length ? <Text variant="subheading" color={palette.text} style={{ fontWeight: '700' }}>{vazio}</Text> : mostra.map((i) => (
        <View key={i.id} style={[tam === 'm' ? { gap: 0 } : { flexDirection: 'row', gap: 12 }, { opacity: i.passou ? 0.55 : 1 }]}>
          <Text variant="numero" color={i === prox ? ouro : palette.textMuted} style={{ fontSize: tam === 'm' ? 14 : 16, lineHeight: 21, minWidth: tam === 'm' ? 0 : 54 }}>{i.hora}</Text>
          <Text variant={i === prox ? 'bodyStrong' : 'body'} color={palette.text} numberOfLines={tam === 'm' ? 2 : undefined} adjustsFontSizeToFit={tam === 'm'} minimumFontScale={0.8} style={{ flex: tam === 'm' ? undefined : 1, lineHeight: 21, textDecorationLine: i.passou ? 'line-through' : 'none' }}>{i.texto}</Text>
        </View>
      ))}
    </Vivo>
  );
}

/** Uma questão curta, respondida ali. Conta no desempenho e vai para o PC como qualquer outra. */
export function UmaRapida({ pairing, tam, onAbrir }: { pairing: Pairing; tam: Tam; onAbrir: () => void }) {
  const [aberta, setAberta] = useState(false);
  if (tam === 'a') return <Questao pairing={pairing} onAbrir={onAbrir} />;
  return <Convite tam={tam} aberta={aberta} onAbrir={() => setAberta(true)}>
    <Sheet visivel={aberta} onFechar={() => setAberta(false)}><Questao pairing={pairing} onAbrir={() => { setAberta(false); onAbrir(); }} /></Sheet>
  </Convite>;
}

/** Pequena ou alta: a matéria do dia e o desenho; tocar abre a pergunta numa folha. */
function Convite({ tam, aberta, onAbrir, children }: { tam: Tam; aberta: boolean; onAbrir: () => void; children: ReactNode }) {
  const { copia, pronto } = useEstudo();
  const materia = useMemo(() => { const q = pronto ? perguntaRapida(copia, 0) : null; return q ? temaDe(q.tema)?.nomeMateria : undefined; }, [pronto, aberta]); // eslint-disable-line react-hooks/exhaustive-deps
  const lado = tam === 'm' ? 118 : 78, { forte, fraco } = usePele();
  return (
    <>
      <Colorido cores={CORES_DA_CENA.estudo} luz={LUZ_DA_CENA.estudo} onPress={onAbrir} rotulo={`Uma pergunta rápida${materia ? ` de ${materia}` : ''}. Responder`} style={{ justifyContent: 'flex-end', gap: 2 }}
        fundo={<View style={{ position: 'absolute', right: tam === 'm' ? 14 : 2, top: tam === 'm' ? 14 : 0 }} pointerEvents="none"><SvgXml xml={ARTES.cartas} width={lado} height={lado} /></View>}>
        <Text variant="label" color={forte} style={{ fontSize: tam === 'm' ? 19 : 15, lineHeight: tam === 'm' ? 24 : 19, fontWeight: '700' }}>Uma rápida</Text>
        {materia ? <Text variant="caption" color={fraco} numberOfLines={1} adjustsFontSizeToFit>{materia}</Text> : null}
      </Colorido>
      {children}
    </>
  );
}

function Questao({ pairing, onAbrir }: { pairing: Pairing; onAbrir: () => void }) {
  const { palette } = useTheme();
  const { basico } = usePele();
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
  const base = basico ? palette.surface : claro ? '#FFFFFF' : '#1C1D21', texto = claro ? '#1B1D22' : '#F4F4F6', fraco = `${texto}B8`;
  const certa = marcou === q.c;

  function responder(i: number) {
    if (marcou !== null || !q) return;
    setMarcou(i);
    if (i === q.c) void haptica.sucesso(); else void haptica.erro();
    void registrarSessao(pairing, corrigir({ id: `r-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, tipo: 'rapida', prova, questoes: [q] }, { [q.id]: i }));
  }
  function outra() { void haptica.leve(); pulos.current = marcou === null ? pulos.current + 1 : 0; setN((v) => v + 1); }

  return (
    <View style={[styles.rapida, { borderColor: basico ? palette.border : `${cor}42` }]}>
      <LinearGradient colors={[mistura(base, cor, basico ? 0 : 0.26), mistura(base, cor, basico ? 0 : 0.1)]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.titulo}>
        <Text variant="label" color={fraco} style={{ flex: 1 }}>Uma rápida</Text>
        <Text variant="label" color={cor} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ flexShrink: 1 }}>{tema?.nomeMateria}</Text>
        <Pressable onPress={outra} hitSlop={12} accessibilityRole="button" accessibilityLabel={marcou === null ? 'Trocar a pergunta' : 'Outra pergunta'}><Feather name="refresh-cw" size={15} color={fraco} /></Pressable>
      </View>
      <Text variant="bodyStrong" color={texto}>{q.e.replace(/\*+/g, '')}</Text>
      <View style={styles.opcoes}>
        {q.opcoes.map((i) => {
          const verde = marcou !== null && i === q.c, vermelha = marcou === i && !certa;
          return (
            <Pressable key={i} onPress={() => responder(i)} disabled={marcou !== null} accessibilityRole="button"
              accessibilityLabel={`${q.a[i]!.replace(/\*+/g, '')}${verde ? ', certa' : vermelha ? ', errada' : ''}`}
              style={({ pressed }) => [styles.opcao, { backgroundColor: verde ? '#2A9C65' : vermelha ? '#B8433F' : mistura(base, basico ? texto : cor, basico ? 0.08 : 0.3), opacity: marcou !== null && !verde && !vermelha ? 0.5 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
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

/** O PC num card só: processador e memória, com a temperatura; fechado, o botão de abrir. */
export function Computador({ frame, online, tam, onAbrir, onAcordar }: { frame: TelemetryFrame | null; online: boolean; tam: Tam; onAbrir: () => void; onAcordar: () => void }) {
  const { palette } = useTheme();
  const num = (k: string) => (online && typeof frame?.[k] === 'number' ? Math.round(frame[k] as number) : null);
  const cpu = num('cpu_pct'), ram = num('ram_pct'), temp = num('cpu_temp');
  const arte = (lado: number, apagado = false) => <View style={{ opacity: apagado ? 0.55 : 1 }}><SvgXml xml={ARTES.pc} width={lado} height={lado} /></View>;
  if (!online || (cpu === null && ram === null)) {
    const largo = tam === 'l';
    return (
      <Vivo cheio onPress={online ? onAbrir : onAcordar} rotulo={online ? 'Computador ligado. Abrir a aba PC' : 'Abrir o ELYSIUM no PC'} style={largo ? { flexDirection: 'row', alignItems: 'center' } : { justifyContent: 'space-between', gap: 2 }}>
        {arte(largo ? 72 : tam === 'm' ? 104 : 46, !online)}
        <Text variant="bodyStrong" color={online ? palette.text : palette.primary} style={{ flexShrink: 1, fontSize: tam === 'p' ? 13.5 : 15 }}>{online ? 'Lendo o PC' : tam === 'p' ? 'Abrir o PC' : 'Abrir o ELYSIUM no PC'}</Text>
      </Vivo>
    );
  }
  const lado = tam === 'p' ? 62 : tam === 'm' ? 70 : 72;
  const aneis = <><Anel nome="CPU" v={cpu ?? 0} lado={lado} /><Anel nome="RAM" v={ram ?? 0} lado={lado} /></>;
  return (
    <Vivo cheio onPress={onAbrir} rotulo={`Processador ${cpu ?? 0}%, memória ${ram ?? 0}%${temp === null ? '' : `, ${temp} graus`}. Abrir a aba PC`}
      style={tam === 'm' ? { justifyContent: 'space-between', alignItems: 'center' } : { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      {tam === 'l' && arte(78)}
      {tam === 'm' ? <><View>{arte(92)}</View><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch' }}>{aneis}</View></> : aneis}
      {tam === 'l' && temp !== null && <View style={{ alignItems: 'center' }}><Text variant="numero" style={{ fontSize: 24, lineHeight: 30 }}>{temp}°</Text><Text variant="caption">Calor</Text></View>}
    </Vivo>
  );
}
/** Um anel que enche: a conta no meio e o nome embaixo dela, sem palavra solta em volta. */
function Anel({ nome, v, lado }: { nome: string; v: number; lado: number }) {
  const { palette } = useTheme();
  const r = 42, volta = 2 * Math.PI * r, quente = v >= 90;
  return (
    <View style={{ width: lado, height: lado, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={lado} height={lado} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Defs><Grad id={`an${nome}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={quente ? '#FF9A7A' : '#8FC0FF'} /><Stop offset="1" stopColor={quente ? '#D4452F' : '#3F7FE0'} /></Grad></Defs>
        <Circle cx={50} cy={50} r={r} fill="none" stroke={palette.selecaoBorda} strokeWidth={11} />
        <Circle cx={50} cy={50} r={r} fill="none" stroke={`url(#an${nome})`} strokeWidth={11} strokeLinecap="round" strokeDasharray={[Math.max(0.03, Math.min(1, v / 100)) * volta, volta]} transform="rotate(-90 50 50)" />
      </Svg>
      <Text variant="numero" style={{ fontSize: 16, lineHeight: 20 }}>{v}%</Text>
      <Text variant="micro" style={{ fontSize: 11, lineHeight: 13 }}>{nome}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  titulo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rapida: { borderRadius: RAIO, borderWidth: 1, padding: 14, gap: 11, overflow: 'hidden' },
  opcoes: { flexDirection: 'row', gap: 7 },
  opcao: { flex: 1, minHeight: 46, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  marca: { position: 'absolute', top: 5, right: 6 },
});
