import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation, Easing, FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradiente, Path, Stop, SvgXml } from 'react-native-svg';
import { Icone, type NomeDeIcone } from '../components/Icone';
import { Button, GradienteVivo, Text } from '../components/ui';
import { ceuDaHora, nivelUv, pontoCardeal, posicaoDoSol } from '../lib/ceu';
import { LugaresDoClima } from '../components/clima/Lugares';
import { climaDireto, climaDoAparelho, lerClima, SemClima, usarLugar } from '../lib/clima';
import type { Clima } from '../lib/rpc';
import type { Lugar } from '../lib/tempo';
import type { Pairing } from '../lib/pairing';
import { condicaoDoTempo, iconeTempo, type CondicaoTempo } from '../widgets/icones';

/**
 * 02/12 — a página de clima do celular. O dono: "uma página de clima completa; clico no clima da
 * Hoje (ou no widget) e abre, com animaçãozinha, na mesma vibe do player de música; e sempre
 * levando em conta o clima atual — tema e cor diferentes a depender do tempo".
 *
 * O fundo é o degradê da condição (gelado, calor, sol, noite, nublado, chuva, tempestade, neve,
 * neblina) com uma animação leve por cima (chuva caindo, sol, estrelas, nuvens, neve) que PARA
 * depois de 20 s sem toque (bateria) e com "reduzir movimento". Por baixo: agora, as próximas 24 h
 * num gráfico com a chance de chuva, os próximos dias e os detalhes.
 */

const OCIOSO_MS = 20_000;

