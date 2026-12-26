import { useMemo, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { Icone } from '../Icone';
import { SvgXml } from 'react-native-svg';
import type { Pairing } from '../../lib/pairing';
import type { CopiaAcademia, GuiaExercicio } from '../../lib/rpc';
import { musculosDaBiblioteca, opcoesDeExercicio } from '../../lib/academiaExtras';
import { norm } from '../../lib/treinoAtivo';
import { corDaArea, useTheme } from '../../theme';
import { Button, Chip, ListRow, Sheet, Text, TextField } from '../ui';
import { parteDoExercicio } from '../../lib/partesDoCorpo';
import { IconeDoCorpo } from './IconeDoCorpo';
import { useImagem } from './imagens';

/** O exercício num quadrinho: a imagem dele ou, sem ela, a parte do corpo que ele trabalha. */
export function Miniatura({ pairing, nome, guia, lado = 44 }: { pairing: Pairing; nome: string; guia?: GuiaExercicio | null; lado?: number }) {
  const img = useImagem(pairing, guia?.id);
  if (!img) return <IconeDoCorpo parte={parteDoExercicio(nome, guia?.primarios[0])} lado={lado} />;
  return (
    <View style={{ width: lado, height: lado, borderRadius: Math.round(lado * 0.28), overflow: 'hidden', backgroundColor: '#fff' }}>
      <Image source={{ uri: img }} style={{ width: lado, height: lado }} resizeMode="contain" />
    </View>
  );
}

/**
 * 21/12 — a biblioteca: escolher um exercício por imagem, nome ou músculo. Os dele vêm primeiro; o
 * que não existe no catálogo entra pelo nome digitado.
 */
export function Biblioteca({ pairing, copia, visivel, titulo, fora, musculo, onFechar, onEscolher }: {
  pairing: Pairing; copia: CopiaAcademia | null; visivel: boolean; titulo: string; fora: string[]; /** Trocar um exercício: já abre no músculo dele. */ musculo?: string; onFechar: () => void; onEscolher: (nome: string) => void;
}) {
  return <Sheet visivel={visivel} onFechar={onFechar} titulo={titulo}>{visivel ? <Lista {...{ pairing, copia, fora, onEscolher, inicial: musculo }} /> : null}</Sheet>;
}

/** Quantos aparecem antes do "Ver todos": cada mapa é um desenho, e a folha precisa abrir na hora. */
const DE_CARA = 14;

function Lista({ pairing, copia, fora, inicial = '', onEscolher }: { inicial?: string; pairing: Pairing; copia: CopiaAcademia | null; fora: string[]; onEscolher: (nome: string) => void }) {
  const [texto, setTexto] = useState('');
  const [musculo, setMusculo] = useState(inicial);
  const [todos, setTodos] = useState(false);
  const musculos = useMemo(() => musculosDaBiblioteca(copia), [copia]);
  const opcoes = useMemo(() => opcoesDeExercicio(copia, texto, musculo, fora), [copia, texto, musculo, fora]);
  const livre = texto.trim();
  return (
    <View style={{ gap: 12, minHeight: 460 }}>
      <TextField value={texto} onChangeText={setTexto} placeholder="Nome ou músculo" accessibilityLabel="Procurar exercício" maxLength={80} returnKeyType="search" autoCorrect={false} />
      {musculos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
          {[...musculos].sort((a, b) => Number(b === inicial) - Number(a === inicial)).map((m) => <Chip key={m} tipo="filtro" rotulo={m[0].toUpperCase() + m.slice(1)} ligado={musculo === m} onPress={() => setMusculo(musculo === m ? '' : m)} />)}
        </ScrollView>
      ) : null}
      <View>
        {(todos ? opcoes : opcoes.slice(0, DE_CARA)).map((o, i) => (
          <ListRow key={o.nome} titulo={o.nome} detalhe={o.guia?.primarios.join(', ')} valor={o.meu ? 'você já faz' : undefined} divisor={i > 0} linhas={2}
            esquerda={<Miniatura pairing={pairing} nome={o.nome} guia={o.guia} />} onPress={() => onEscolher(o.nome)} />
        ))}
        {!todos && opcoes.length > DE_CARA ? <Button title={`Ver todos (${opcoes.length})`} variant="ghost" onPress={() => setTodos(true)} /> : null}
        {livre && !opcoes.some((o) => norm(o.nome) === norm(livre)) ? (
          <ListRow icone="plus" titulo={`Usar "${livre}"`} detalhe={opcoes.length ? undefined : 'Não está na biblioteca'} divisor={opcoes.length > 0} onPress={() => onEscolher(livre)} />
        ) : null}
        {!opcoes.length && !livre ? <Text variant="caption">{copia?.biblioteca ? 'Nada com esse músculo.' : 'A biblioteca chega quando o PC estiver ao alcance. Dá para digitar o nome.'}</Text> : null}
      </View>
    </View>
  );
}
