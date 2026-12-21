import { useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Feather from '@expo/vector-icons/Feather';
import type { Pairing } from '../../lib/pairing';
import { chavePorPc } from '../../lib/pcAtivo';
import { callRpc } from '../../lib/rpc';
import { carregarSugestoes, useMusica } from '../../lib/musica';
import { haptica } from '../../lib/haptica';
import { useTheme } from '../../theme';
import { Button, ListGroup, Text } from '../ui';
import { LinhaDeMusica } from '../musica/Sugestoes';

/**
 * 21/12 (Etapa 3) — música para treinar: as playlists dele (Spotify, pelo PC) e, só se ele pedir,
 * músicas novas para treino pelos gostos (as sugestões do momento "treino"). Sem o PC: a última lista
 * guardada; tocar abre o Spotify direto na playlist.
 */
type Playlist = { nome: string; uri: string; total: number; capa: string | null };

export function MusicaDoTreino({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [listas, setListas] = useState<Playlist[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [novas, setNovas] = useState(false);
  const musica = useMusica();

  async function abrirListas() {
    setCarregando(true); setAviso(null);
    const chave = chavePorPc('academia-playlists');
    try {
      const r = await callRpc(pairing, 'musica.playlists', {}, { timeoutMs: 15000 });
      if (!r.conectado) setAviso('Conecte o Spotify no PC para ver as suas playlists.');
      setListas(r.playlists);
      AsyncStorage.setItem(chave, JSON.stringify(r.playlists)).catch(() => {});
    } catch {
      const guardadas = JSON.parse((await AsyncStorage.getItem(chave).catch(() => null)) ?? '[]') as Playlist[];
      setListas(guardadas);
      if (!guardadas.length) setAviso('Sem conexão com o PC agora.');
    } finally { setCarregando(false); }
  }

  async function tocar(p: Playlist) {
    void haptica.leve();
    let ok = false;
    try { ok = (await callRpc(pairing, 'musica.tocarPlaylist', { uri: p.uri, no: 'celular' }, { timeoutMs: 12000 })).ok; } catch { /* sem PC: abre o app */ }
    if (!ok) Linking.openURL(p.uri).catch(() => setAviso('Não achei o Spotify neste celular.'));
  }

  return (
    <View style={{ gap: tokens.spacing.sm }}>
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

const styles = StyleSheet.create({
  lista: { width: 96, gap: 6 },
  capa: { width: 96, height: 96, borderRadius: 12 },
  semCapa: { alignItems: 'center', justifyContent: 'center' },
});
