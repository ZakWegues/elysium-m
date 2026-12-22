import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { avisar } from '../../lib/aviso';
import { haptica } from '../../lib/haptica';
import type { Pairing } from '../../lib/pairing';
import { callRpc } from '../../lib/rpc';
import { erroDe } from '../../lib/textos';
import { fecharTrabalho, receberTrabalhos, type TrabalhoPc } from '../../lib/trabalhosPc';
import { useTheme } from '../../theme';
import { Badge, Button, Card, IconButton, Text } from '../ui';

/**
 * 21/12 — um trabalho do PC no chat: a etapa de agora com "Parar"; a pergunta com Sim/Não quando
 * algo não tem volta; no fim, o resumo e os arquivos, que vêm para a Caixa com um toque.
 */
export function CartaoTrabalho({ trabalho: t, pairing }: { trabalho: TrabalhoPc; pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const viva = t.estado === 'fila' || t.estado === 'fazendo';
  const selo = t.pergunta ? 'Precisa de você' : { fila: 'Na fila do PC', fazendo: 'Trabalhando no PC', pronta: 'Pronto', falhou: 'Não deu', parada: 'Parado' }[t.estado];
  const tom = t.pergunta ? 'aviso' : ({ fila: 'neutro', fazendo: 'destaque', pronta: 'sucesso', falhou: 'erro', parada: 'neutro' } as const)[t.estado];

  async function fazer(chave: string, acao: () => Promise<void>) {
    if (ocupado) return;
    haptica.leve();
    setOcupado(chave);
    try { await acao(); } catch (e) { avisar(erroDe('falar com o PC', String((e as Error)?.message ?? e))); }
    setOcupado(null);
  }
  const responder = (sim: boolean) => fazer(sim ? 'sim' : 'nao', async () => { receberTrabalhos((await callRpc(pairing, 'tarefas.fundo.responder', { id: t.id, sim })).tarefas); });

  return (
    <Card style={{ gap: tokens.spacing.sm, padding: tokens.spacing.md }} accessibilityLiveRegion="polite">
      <View style={styles.linha}>
        <Badge tom={tom} />
        <Text variant="caption" color={palette.textMuted} style={{ flex: 1 }}>{selo}</Text>
        {!viva && <IconButton icone="x" rotulo="Fechar" onPress={() => fecharTrabalho(t.id)} />}
      </View>
      <Text variant="label" numberOfLines={2}>{t.pedido}</Text>
      {t.pergunta ? (
        <>
          <Text variant="body">{t.pergunta}</Text>
          <View style={styles.linha}>
            <Button size="p" title="Pode fazer" loading={ocupado === 'sim'} onPress={() => { void responder(true); }} />
            <Button size="p" variant="secondary" title="Não" loading={ocupado === 'nao'} onPress={() => { void responder(false); }} />
          </View>
        </>
      ) : viva ? (
        <View style={styles.linha}>
          <Text variant="body" color={palette.textMuted} numberOfLines={2} style={{ flex: 1 }}>{t.etapa || 'Esperando a vez…'}</Text>
          <Button size="p" variant="secondary" title="Parar" loading={ocupado === 'parar'}
            onPress={() => { void fazer('parar', async () => { receberTrabalhos((await callRpc(pairing, 'tarefas.fundo.parar', { id: t.id })).tarefas); }); }} />
        </View>
      ) : (
        <>
          {!!t.resultado && <Text variant="body">{t.resultado}</Text>}
          {t.arquivos.map((a, i) => (
            <View key={a} style={[styles.linha, styles.arquivo, { borderColor: palette.border }]}>
              <Feather name="file-text" size={16} color={palette.primary} />
              <Text variant="caption" numberOfLines={1} style={{ flex: 1 }}>{a.split(/[\\/]/).pop()}</Text>
              <Button size="p" variant="ghost" title="Trazer para cá" loading={ocupado === `a${i}`}
                onPress={() => { void fazer(`a${i}`, async () => { avisar((await callRpc(pairing, 'tarefas.fundo.arquivo', { id: t.id, indice: i, para: 'celular' })).message ?? 'Mandei para a Caixa.'); }); }} />
            </View>
          ))}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arquivo: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
});