export default function ClimaScreen({ pairing, visible, onClose }: { pairing: Pairing; visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [c, setC] = useState<Clima | null>(null);
  const [erro, setErro] = useState<'sem-cidade' | 'sem-rede' | null>(null);
  const [vivo, setVivo] = useState(true);
  const [lugares, setLugares] = useState(false);
  const ocioso = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (visible) void carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, pairing]);

  // 22/12: abre com a última leitura e troca pela nova quando ela chega (do PC ou direto da internet).
  const vez = useRef(0);
  const carregar = async () => {
    const n = ++vez.current;
    setErro(null);
    const guardado = await climaDoAparelho();
    if (guardado && n === vez.current) setC((x) => ((x?.em ?? 0) > guardado.em! ? x : guardado));
    try { const novo = await lerClima(pairing); if (n === vez.current) setC(novo); } catch (e) { if (n === vez.current) setErro(e instanceof SemClima ? e.motivo : 'sem-rede'); }
  };
  // Trocar de lugar responde na hora com a internet; o PC confirma por trás, com a medição das estações.
  const trocar = async (l: Lugar) => {
    const n = ++vez.current;
    setLugares(false); setErro(null); setC(null);
    await usarLugar(l);
    const direto = await climaDireto().catch(() => null);
    if (n !== vez.current) return;
    if (direto) setC(direto);
    void carregar();
  };

  // O fundo anima enquanto ele mexe; 20 s parado, para.
  const mexeu = () => {
    setVivo(true);
    if (ocioso.current) clearTimeout(ocioso.current);
    ocioso.current = setTimeout(() => setVivo(false), OCIOSO_MS);
  };
  useEffect(() => { if (visible) mexeu(); return () => { if (ocioso.current) clearTimeout(ocioso.current); }; }, [visible]);

  const cond: CondicaoTempo = c ? condicaoDoTempo(c.icone, c.descricao, new Date().getHours()) : 'nublado';
  // 09/12: o céu segue o sol de verdade (lib/ceu.ts) e a condição pinta por cima.
  const agora = new Date();
  const ceu = ceuDaHora(agora.getHours() * 60 + agora.getMinutes(), c?.nascer, c?.porDoSol, cond, c?.temperatura ?? 20);
  const v = { texto: ceu.texto, suave: ceu.suave };
  const claro = v.texto !== '#FFFFFF';
  const vidro = claro ? 'rgba(255,255,255,0.38)' : 'rgba(6,18,38,0.24)';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1 }} onTouchStart={mexeu}>
        <GradienteVivo fundo={ceu.fundo} brilho={ceu.brilho} forca={0.6} duracaoMs={12_000} ativo={visible && vivo} style={StyleSheet.absoluteFill} />
        {c && <FundoDoTempo cond={cond} ativo={visible && vivo} cor={v.texto} />}

        <View style={[styles.cabeca, { paddingTop: insets.top + 8 }]}>
          <View style={{ flex: 1, flexDirection: 'row' }}>
            <Pressable onPress={() => setLugares(true)} accessibilityRole="button" accessibilityLabel={`${c?.cidade ?? 'Clima'}. Trocar de lugar`}
              style={({ pressed }) => [styles.lugar, { backgroundColor: vidro, opacity: pressed ? 0.7 : 1 }]}>
              <Icone name="map-pin" size={15} color={v.suave} />
              <Text variant="label" color={v.texto} style={{ flexShrink: 1 }} numberOfLines={1}>{c?.cidade ?? 'Escolher lugar'}</Text>
              <Icone name="repeat" size={13} color={v.suave} />
            </Pressable>
          </View>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Fechar a previsão">
            <Icone name="chevron-down" size={28} color={v.texto} />
          </Pressable>
        </View>

        {!c ? (
          <View style={styles.centro}>
            {erro === 'sem-cidade' ? <SemLugar texto={v.texto} suave={v.suave} onEscolher={() => setLugares(true)} />
              : erro ? <SemInternet texto={v.texto} suave={v.suave} onTentar={() => { void carregar(); }} />
                : <ActivityIndicator color={v.texto} />}
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32, gap: 16 }} showsVerticalScrollIndicator={false}>
            <Animated.View entering={FadeInDown.duration(380)} style={styles.agora}>
              <SvgXml xml={iconeTempo(cond, v.texto, 96)} width={84} height={84} />
              <Text variant="display" color={v.texto} style={styles.graus}>{Math.round(c.temperatura)}°</Text>
              <Text variant="heading" color={v.texto}>{c.descricao.charAt(0).toUpperCase() + c.descricao.slice(1)}</Text>
              <Text variant="body" color={v.suave}>
                máx {Math.round(c.max)}° · mín {Math.round(c.min)}°{typeof c.sensacao === 'number' ? ` · sensação ${Math.round(c.sensacao)}°` : ''}
              </Text>
              {c.em ? (
                <Pressable onPress={() => { void carregar(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="Atualizar o clima" style={[styles.linha, { marginTop: 6 }]}>
                  <Icone name={erro ? 'cloud-off' : 'refresh-cw'} size={12} color={v.suave} />
                  <Text variant="caption" color={v.suave}>{erro ? 'Sem internet · ' : ''}Atualizado às {horaDe(c.em)}</Text>
                </Pressable>
              ) : null}
            </Animated.View>

            <Animated.View entering={FadeInDown.duration(380).delay(80)} style={[styles.cartao, { backgroundColor: vidro }]}>
              <Text variant="label" color={v.suave}>Próximas horas</Text>
              <Grafico horas={c.dia24 ?? c.horas ?? []} texto={v.texto} suave={v.suave} />
            </Animated.View>

            {(c.dias?.length ?? 0) > 0 && (
              <Animated.View entering={FadeInDown.duration(380).delay(160)} style={[styles.cartao, { backgroundColor: vidro }]}>
                <Text variant="label" color={v.suave}>Próximos dias</Text>
                <Dias c={c} texto={v.texto} suave={v.suave} />
              </Animated.View>
            )}

            {c.nascer && c.porDoSol && (
              <Animated.View entering={FadeInDown.duration(380).delay(240)} style={[styles.cartao, { backgroundColor: vidro }]}>
                <Text variant="label" color={v.suave}>Sol</Text>
                <ArcoDoSol nascer={c.nascer} por={c.porDoSol} agoraMin={agora.getHours() * 60 + agora.getMinutes()} texto={v.texto} suave={v.suave} />
              </Animated.View>
            )}

            <Animated.View entering={FadeInDown.duration(380).delay(300)} style={styles.grade}>
              {typeof c.sensacao === 'number' && (
                <Detalhe icone="thermometer" rotulo="Sensação" valor={`${Math.round(c.sensacao)}°`} fundo={vidro} texto={v.texto} suave={v.suave}
                  nota={Math.abs(c.sensacao - c.temperatura) < 1.5 ? 'igual à temperatura' : c.sensacao > c.temperatura ? 'parece mais quente' : 'parece mais frio'} />
              )}
              {typeof c.uv === 'number' && (
                <Detalhe icone="sun" rotulo="Índice UV" valor={`${Math.round(c.uv)}`} fundo={vidro} texto={v.texto} suave={v.suave} nota={nivelUv(c.uv)}>
                  <View style={[styles.trilhaUv, { backgroundColor: `${v.texto}22` }]}>
                    <View style={[styles.marcaUv, { left: `${Math.min(100, (c.uv / 11) * 100)}%`, backgroundColor: v.texto }]} />
                  </View>
                </Detalhe>
              )}
              {typeof c.ventoKmh === 'number' && (
                <Detalhe icone="wind" rotulo="Vento" valor={`${Math.round(c.ventoKmh)} km/h`} fundo={vidro} texto={v.texto} suave={v.suave}
                  nota={typeof c.ventoDir === 'number' ? `vem do ${pontoCardeal(c.ventoDir)}` : undefined}>
                  {typeof c.ventoDir === 'number' && <Bussola graus={c.ventoDir} texto={v.texto} suave={v.suave} />}
                </Detalhe>
              )}
              {typeof c.umidade === 'number' && (
                <Detalhe icone="droplet" rotulo="Umidade" valor={`${Math.round(c.umidade)}%`} fundo={vidro} texto={v.texto} suave={v.suave}
                  nota={c.umidade >= 80 ? 'ar bem úmido' : c.umidade <= 30 ? 'ar seco, beba água' : 'confortável'} />
              )}
            </Animated.View>
          </ScrollView>
        )}
      </View>
      <LugaresDoClima pairing={pairing} visivel={lugares} onFechar={() => setLugares(false)} onUsar={(l) => { void trocar(l); }} />
    </Modal>
  );
}

