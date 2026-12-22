import { useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Feather from '@expo/vector-icons/Feather';
import type { Pairing } from '../../lib/pairing';
import { chavePorPc } from '../../lib/pcAtivo';
import { callRpc, RpcHttpError } from '../../lib/rpc';
import { useMidiaDoCelular } from '../../lib/midiaCelular';
import { carregarSugestoes, useMusica } from '../../lib/musica';
import { haptica } from '../../lib/haptica';
import { corDaArea, useTheme } from '../../theme';
import { useAVista } from '../AbaViva';
import { Button, ListGroup, Text, Toque } from '../ui';
import { LinhaDeMusica } from '../musica/Sugestoes';

/**
 * 21/12 (Etapa 3) — música para treinar: as playlists dele (Spotify, pelo PC) e, só se ele pedir,
 * músicas novas para treino pelos gostos (as sugestões do momento "treino"). Sem o PC: a última lista
 * guardada; tocar abre o Spotify direto na playlist.
 *
 * 22/12 (o dono: "fica falando que o PC não tá conectado, mas está"): qualquer erro virava "sem conexão".
 * O PC respondia, era o Spotify que recusava. Agora o aviso é o motivo de verdade, há sempre o caminho
 * pelo app do Spotify, e o que está tocando no celular (de qualquer app) aparece em cima, sem o PC.
 */
type Playlist = { nome: string; uri: string; total: number; capa: string | null };

export function MusicaDoTreino({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [listas, setListas] = useState<Playlist[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [novas, setNovas] = useState(false);
  /** 22/12: o Spotify recusou por falta de permissão (ou nunca foi conectado): resolve daqui. */
  const [reconectar, setReconectar] = useState(false);
  const musica = useMusica();

  async function abrirListas() {
    setCarregando(true); setAviso(null); setReconectar(false);
    const chave = chavePorPc('academia-playlists');
    try {
      const r = await callRpc(pairing, 'musica.playlists', {}, { timeoutMs: 15000 });
      if (!r.conectado) { setAviso('Conecte o Spotify para ver as suas playlists.'); setReconectar(true); }
      setListas(r.playlists);
      AsyncStorage.setItem(chave, JSON.stringify(r.playlists)).catch(() => {});
    } catch (e) {
      const guardadas = JSON.parse((await AsyncStorage.getItem(chave).catch(() => null)) ?? '[]') as Playlist[];
      setListas(guardadas);
      const recusou = e instanceof RpcHttpError && !/^HTTP|fetch|network/i.test(e.message);
      setReconectar(recusou && /permiss|desconectado|login/i.test((e as Error).message));
      if (!guardadas.length || recusou) setAviso(recusou ? e.message : 'O PC não respondeu. As playlists abrem direto no Spotify.');
    } finally { setCarregando(false); }
  }

  /** A autorização é uma página no navegador do PC: abre lá e a lista volta quando ele aceitar. */
  async function abrirLogin() {
    setCarregando(true);
    try {
      await callRpc(pairing, 'spotify.login', {}, { timeoutMs: 12000 });
      setReconectar(false); setListas(null);
      setAviso('Abri a página do Spotify no PC. Aceite lá e toque em Suas playlists.');
    } catch { setAviso('O PC não respondeu. Tente de novo com ele ligado.'); } finally { setCarregando(false); }
  }

  async function tocar(p: Playlist) {
    void haptica.leve();
    let ok = false;
    try { ok = (await callRpc(pairing, 'musica.tocarPlaylist', { uri: p.uri, no: 'celular' }, { timeoutMs: 12000 })).ok; } catch { /* sem PC: abre o app */ }
    if (!ok) Linking.openURL(p.uri).catch(() => setAviso('Não achei o Spotify neste celular.'));
  }

  return (
    <View style={{ gap: tokens.spacing.sm }}>
      <TocandoAgora />
      {listas === null ? (
        <Button title="Suas playlists" icone="music" variant="secondary" largo loading={carregando} onPress={() => void abrirListas()} />
      ) : listas.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {listas.map((p) => (
            <Pressable key={p.uri} onPress={() => void tocar(p)} accessibilityRole="button" accessibilityLabel={`Tocar a playlist ${p.nome}`} style={styles.lista}>
              {p.capa ? <Image source={{ uri: p.capa }} style={[styles.capa, { backgroundColor: palette.surface3 }]} />
                : <View style={[styles.capa, styles.semCapa, { backgroundColor: palette.surface3 }]}><Feather name="music" size={22} color={palette.textMuted} /></View>}
              <Text variant="micro" color={palette.text} numberOfLines={2}>{p.nome}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {aviso ? <Text variant="micro">{aviso}</Text> : null}
      {reconectar ? <Button title="Reconectar o Spotify" icone="refresh-cw" largo loading={carregando} onPress={() => void abrirLogin()} /> : null}
      {listas && !listas.length ? <Button title="Abrir o Spotify" icone="external-link" variant="secondary" largo onPress={() => void abrirSpotify(setAviso)} /> : null}
      {!novas ? (
        <Button title="Ver novas pra treinar" icone="zap" variant="ghost" size="p" onPress={() => { setNovas(true); void carregarSugestoes(pairing, { momento: 'treino' }); }} />
      ) : musica.carregando ? <ActivityIndicator color={palette.primary} /> : musica.itens.length ? (
        <ListGroup>
          {musica.itens.slice(0, 5).map((m) => <View key={`${m.titulo}-${m.artista}`} style={{ padding: 8 }}><LinhaDeMusica pairing={pairing} m={m} /></View>)}
        </ListGroup>
      ) : <Text variant="micro">Sem sugestões agora (o PC precisa estar ligado).</Text>}
    </View>
  );
}

async function abrirSpotify(setAviso: (t: string) => void): Promise<void> {
  void haptica.leve();
  await Linking.openURL('spotify:collection').catch(() => setAviso('Não achei o Spotify neste celular.'));
}

/** O que toca no celular agora, com pausar e pular. Some quando não há nada. */
function TocandoAgora() {
  const { palette } = useTheme();
  const { cel, controlar } = useMidiaDoCelular(useAVista(), true);
  if (!cel) return null;
  const { cor, suave } = corDaArea('musica', palette);
  const controle = (op: 'play' | 'skip' | 'previous', icone: 'play' | 'pause' | 'skip-back' | 'skip-forward', rotulo: string, cheio = false) => (
    <Toque onPress={() => controlar(op)} haptico="tique" accessibilityRole="button" accessibilityLabel={rotulo} hitSlop={4}
      style={[styles.controle, cheio && { backgroundColor: suave }]}>
      <Feather name={icone} size={cheio ? 19 : 18} color={cheio ? cor : palette.text} />
    </Toque>
  );
  return (
    <View style={[styles.agora, { backgroundColor: palette.surface }]}>
      {cel.arte ? <Image source={{ uri: cel.arte }} style={[styles.arte, { backgroundColor: palette.surface3 }]} />
        : <View style={[styles.arte, styles.semCapa, { backgroundColor: suave }]}><Feather name="music" size={18} color={cor} /></View>}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="label" numberOfLines={1}>{cel.titulo}</Text>
        <Text variant="micro" numberOfLines={1}>{[cel.artista, cel.app].filter(Boolean).join(' · ')}</Text>
      </View>
      {controle('previous', 'skip-back', 'Voltar música')}
      {controle('play', cel.tocando ? 'pause' : 'play', cel.tocando ? 'Pausar' : 'Tocar', true)}
      {controle('skip', 'skip-forward', 'Pular música')}
    </View>
  );
}

const styles = StyleSheet.create({
  agora: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: 16 },
  arte: { width: 44, height: 44, borderRadius: 10, marginRight: 4 },
  controle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  lista: { width: 96, gap: 6 },
  capa: { width: 96, height: 96, borderRadius: 12 },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
});
