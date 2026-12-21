import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import type { Pairing } from '../../lib/pairing';
import { callRpc, type EstadoAcademia, type Exercicio, type RegistroAcademia } from '../../lib/rpc';
import { errMessage } from '../../lib/errors';
import { haptica } from '../../lib/haptica';
import { emFluxoExterno } from '../../lib/atualizacaoOta';
import { useTheme } from '../../theme';
import { Text } from '../ui';
import { estourarNoToque } from '../Estouros';

/**
 * 20/12 (Fase 4) — a Academia, dentro do Hoje (abre pelo treino do "Para hoje"). O treino da vez com
 * a última vez e o recorde de cada exercício, o campo Anotar ("supino 4x10 com 40") e a troca da
 * ficha por foto ou texto (o PC lê, ele confere, só então grava). Tudo mora no PC (corpo.ts).
 */

const kg = (n: number) => String(n).replace('.', ',');
const descrever = (r: Pick<RegistroAcademia, 'series' | 'reps' | 'kg'>) => `${r.series}×${r.reps}${r.kg !== undefined ? ` com ${kg(r.kg)} kg` : ''}`;
const dataCurta = (d: string) => d.split('-').reverse().slice(0, 2).join('/');

type Ficha = { treinos: { nome: string; exercicios: Exercicio[] }[] };