const horaDe = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// ── quando falta alguma coisa ───────────────────────────────────────────────────

function SemInternet({ texto, suave, onTentar }: { texto: string; suave: string; onTentar: () => void }) {
  return (
    <View style={styles.aviso}>
      <SvgXml xml={iconeTempo('nublado', texto, 72)} width={72} height={72} />
      <Text variant="heading" color={texto} style={styles.meio}>Não consegui o tempo agora</Text>
      <Text variant="body" color={suave} style={styles.meio}>Confira a internet do celular e tente de novo.</Text>
      <Button title="Tentar de novo" onPress={onTentar} />
    </View>
  );
}

/** Ninguém contou o lugar ainda: ele escolhe aqui e o clima passa a funcionar sozinho. */
function SemLugar({ texto, suave, onEscolher }: { texto: string; suave: string; onEscolher: () => void }) {
  return (
    <View style={styles.aviso}>
      <Text variant="heading" color={texto} style={styles.meio}>De onde você quer ver o tempo?</Text>
      <Text variant="body" color={suave} style={styles.meio}>Escolha o bairro ou a cidade. Funciona mesmo com o PC desligado.</Text>
      <Button title="Escolher lugar" icone="map-pin" onPress={onEscolher} />
    </View>
  );
}

// ── as próximas horas ───────────────────────────────────────────────────────────

const COL = 52;
const ALT = 92;

