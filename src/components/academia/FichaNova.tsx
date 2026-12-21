import { useState } from 'react';
import { View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import type { Pairing } from '../../lib/pairing';
import { callRpc, type Exercicio } from '../../lib/rpc';
import { errMessage } from '../../lib/errors';
import { erroDe } from '../../lib/textos';
import { haptica } from '../../lib/haptica';
import { emFluxoExterno } from '../../lib/atualizacaoOta';
import { useTheme } from '../../theme';
import { Button, ListGroup, ListRow, Text, TextField } from '../ui';

/**
 * 21/12 — trocar a ficha: foto ou texto → o PC lê → ele confere → salvar. Precisa do PC (é ele que lê
 * a foto); o histórico continua ligado aos treinos de mesmo nome.
 */
export function FichaNova({ pairing, onSalvou, onCancelar }: { pairing: Pairing; onSalvou: () => void; onCancelar: () => void }) {
  const { tokens, palette } = useTheme();
  const [texto, setTexto] = useState('');
  const [lendo, setLendo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ficha, setFicha] = useState<{ nome: string; exercicios: Exercicio[] }[] | null>(null);

  async function ler(foto?: { mime: string; base64: string }) {
    setLendo(true); setErro(null);
    try { setFicha((await callRpc(pairing, 'academia.ficha', foto ? { imagem: foto.base64, mime: foto.mime } : { texto: texto.trim() }, { timeoutMs: 120000 })).treinos); }
    catch (e) { setErro(erroDe('ler a ficha', errMessage(e))); }
    setLendo(false);
  }
  async function foto() {
    const r = await emFluxoExterno(() => DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true }));
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    if ((a.size ?? 0) > 9_000_000) { setErro('Foto grande demais (até 9 MB).'); return; }
    try { await ler({ mime: a.mimeType ?? 'image/jpeg', base64: await new File(a.uri).base64() }); } catch (e) { setErro(erroDe('abrir a foto', errMessage(e))); }
  }
  async function salvar() {
    if (!ficha) return;
    setSalvando(true);
    try { await callRpc(pairing, 'academia.salvarFicha', { treinos: ficha }, { timeoutMs: 15000 }); void haptica.sucesso(); onSalvou(); }
    catch (e) { setErro(erroDe('salvar a ficha', errMessage(e))); }
    setSalvando(false);
  }

  if (ficha) {
    return (
      <View style={{ gap: tokens.spacing.md }}>
        <Text variant="caption">Confira. Salvar troca a ficha atual; o histórico continua.</Text>
        <ListGroup>
          {ficha.map((t, i) => (
            <ListRow key={t.nome} titulo={t.nome} detalhe={t.exercicios.map((x) => `${x.nome} ${x.series}×${x.reps}`).join(' · ')} divisor={i > 0} />
          ))}
        </ListGroup>
        {erro ? <Text variant="caption" color={palette.error}>{erro}</Text> : null}
        <Button title="Salvar a ficha" size="g" largo loading={salvando} onPress={() => void salvar()} />
        <Button title="Ler outra" variant="ghost" onPress={() => setFicha(null)} />
      </View>
    );
  }
  return (
    <View style={{ gap: tokens.spacing.md }}>
      <Button title="Foto da ficha" icone="camera" size="g" largo loading={lendo} onPress={() => void foto()} />
      <TextField rotulo="Ou cole o texto" value={texto} onChangeText={setTexto} multiline maxLength={6000} placeholder="Treino A: supino reto 4x10, crucifixo 3x12…" />
      {texto.trim() ? <Button title="Ler o texto" variant="secondary" largo loading={lendo} onPress={() => void ler()} /> : null}
      {erro ? <Text variant="caption" color={palette.error}>{erro}</Text> : null}
      <Button title="Cancelar" variant="ghost" onPress={onCancelar} />
    </View>
  );
}
