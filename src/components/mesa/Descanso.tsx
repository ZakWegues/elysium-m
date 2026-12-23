import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { SvgXml } from 'react-native-svg';
import { aoMudarClima, climaDoAparelho, lerClima } from '../../lib/clima';
import { useHoje } from '../../lib/hojeOffline';
import { proximoDeHoje, type FocoETimer, type MidiaMesa } from '../../lib/mesa';
import type { Bateria } from '../../lib/mesaNativo';
import type { Pairing } from '../../lib/pairing';
import { ARTES_DO_TEMPO, relogioArte, tempoDaInicio } from '../../lib/palcoArte';
import type { Clima } from '../../lib/tempo';
import { relogio } from '../../lib/treinoAtivo';
import { DESENHOS } from '../../lib/desenhos';
import { Text } from '../ui';
import { useAndamento } from './Andamento';

export function useHora(): Date {
  const [agora, setAgora] = useState(new Date());
  useEffect(() => {
    // Acorda na virada do minuto, não a cada segundo.
    let t: ReturnType<typeof setTimeout>;
    const proximo = () => { t = setTimeout(() => { setAgora(new Date()); proximo(); }, 60_000 - (Date.now() % 60_000) + 50); };
    proximo();
    return () => clearTimeout(t);
  }, []);
  return agora;
}

/** O tempo para o descanso: o guardado na hora e uma leitura nova ao abrir a Mesa. */
export function useClimaDaMesa(pairing: Pairing, ligado: boolean): Clima | null {
  const [c, setC] = useState<Clima | null>(null);
  useEffect(() => {
    if (!ligado) return;
    climaDoAparelho().then((x) => { if (x) setC((a) => a ?? x); }).catch(() => {});
    lerClima(pairing).then(setC).catch(() => {});
    return aoMudarClima(setC);
  }, [pairing, ligado]);
  return c;
}

function Linha({ xml, forte, texto }: { xml: string; forte: string; texto: string }) {
  return (
    <View style={styles.linha}>
      <SvgXml xml={xml} width={42} height={42} />
      <View style={{ flexShrink: 1 }}>
        <Text variant="subheading" color="#fff" numberOfLines={1} style={styles.forte}>{forte}</Text>
        <Text variant="caption" color="rgba(255,255,255,0.72)" numberOfLines={1}>{texto}</Text>
      </View>
    </View>
  );
}

const FIGURA = { treino: DESENHOS.haltere, foco: DESENHOS.alvo, timer: DESENHOS.cronometro } as const;

/**
 * O descanso (23/12): preto, o relógio cheio e o que interessa de longe — o que está correndo, o
 * tempo lá fora, o próximo compromisso e a música. Anda 1 px a cada minuto (a tela não marca), e
 * qualquer toque acorda — o toque não chega aos botões de baixo.
 */
export function Descanso({ midia, acento, deitado, aoAcordar, bateria, conectado, clima, pc }: {
  midia: MidiaMesa | null; acento: string; deitado: boolean; aoAcordar: () => void; bateria: Bateria | null; conectado: boolean; clima: Clima | null; pc: FocoETimer;
}) {
  const agora = useHora();
  const { copia } = useHoje();
  const andamento = useAndamento(pc, true);
  const m = agora.getMinutes(), min = agora.getHours() * 60 + m;
  const deslocar = { transform: [{ translateX: (m % 7) - 3 }, { translateY: (Math.floor(m / 7) % 7) - 3 }] };
  const data = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const proximo = proximoDeHoje(copia.painel, agora.getTime());
  const tempo = clima && tempoDaInicio(clima.icone, clima.descricao, min, clima.nascer, clima.porDoSol);
  const dois = (n: number) => String(n).padStart(2, '0');
  return (
    <Animated.View entering={FadeIn.duration(700)} exiting={FadeOut.duration(200)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.95)' }]}>
      <Pressable style={[StyleSheet.absoluteFill, styles.centro]} onPress={aoAcordar} accessibilityRole="button" accessibilityLabel="Acordar o Modo Mesa">
        <View style={[deslocar, deitado ? styles.deitado : styles.emPe]}>
          <View style={{ alignItems: 'center' }}>
            <Text variant="display" color="#fff" style={[styles.relogio, deitado && { fontSize: 104, lineHeight: 116 }]}>
              {dois(agora.getHours())}<Text variant="display" color={acento} style={[styles.relogio, deitado && { fontSize: 104, lineHeight: 116 }]}>:</Text>{dois(m)}
            </Text>
            <Text variant="body" color="rgba(255,255,255,0.72)">{data.charAt(0).toUpperCase() + data.slice(1)}</Text>
          </View>
          <View style={styles.linhas}>
            {andamento ? <Linha xml={FIGURA[andamento.tipo]} forte={relogio(andamento.ms)} texto={`${andamento.titulo} · ${andamento.detalhe}`} /> : null}
            {clima && tempo ? <Linha xml={ARTES_DO_TEMPO[tempo.arte]} forte={`${Math.round(clima.temperatura)}°`} texto={clima.descricao.charAt(0).toUpperCase() + clima.descricao.slice(1)} /> : null}
            {proximo ? <Linha xml={relogioArte(proximo.em)} forte={proximo.hora} texto={proximo.texto} /> : null}
            {midia ? <Linha xml={DESENHOS.musica} forte={midia.titulo} texto={midia.artista || (midia.tocando ? 'Tocando no PC' : 'Pausado')} /> : null}
          </View>
        </View>
        {/* 26/11: o PC e a bateria, discretos — de longe dá para ver se precisa pôr na tomada. */}
        <View style={styles.rodape}>
          <View style={[styles.ponto, { backgroundColor: conectado ? 'rgba(74,222,128,0.8)' : 'rgba(255,255,255,0.35)' }]} />
          {bateria ? (
            <>
              <Feather name={bateria.carregando ? 'battery-charging' : 'battery'} size={15} color={!bateria.carregando && bateria.nivel < 20 ? '#ff6b6b' : 'rgba(255,255,255,0.72)'} />
              <Text variant="caption" color="rgba(255,255,255,0.72)" style={{ fontVariant: ['tabular-nums'] }}>{bateria.nivel}%</Text>
            </>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center' },
  emPe: { alignItems: 'center', gap: 34 },
  deitado: { flexDirection: 'row', alignItems: 'center', gap: 44 },
  relogio: { fontSize: 112, lineHeight: 124, fontWeight: '800', letterSpacing: -3, fontVariant: ['tabular-nums'] },
  linhas: { gap: 16, maxWidth: 260 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  forte: { fontSize: 19, lineHeight: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rodape: { position: 'absolute', bottom: 26, flexDirection: 'row', alignItems: 'center', gap: 8 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
});