function Grafico({ horas, texto, suave }: { horas: NonNullable<Clima['dia24']>; texto: string; suave: string }) {
  const pts = useMemo(() => {
    if (!horas.length) return [];
    const ts = horas.map((h) => h.temp);
    const lo = Math.min(...ts) - 1, hi = Math.max(...ts) + 1;
    return horas.map((h, i) => ({ x: i * COL + COL / 2, y: 22 + (1 - (h.temp - lo) / (hi - lo || 1)) * (ALT - 40) }));
  }, [horas]);
  if (!horas.length) return <Text variant="caption" color={suave}>Sem previsão por hora.</Text>;
  // Curva suave: cada trecho com controles no meio do caminho.
  let linha = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], mx = (a.x + b.x) / 2;
    linha += ` C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
  }
  const area = `${linha} L ${pts[pts.length - 1].x} ${ALT} L ${pts[0].x} ${ALT} Z`;
  const largura = horas.length * COL;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{ width: largura }}>
        <View style={{ height: ALT }}>
          <Svg width={largura} height={ALT}>
            <Defs>
              <SvgGradiente id="area" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={texto} stopOpacity={0.32} />
                <Stop offset="1" stopColor={texto} stopOpacity={0} />
              </SvgGradiente>
            </Defs>
            <Path d={area} fill="url(#area)" />
            <Path d={linha} stroke={texto} strokeWidth={2.2} fill="none" strokeLinecap="round" />
          </Svg>
          {pts.map((p, i) => (
            <Text key={i} variant="caption" color={texto} style={[styles.tempPonto, { left: p.x - COL / 2, top: p.y - 20 }]}>{Math.round(horas[i].temp)}°</Text>
          ))}
        </View>
        <View style={{ flexDirection: 'row' }}>
          {horas.map((h, i) => {
            const prob = h.chuvaProb ?? (h.chuva ? 60 : 0);
            return (
              <View key={i} style={{ width: COL, alignItems: 'center', gap: 4 }}>
                <SvgXml xml={iconeTempo(condicaoDoTempo(h.icone, h.chuva ? 'chuva' : '', h.hora), texto)} width={20} height={20} />
                <View style={styles.trilhaChuva}>
                  <View style={[styles.barraChuva, { height: `${Math.max(4, prob)}%`, backgroundColor: prob >= 30 ? '#7CC6FF' : `${texto}55` }]} />
                </View>
                <Text variant="caption" color={prob >= 30 ? texto : suave} style={{ fontSize: 11 }}>{prob ? `${Math.round(prob)}%` : ' '}</Text>
                <Text variant="caption" color={suave} style={{ fontSize: 11 }}>{String(h.hora).padStart(2, '0')}h</Text>
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

// ── os próximos dias ────────────────────────────────────────────────────────────

function nomeDoDia(data: string, i: number): string {
  if (i === 0) return 'Amanhã';
  const [a, m, d] = data.split('-').map(Number);
  const s = new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function Dias({ c, texto, suave }: { c: Clima; texto: string; suave: string }) {
  const dias = c.dias ?? [];
  const lo = Math.min(c.min, ...dias.map((d) => d.min));
  const hi = Math.max(c.max, ...dias.map((d) => d.max));
  const esc = (t: number) => ((t - lo) / (hi - lo || 1)) * 100;
  return (
    <View style={{ gap: 10 }}>
      {dias.map((d, i) => (
        <View key={d.data} style={styles.dia}>
          <Text variant="body" color={texto} style={{ width: 84 }} numberOfLines={1}>{nomeDoDia(d.data, i)}</Text>
          <SvgXml xml={iconeTempo(condicaoDoTempo(d.icone, '', 12), texto)} width={22} height={22} />
          <Text variant="caption" color={(d.chuvaProb ?? 0) >= 30 ? '#BFE6FF' : suave} style={{ width: 36, textAlign: 'right' }}>
            {(d.chuvaProb ?? 0) >= 10 ? `${Math.round(d.chuvaProb!)}%` : ''}
          </Text>
          <Text variant="caption" color={suave} style={{ width: 30, textAlign: 'right' }}>{Math.round(d.min)}°</Text>
          <View style={[styles.faixa, { backgroundColor: `${texto}22` }]}>
            <LinearGradient colors={['#7CC6FF', '#FFB347']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={[styles.faixaCheia, { left: `${esc(d.min)}%`, width: `${Math.max(6, esc(d.max) - esc(d.min))}%` }]} />
          </View>
          <Text variant="label" color={texto} style={{ width: 30 }}>{Math.round(d.max)}°</Text>
        </View>
      ))}
    </View>
  );
}

function Detalhe({ icone, rotulo, valor, fundo, texto, suave, nota, children }: {
  icone: NomeDeIcone; rotulo: string; valor: string; fundo: string; texto: string; suave: string; nota?: string; children?: React.ReactNode;
}) {
  return (
    <View style={[styles.detalhe, { backgroundColor: fundo }]}>
      <View style={styles.linha}><Icone name={icone} size={14} color={suave} /><Text variant="caption" color={suave}>{rotulo}</Text></View>
      <View style={[styles.linha, { justifyContent: 'space-between' }]}>
        <Text variant="heading" color={texto} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flexShrink: 1, fontSize: 19 }}>{valor}</Text>
        {children}
      </View>
      {nota && <Text variant="caption" color={suave} numberOfLines={1}>{nota}</Text>}
    </View>
  );
}

/** 09/12: o arco do dia com o sol onde ele está agora (de noite, o arco apagado). */
function ArcoDoSol({ nascer, por, agoraMin, texto, suave }: { nascer: string; por: string; agoraMin: number; texto: string; suave: string }) {
  const t = posicaoDoSol(agoraMin, nascer, por);
  // Quadrática de (20,96) a (280,96) com controle em (150,-24): o ponto em t.
  const ponto = (k: number) => ({ x: (1 - k) ** 2 * 20 + 2 * (1 - k) * k * 150 + k * k * 280, y: (1 - k) ** 2 * 96 + 2 * (1 - k) * k * -24 + k * k * 96 });
  const sol = t === null ? null : ponto(t);
  let feito = '';
  if (t !== null) {
    feito = 'M 20 96';
    for (let i = 1; i <= 24; i++) { const p = ponto((t * i) / 24); feito += ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }
  }
  return (
    <View>
      <Svg width="100%" height={104} viewBox="0 0 300 104">
        <Line x1={8} y1={96} x2={292} y2={96} stroke={suave} strokeWidth={1} strokeOpacity={0.5} />
        <Path d="M 20 96 Q 150 -24 280 96" stroke={texto} strokeOpacity={0.35} strokeWidth={1.5} strokeDasharray="4 5" fill="none" />
        {feito ? <Path d={feito} stroke={texto} strokeWidth={2} fill="none" strokeLinecap="round" /> : null}
        {sol && <Circle cx={sol.x} cy={sol.y} r={11} fill="#FFE89A" opacity={0.35} />}
        {sol && <Circle cx={sol.x} cy={sol.y} r={6} fill="#FFE89A" />}
      </Svg>
      <View style={[styles.linha, { justifyContent: 'space-between' }]}>
        <View style={styles.linha}><Icone name="sunrise" size={13} color={suave} /><Text variant="caption" color={texto}>{nascer}</Text></View>
        <Text variant="caption" color={suave}>{t === null ? 'o sol já se pôs' : `${Math.round((1 - t) * 100)}% do dia pela frente`}</Text>
        <View style={styles.linha}><Text variant="caption" color={texto}>{por}</Text><Icone name="sunset" size={13} color={suave} /></View>
      </View>
    </View>
  );
}

/** A seta aponta para onde o vento vai (vem de `graus`). */
function Bussola({ graus, texto, suave }: { graus: number; texto: string; suave: string }) {
  return (
    <View style={[styles.bussola, { borderColor: `${suave}` }]}>
      <Text variant="caption" color={suave} style={styles.norte}>N</Text>
      <View style={{ transform: [{ rotate: `${graus + 180}deg` }] }}>
        <Icone name="navigation-2" size={16} color={texto} />
      </View>
    </View>
  );
}

// ── o fundo animado ─────────────────────────────────────────────────────────────

/** Um número "aleatório" fixo por índice (o desenho não pula a cada render). */
const sorte = (i: number, s: number) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };

function FundoDoTempo({ cond, ativo, cor }: { cond: CondicaoTempo; ativo: boolean; cor: string }) {
  const { width, height } = useWindowDimensions();
  const chuva = cond === 'chuva' || cond === 'tempestade';
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {chuva && Array.from({ length: cond === 'tempestade' ? 26 : 20 }, (_, i) => (
        <Queda key={i} i={i} ativo={ativo} altura={height} x={sorte(i, 1) * width} dur={700 + sorte(i, 2) * 500} estilo={[styles.gota, { backgroundColor: `${cor}66` }]} />
      ))}
      {cond === 'neve' && Array.from({ length: 18 }, (_, i) => (
        <Queda key={i} i={i} ativo={ativo} altura={height} x={sorte(i, 1) * width} dur={5000 + sorte(i, 2) * 4000} balanca estilo={[styles.floco, { backgroundColor: cor === '#FFFFFF' ? '#FFFFFFCC' : '#FFFFFF' }]} />
      ))}
      {cond === 'noite' && Array.from({ length: 26 }, (_, i) => (
        <Estrela key={i} i={i} ativo={ativo} x={sorte(i, 3) * width} y={sorte(i, 4) * height * 0.6} />
      ))}
      {cond === 'sol' && <Sol ativo={ativo} largura={width} />}
      {(cond === 'nublado' || cond === 'neblina' || chuva) && [0, 1, 2].map((i) => (
        <Nuvem key={i} i={i} ativo={ativo} largura={width} y={60 + i * 110 + sorte(i, 5) * 40} cor={cor} />
      ))}
      {chuva && Array.from({ length: 7 }, (_, i) => (
        <GotaNoVidro key={`v${i}`} i={i} ativo={ativo} altura={height} x={sorte(i, 12) * width} />
      ))}
      {cond === 'tempestade' && <Relampago ativo={ativo} />}
    </View>
  );
}

function useRepete(ativo: boolean, v: SharedValue<number>, inicio: (v: SharedValue<number>) => void) {
  useEffect(() => {
    if (!ativo) { cancelAnimation(v); return; }
    inicio(v);
    return () => cancelAnimation(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo]);
}

function Queda({ i, ativo, altura, x, dur, estilo, balanca }: { i: number; ativo: boolean; altura: number; x: number; dur: number; estilo: object; balanca?: boolean }) {
  const t = useSharedValue(sorte(i, 6));
  useRepete(ativo, t, (v) => {
    v.value = withSequence(
      withTiming(1, { duration: dur * (1 - v.value), easing: Easing.linear, reduceMotion: ReduceMotion.System }),
      withRepeat(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: dur, easing: Easing.linear, reduceMotion: ReduceMotion.System })), -1, false),
    );
  });
  const s = useAnimatedStyle(() => ({
    transform: [
      { translateX: x + (balanca ? Math.sin(t.value * Math.PI * 4 + i) * 10 : -t.value * 40) },
      { translateY: -40 + t.value * (altura + 80) },
      { rotate: balanca ? '0deg' : '14deg' },
    ],
  }));
  return <Animated.View style={[estilo, s]} />;
}

/** 09/12: gotas paradas no vidro que de vez em quando escorrem — devagar, poucas. */
function GotaNoVidro({ i, ativo, altura, x }: { i: number; ativo: boolean; altura: number; x: number }) {
  const t = useSharedValue(0);
  const y0 = sorte(i, 13) * altura * 0.7;
  useRepete(ativo, t, (v) => {
    v.value = withDelay(sorte(i, 14) * 6000, withRepeat(withSequence(
      withTiming(0, { duration: 0 }),
      withTiming(0.04, { duration: 2600 + sorte(i, 15) * 3000, easing: Easing.linear, reduceMotion: ReduceMotion.System }),
      withTiming(1, { duration: 2200 + sorte(i, 16) * 1400, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.System }),
    ), -1, false));
  });
  const tam = 5 + sorte(i, 17) * 5;
  const s = useAnimatedStyle(() => ({ transform: [{ translateY: y0 + t.value * altura * 0.5 }], opacity: 1 - t.value * 0.8 }));
  return <Animated.View style={[styles.gotaVidro, { left: x, width: tam, height: tam * 1.25, borderRadius: tam }, s]} />;
}

function Estrela({ i, ativo, x, y }: { i: number; ativo: boolean; x: number; y: number }) {
  const o = useSharedValue(0.3 + sorte(i, 7) * 0.5);
  useRepete(ativo, o, (v) => { v.value = withDelay(sorte(i, 8) * 2000, withRepeat(withTiming(0.15, { duration: 1400 + sorte(i, 9) * 1800, reduceMotion: ReduceMotion.System }), -1, true)); });
  const tam = 1.5 + sorte(i, 10) * 2;
  const s = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ position: 'absolute', left: x, top: y, width: tam, height: tam, borderRadius: tam, backgroundColor: '#fff' }, s]} />;
}

function Sol({ ativo, largura }: { ativo: boolean; largura: number }) {
  const g = useSharedValue(0);
  const p = useSharedValue(0);
  useRepete(ativo, g, (v) => { v.value = withRepeat(withTiming(360, { duration: 60_000, easing: Easing.linear, reduceMotion: ReduceMotion.System }), -1, false); });
  useRepete(ativo, p, (v) => { v.value = withRepeat(withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }), -1, true); });
  const raios = useAnimatedStyle(() => ({ transform: [{ rotate: `${g.value}deg` }] }));
  const brilho = useAnimatedStyle(() => ({ opacity: 0.35 + p.value * 0.25, transform: [{ scale: 1 + p.value * 0.08 }] }));
  const lado = 300;
  return (
    <View style={{ position: 'absolute', top: -110, left: largura - 190, width: lado, height: lado }}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: lado / 2, backgroundColor: '#FFE89A' }, brilho]} />
      <Animated.View style={[StyleSheet.absoluteFill, raios]}>
        <SvgXml xml={iconeTempo('sol', '#FFF6D0', 24)} width={lado} height={lado} opacity={0.35} />
      </Animated.View>
    </View>
  );
}

function Nuvem({ i, ativo, largura, y, cor }: { i: number; ativo: boolean; largura: number; y: number; cor: string }) {
  const t = useSharedValue(sorte(i, 11));
  useRepete(ativo, t, (v) => { v.value = withRepeat(withTiming(v.value > 0.5 ? 0 : 1, { duration: 22_000 + i * 6000, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }), -1, true); });
  const lado = 220 + i * 40;
  const s = useAnimatedStyle(() => ({ transform: [{ translateX: -lado * 0.4 + t.value * (largura - lado * 0.2) }] }));
  return (
    <Animated.View style={[{ position: 'absolute', top: y, width: lado, height: lado * 0.6, opacity: 0.12 + i * 0.03 }, s]}>
      <SvgXml xml={iconeTempo('nublado', cor === '#FFFFFF' ? '#FFFFFF' : '#FFFFFF')} width={lado} height={lado * 0.6} />
    </Animated.View>
  );
}

function Relampago({ ativo }: { ativo: boolean }) {
  const o = useSharedValue(0);
  useRepete(ativo, o, (v) => {
    v.value = withRepeat(withSequence(
      withTiming(0, { duration: 5200 }), withTiming(0.28, { duration: 70 }), withTiming(0, { duration: 120 }), withTiming(0.18, { duration: 60 }), withTiming(0, { duration: 260 }),
    ), -1, false);
  });
  const s = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff' }, s]} />;
}

const styles = StyleSheet.create({
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingBottom: 8 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  aviso: { alignItems: 'center', gap: 12 },
  meio: { textAlign: 'center' },
  lugar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, borderRadius: 20, paddingHorizontal: 14, flexShrink: 1 },
  agora: { alignItems: 'center', paddingVertical: 12, gap: 2 },
  graus: { fontSize: 84, lineHeight: 92, fontWeight: '200' },
  cartao: { borderRadius: 24, padding: 16, gap: 12 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  detalhe: { flexGrow: 1, flexBasis: '45%', borderRadius: 20, padding: 14, gap: 6 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tempPonto: { position: 'absolute', width: COL, textAlign: 'center', fontSize: 12, fontWeight: '600' },
  trilhaChuva: { width: 6, height: 26, borderRadius: 3, justifyContent: 'flex-end', overflow: 'hidden' },
  barraChuva: { width: 6, borderRadius: 3 },
  dia: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  faixa: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  faixaCheia: { position: 'absolute', top: 0, bottom: 0, borderRadius: 3 },
  gota: { position: 'absolute', width: 1.6, height: 22, borderRadius: 1 },
  floco: { position: 'absolute', width: 6, height: 6, borderRadius: 3 },
  gotaVidro: { position: 'absolute', top: 0, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.45)' },
  trilhaUv: { width: 56, height: 6, borderRadius: 3 },
  marcaUv: { position: 'absolute', top: -2, width: 4, height: 10, borderRadius: 2, marginLeft: -2 },
  bussola: { width: 34, height: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  norte: { position: 'absolute', top: -1, fontSize: 8, lineHeight: 10 },
});
