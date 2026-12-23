import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';
import { Button, ListGroup, ListRow, SectionHeader, Sheet, Text } from '../../components/ui';
import { destinoDaConexao, ordenarConexoes, textoDoEstado } from '../../lib/conexoes';
import { useEstadoPc } from '../../lib/estadoPc';
import { irPara } from '../../lib/irPara';
import type { Pairing } from '../../lib/pairing';
import { callRpc, type Conexao } from '../../lib/rpc';
import { erroDe } from '../../lib/textos';
import { errMessage } from '../../lib/errors';
import { useTheme } from '../../theme';

/**
 * 23/12: tudo de fora de que a Ely depende (PC, ponte, IAs, Spotify, clima e Escola): o que funciona, o
 * que parou, desde quando e o botão que resolve. Tocar na linha leva para o que ela fala. Sem o PC, a lista diz o que continua funcionando.
 */
export function SecaoConexoes({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const { online } = useEstadoPc();
  const [itens, setItens] = useState<Conexao[] | null>(null);
  const [erro, setErro] = useState('');
  const [resolvendo, setResolvendo] = useState('');
  const [aviso, setAviso] = useState('');
  const [aberta, setAberta] = useState<Conexao | null>(null);
  const [abriu, setAbriu] = useState('');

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

  const tocar = (c: Conexao) => {
    const d = destinoDaConexao(c);
    if (d.tipo === 'tela') irPara(d.tela);
    else if (d.tipo === 'resolver') void resolver(c);
    else { setAbriu(''); setAberta(c); }
  };
  const abrirNoPc = async (c: Conexao) => {
    setResolvendo(c.id);
    try { setAbriu((await callRpc(pairing, 'system.conexoes.abrir', { id: c.id }, { timeoutMs: 15000 })).message); }
    catch (e) { setAbriu(/404|desconhecid|unknown/i.test(errMessage(e)) ? 'Atualize o ELYSIUM do PC para abrir daqui.' : erroDe('abrir no PC', errMessage(e))); }
    finally { setResolvendo(''); }
  };
  const folha = aberta ? destinoDaConexao(aberta) : null;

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
                <ListRow key={c.id} divisor={i > 0} titulo={c.titulo} detalhe={c.detalhe} onPress={() => tocar(c)} acessorio={c.resolver && c.resolver.tipo !== 'ajuste' ? 'nenhum' : 'seta'}
                  esquerda={<View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: luz[c.estado] }} />}
                  valor={c.resolver && c.resolver.tipo !== 'ajuste' ? undefined : textoDoEstado({ estado: c.estado })}
                  direita={c.resolver && c.resolver.tipo !== 'ajuste'
                    ? <Button title={c.resolver.rotulo} variant="secondary" size="p" loading={resolvendo === c.id} onPress={() => void resolver(c)} />
                    : undefined} />
              ))}
            </ListGroup>
          )}
        <Sheet visivel={!!aberta} onFechar={() => { setAberta(null); void ler(); }} titulo={aberta?.titulo}>
          {aberta && folha?.tipo === 'folha' ? (
            <View style={{ gap: tokens.spacing.md, paddingHorizontal: 4, paddingBottom: tokens.spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: luz[aberta.estado] }} />
                <Text variant="body" style={{ flex: 1 }}>{aberta.estado === 'parado' ? `${textoDoEstado(aberta)}. ` : ''}{aberta.detalhe}</Text>
              </View>
              <Text variant="body" color={palette.textMuted}>{abriu || folha.texto}</Text>
              <Button title={folha.botao} icone="monitor" size="g" largo loading={resolvendo === aberta.id} onPress={() => void abrirNoPc(aberta)} />
              {folha.site ? <Button title={folha.site.rotulo} variant="secondary" icone="external-link" size="g" largo onPress={() => void Linking.openURL(folha.site!.url)} /> : null}
            </View>
          ) : null}
        </Sheet>
        {aviso ? <Text variant="micro">{aviso}</Text> : null}
      </View>
      <View style={{ gap: tokens.spacing.sm }}>
        <SectionHeader titulo="Com o PC desligado" />
        <ListGroup>
          <ListRow icone="check" area="academia" titulo="Funciona" linhas={1} detalhe="Clima, Estudo, Academia, Hoje e a Ely, com as chaves aqui" />
          <ListRow icone="monitor" area="pc" divisor titulo="Espera o PC" detalhe="Controlar o computador, arquivos, rotinas, Classroom e NSA" />
        </ListGroup>
      </View>
    </View>
  );
}