export function Academia({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [estado, setEstado] = useState<EstadoAcademia | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [fichaAberta, setFichaAberta] = useState(false);
  const [fichaTexto, setFichaTexto] = useState('');
  const [lendo, setLendo] = useState(false);
  const [ficha, setFicha] = useState<Ficha | null>(null);

  useEffect(() => {
    callRpc(pairing, 'academia.estado', {}, { timeoutMs: 15000 }).then(setEstado).catch((e) => setErro(errMessage(e)));
  }, [pairing]);

  async function anotar() {
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    try {
      const r = await callRpc(pairing, 'academia.registrar', { texto: texto.trim() }, { timeoutMs: 15000 });
      setEstado(r.estado); setTexto('');
      void haptica.sucesso();
      if (r.recordes.length) estourarNoToque();
      Alert.alert('Anotado', r.frase);
    } catch (e) { Alert.alert('Não anotei', errMessage(e)); }
    setEnviando(false);
  }

  async function apagar(id: string) {
    try { setEstado(await callRpc(pairing, 'academia.apagar', { id })); } catch (e) { Alert.alert('Não apaguei', errMessage(e)); }
  }

  async function lerFicha(foto?: { mime: string; base64: string }) {
    setLendo(true);
    try {
      const r = await callRpc(pairing, 'academia.ficha', foto ? { imagem: foto.base64, mime: foto.mime } : { texto: fichaTexto.trim() }, { timeoutMs: 120000 });
      setFicha(r);
    } catch (e) { Alert.alert('Não consegui ler a ficha', errMessage(e)); }
    setLendo(false);
  }

  async function escolherFoto() {
    const r = await emFluxoExterno(() => DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true }));
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    if ((a.size ?? 0) > 9_000_000) { Alert.alert('Foto grande demais', 'Até 9 MB.'); return; }
    try { await lerFicha({ mime: a.mimeType ?? 'image/jpeg', base64: await new File(a.uri).base64() }); } catch (err) { Alert.alert('Não consegui ler a foto', errMessage(err)); }
  }

  async function salvarFicha() {
    if (!ficha) return;
    try {
      setEstado(await callRpc(pairing, 'academia.salvarFicha', { treinos: ficha.treinos }, { timeoutMs: 15000 }));
      setFicha(null); setFichaAberta(false); setFichaTexto('');
      void haptica.sucesso();
    } catch (e) { Alert.alert('Não salvei', errMessage(e)); }
  }

  const caixa = { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.md };
  const botao = (rotulo: string, aoTocar: () => void, principal = false, icone?: keyof typeof Feather.glyphMap) => (
    <Pressable onPress={aoTocar} accessibilityRole="button" hitSlop={6}
      style={[styles.botao, { backgroundColor: principal ? palette.primary : 'transparent', borderColor: principal ? palette.primary : palette.border }]}>
      {icone && <Feather name={icone} size={15} color={principal ? palette.onPrimary : palette.text} />}
      <Text variant="label" color={principal ? palette.onPrimary : palette.text}>{rotulo}</Text>
    </Pressable>
  );
  const chip = (r: RegistroAcademia, comNome = false) => (
    <View key={r.id} style={[styles.chip, { backgroundColor: palette.primarySoft }]}>
      <Text variant="caption" color={palette.primary}>{comNome ? `${r.exercicio} ` : ''}{descrever(r)}</Text>
      <Pressable onPress={() => void apagar(r.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Apagar">
        <Feather name="x" size={13} color={palette.textMuted} />
      </Pressable>
    </View>
  );

  if (erro) return <Text variant="body" color={palette.textMuted}>{erro}</Text>;
  if (!estado) return <ActivityIndicator color={palette.primary} />;

  if (fichaAberta) {
    if (ficha) {
      return (
        <View style={{ gap: 12 }}>
          <Text variant="body" color={palette.textMuted}>Confira o que li. Salvar troca a ficha atual (o histórico continua).</Text>
          {ficha.treinos.map((t) => (
            <View key={t.nome} style={{ gap: 2 }}>
              <Text variant="label">{t.nome} · {t.exercicios.length} exercício{t.exercicios.length === 1 ? '' : 's'}</Text>
              <Text variant="caption" color={palette.textMuted}>{t.exercicios.map((x) => `${x.nome} ${x.series}×${x.reps}${x.carga ? ` (${x.carga})` : ''}`).join(' · ')}</Text>
            </View>
          ))}
          <View style={styles.linha}>{botao('Salvar a ficha', () => void salvarFicha(), true, 'check')}{botao('Cancelar', () => setFicha(null))}</View>
        </View>
      );
    }
    return (
      <View style={{ gap: 12 }}>
        <Text variant="body" color={palette.textMuted}>Mande a foto da ficha ou cole o texto dela.</Text>
        {lendo ? <ActivityIndicator color={palette.primary} /> : (
          <>
            {botao('Escolher a foto', () => void escolherFoto(), true, 'camera')}
            <TextInput value={fichaTexto} onChangeText={setFichaTexto} multiline maxLength={6000} placeholder="Ou cole: Treino A: supino reto 4x10, crucifixo 3x12…" placeholderTextColor={palette.textMuted}
              style={[styles.campo, caixa, { color: palette.text, minHeight: 96, textAlignVertical: 'top' }]} />
            <View style={styles.linha}>
              {fichaTexto.trim() ? botao('Ler o texto', () => void lerFicha(), false, 'file-text') : null}
              {botao('Cancelar', () => setFichaAberta(false))}
            </View>
          </>
        )}
      </View>
    );
  }

  if (!estado.vez) {
    return (
      <View style={{ gap: 12 }}>
        <Text variant="body" color={palette.textMuted}>Ainda não há ficha. Mande a foto da ficha ou cole o texto dela.</Text>
        {botao('Mandar a ficha', () => setFichaAberta(true), true, 'camera')}
      </View>
    );
  }

  const nomes = new Set(estado.exercicios.map((x) => x.nome.toLowerCase()));
  const fora = estado.hoje.filter((r) => !nomes.has(r.exercicio.toLowerCase()));
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Text variant="subheading">{estado.vez.treino.nome}</Text>
        <Text variant="caption" color={palette.textMuted}>{estado.vez.feitoHoje ? 'feito hoje' : 'o da vez'}{estado.vez.proximo ? ` · depois: ${estado.vez.proximo}` : ''} · {estado.treinosNoMes} este mês</Text>
      </View>
      <View style={[styles.linha, { alignItems: 'stretch' }]}>
        <TextInput value={texto} onChangeText={setTexto} onSubmitEditing={() => void anotar()} returnKeyType="send" maxLength={300}
          placeholder='Anotar — "supino 4x10 com 40"' placeholderTextColor={palette.textMuted}
          style={[styles.campo, caixa, { flex: 1, color: palette.text }]} />
        <Pressable onPress={() => void anotar()} disabled={enviando} accessibilityRole="button" accessibilityLabel="Anotar"
          style={[styles.enviar, { backgroundColor: palette.primary, borderRadius: tokens.radii.md, opacity: enviando ? 0.5 : 1 }]}>
          <Feather name="plus" size={18} color={palette.onPrimary} />
        </Pressable>
      </View>
      {estado.exercicios.map((x, k) => (
        <View key={`${x.nome}${k}`} style={[styles.ex, { borderTopColor: palette.border, borderTopWidth: k ? StyleSheet.hairlineWidth : 0 }]}>
          <View style={[styles.linha, { justifyContent: 'space-between', alignItems: 'baseline' }]}>
            <Text variant="body" style={{ flex: 1 }}>{x.nome}</Text>
            <Text variant="caption" color={palette.textMuted}>{x.aquecimento ? `${x.aquecimento} aquec. + ` : ''}{x.series}×{x.reps}{x.carga ? ` · ${x.carga}` : ''}</Text>
          </View>
          <Text variant="caption" color={palette.textMuted}>
            {x.ultimo ? `última (${dataCurta(x.ultimo.data)}): ${descrever(x.ultimo)}` : 'sem registro'}{x.recorde !== null ? ` · recorde ${kg(x.recorde)} kg` : ''}
          </Text>
          {x.hoje.length > 0 && <View style={[styles.linha, { flexWrap: 'wrap', gap: 6 }]}>{x.hoje.map((r) => chip(r))}</View>}
        </View>
      ))}
      {fora.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text variant="caption" color={palette.textMuted} style={{ textTransform: 'uppercase', letterSpacing: 1 }}>Também hoje</Text>
          <View style={[styles.linha, { flexWrap: 'wrap', gap: 6 }]}>{fora.map((r) => chip(r, true))}</View>
        </View>
      )}
      {botao('Trocar a ficha', () => setFichaAberta(true), false, 'camera')}
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  botao: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 14, minHeight: 40, borderRadius: 20, borderWidth: 1 },
  campo: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  enviar: { width: 46, alignItems: 'center', justifyContent: 'center' },
  ex: { gap: 3, paddingTop: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 10, paddingRight: 6, paddingVertical: 3, borderRadius: 12 },
});
