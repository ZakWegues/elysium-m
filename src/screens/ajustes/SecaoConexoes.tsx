import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, ListGroup, ListRow, SectionHeader, Text } from '../../components/ui';
import { ordenarConexoes, textoDoEstado } from '../../lib/conexoes';
import { useEstadoPc } from '../../lib/estadoPc';
import type { Pairing } from '../../lib/pairing';
import { callRpc, type Conexao } from '../../lib/rpc';
import { erroDe } from '../../lib/textos';
import { errMessage } from '../../lib/errors';
import { useTheme } from '../../theme';

/**
 * 23/12: tudo de fora de que a Ely depende (PC, ponte, IAs, Spotify, clima e Escola): o que funciona, o
 * que parou, desde quando e o botão que resolve. Sem o PC, a lista diz o que continua funcionando.
 */
export function SecaoConexoes({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const { online } = useEstadoPc();
  const [itens, setItens] = useState<Conexao[] | null>(null);
  const [erro, setErro] = useState('');
  const [resolvendo, setResolvendo] = useState('');
  const [aviso, setAviso] = useState('');

  const ler = useCallback(async () => {
    try { setItens(ordenarConexoes((await callRpc(pairing, 'system.conexoes', {}, { timeoutMs: 15000 })).itens)); setErro(''); }
    catch (e) { setErro(/404|desconhecid|unknown/i.test(errMessage(e)) ? 'Atualize o ELYSIUM do PC para ver esta lista.' : erroDe('ver as conexões', errMessage(e))); }
  }, [pairing]);
  useEffect(() => { if (online !== false) void ler(); }, [online, ler]);

  const resolver = async (c: Conexao) => {
    if (!c.resolver || c.resolver.tipo === 'ajuste') return;
    setResolvendo(c.id);
    try {
      const r = c.resolver.tipo === 'consertar'
        ? await callRpc(pairing, 'system.saude.consertar', { item: c.resolver.valor }, { timeoutMs: 30000 })
        : await callRpc(pairing, 'spotify.login', {}, { timeoutMs: 15000 });
      setAviso(r.message);
    } catch (e) { setAviso(erroDe('resolver', errMessage(e))); }
    finally { setResolvendo(''); void ler(); }
  };

  const luz = { ok: palette.success, parado: palette.error, desligado: palette.textFaint };
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <View style={{ gap: tokens.spacing.sm }}>
        <SectionHeader titulo="Tudo que a Ely usa" />
        {online === false ? <Text variant="body" color={palette.textMuted}>O PC está fora. A lista volta com ele.</Text>
          : erro ? <Text variant="body" color={palette.textMuted}>{erro}</Text>
          : !itens ? <ActivityIndicator color={palette.primary} />
          : (
            <ListGroup>
              {itens.map((c, i) => (
                <ListRow key={c.id} divisor={i > 0} titulo={c.titulo} detalhe={c.resolver?.tipo === 'ajuste' ? `${c.detalhe}. Resolva no PC` : c.detalhe}
                  esquerda={<View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: luz[c.estado] }} />}
                  valor={c.resolver && c.resolver.tipo !== 'ajuste' ? undefined : textoDoEstado(c)}
                  direita={c.resolver && c.resolver.tipo !== 'ajuste'
                    ? <Button title={c.resolver.rotulo} variant="secondary" size="p" loading={resolvendo === c.id} onPress={() => void resolver(c)} />
                    : undefined} />
              ))}
            </ListGroup>
          )}
        {aviso ? <Text variant="micro">{aviso}</Text> : null}
      </View>
      <View style={{ gap: tokens.spacing.sm }}>
        <SectionHeader titulo="Com o PC desligado" />
        <ListGroup>
          <ListRow icone="check" area="academia" titulo="Funciona" linhas={1} detalhe="Clima, Estudo, Academia, Hoje e planos. A Ely conversa se as chaves estiverem aqui" />
          <ListRow icone="monitor" area="pc" divisor titulo="Espera o PC" detalhe="Controlar o computador, arquivos, rotinas, Classroom e NSA" />
        </ListGroup>
      </View>
    </View>
  );
}
