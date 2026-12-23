import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Markdown } from '../../components/Markdown';
import { Figura } from '../../components/Desenho';
import { ActionCard, Button, Card, ListGroup, ListRow, ProgressBar, SectionHeader, SegmentedControl, Text, TextField } from '../../components/ui';
import { emFluxoExterno } from '../../lib/atualizacaoOta';
import { errMessage } from '../../lib/errors';
import { guardarRascunho, sincronizarEstudo, useEstudo } from '../../lib/estudoLocal';
import { PACOTE } from '../../lib/estudoSessao';
import { callRpc } from '../../lib/rpc';
import { erroDe } from '../../lib/textos';
import { corDaArea, useTheme } from '../../theme';
import type { Nav, Rota } from './nav';
import { Texto } from './Texto';

type ProvaRed = 'fuvest' | 'enem';
const PROVAS_RED: { id: ProvaRed; rotulo: string }[] = [{ id: 'fuvest', rotulo: 'Fuvest' }, { id: 'enem', rotulo: 'Enem' }];
const nomeDa = (p: ProvaRed) => (p === 'enem' ? 'Enem' : 'Fuvest');

export function Redacao({ nav }: { nav: Nav }) {
  const { palette } = useTheme();
  const { copia, prova: escolhida, rascunhos } = useEstudo();
  const [prova, setProva] = useState<ProvaRed>(escolhida === 'enem' || escolhida === 'provao' ? 'enem' : 'fuvest');
  const { propostas, temas } = PACOTE.redacao;
  const notas = copia.redacoes.filter((r) => (r.prova === 'enem') === (prova === 'enem')).slice(-6);
  const cor = corDaArea('estudo', palette).cor;
  const selo = (id: string) => (rascunhos[id] ? 'Rascunho' : undefined);
  return (
    <>
      <Text variant="heading" accessibilityRole="header">Redação</Text>
      <SegmentedControl opcoes={PROVAS_RED} valor={prova} onChange={setProva} rotulo="Prova" />

      <View style={{ gap: 10 }}>
        <SectionHeader titulo="Praticar" />
        {propostas.filter((p) => p.prova === prova).map((p) => <ActionCard key={p.id} area="estudo" icone="edit-3" titulo={p.titulo} selo={selo(p.id)} detalhe="Proposta com textos de apoio" onPress={() => nav.ir({ nome: 'escrever', id: p.id, prova, tema: p.titulo, proposta: p.id })} />)}
        <ActionCard area="planos" figura={<Figura nome="camera" lado={44} />} titulo="Corrigir uma redação minha" selo={selo(`livre-${prova}`)} detalhe="Digite ou fotografe a folha" onPress={() => nav.ir({ nome: 'escrever', id: `livre-${prova}`, prova, tema: '' })} />
        <ListGroup><ListRow icone="award" area="estudo" titulo={`Como a ${prova === 'enem' ? 'banca do Enem' : 'Fuvest'} corrige`} acessorio="seta" onPress={() => nav.ir({ nome: 'criterios', prova })} /></ListGroup>
      </View>

      {notas.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionHeader titulo="Suas notas" />
          <Card style={{ gap: 14 }}>
            {notas.length > 1 && (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 70 }}>
                {notas.map((r) => <View key={r.em} style={{ flex: 1, maxWidth: 44, height: Math.max(4, (r.nota / r.max) * 70), borderRadius: 4, backgroundColor: cor }} />)}
              </View>
            )}
            {notas.slice().reverse().map((r) => (
              <View key={r.em} style={{ gap: 2 }}>
                <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>{r.nota} de {r.max} <Text variant="caption">· {new Date(r.em).toLocaleDateString('pt-BR')}</Text></Text>
                {!!r.resumo && <Text variant="caption" numberOfLines={2}>{r.resumo}</Text>}
              </View>
            ))}
          </Card>
        </View>
      )}

      <View style={{ gap: 10 }}>
        <SectionHeader titulo="Temas que já caíram" />
        <ListGroup>
          {temas.filter((t) => t.prova === prova).map((t, i) => { const id = `${t.prova}-${t.ano}`; return (
            <TemaAnterior key={id} ano={t.ano} tema={t.tema} rascunho={!!rascunhos[id]} divisor={i > 0} onPress={() => nav.ir({ nome: 'escrever', id, prova, tema: t.tema })} />
          ); })}
        </ListGroup>
      </View>
    </>
  );
}

function TemaAnterior({ ano, tema, rascunho, divisor, onPress }: { ano: number; tema: string; rascunho: boolean; divisor: boolean; onPress: () => void }) {
  return <ListRow divisor={divisor} titulo={`${ano}${rascunho ? ' · rascunho' : ''}`} detalhe={tema} acessorio="seta" onPress={onPress} />;
}

export function ComoCorrigem({ prova }: { prova: ProvaRed }) {
  return <Texto texto={PACOTE.redacao.criterios[prova]} />;
}

/** A folha: proposta, textos de apoio, o rascunho (salvo sozinho no aparelho) e a correção. */
export function Escrever({ nav, rota }: { nav: Nav; rota: Extract<Rota, { nome: 'escrever' }> }) {
  const { palette } = useTheme();
  const { rascunhos } = useEstudo();
  const p = PACOTE.redacao.propostas.find((x) => x.id === rota.proposta);
  const [texto, setTexto] = useState(rascunhos[rota.id] ?? '');
  const [tema, setTema] = useState(rota.tema);
  const [caminhos, setCaminhos] = useState(false);
  const [foto, setFoto] = useState<{ nome: string; mime: string; base64: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Salva meio segundo depois da última letra e ao sair.
  const atual = useRef(texto); atual.current = texto;
  useEffect(() => { const t = setTimeout(() => guardarRascunho(rota.id, texto), 500); return () => clearTimeout(t); }, [texto, rota.id]);
  useEffect(() => () => guardarRascunho(rota.id, atual.current), [rota.id]);
  const palavras = texto.trim() ? texto.trim().split(/\s+/).length : 0;

  async function escolherFoto() {
    try {
      const r = await emFluxoExterno(() => DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true }));
      const a = r.canceled ? null : r.assets[0];
      if (!a) return;
      if ((a.size ?? 0) > 9_000_000) { nav.avisar('A foto passa de 9 MB. Tire outra com menos qualidade.'); return; }
      setFoto({ nome: a.name, mime: a.mimeType ?? 'image/jpeg', base64: await new File(a.uri).base64() });
    } catch (e) { nav.avisar(erroDe('ler a foto', errMessage(e))); }
  }

  async function corrigir() {
    setEnviando(true);
    try {
      const correcao = await callRpc(nav.pairing, 'estudo.redacao', { prova: rota.prova, texto: texto.trim() || undefined, tema: tema.trim() || undefined, imagem: foto ? { mime: foto.mime, base64: foto.base64 } : undefined }, { timeoutMs: 150000 });
      void sincronizarEstudo(nav.pairing);
      nav.trocarPor({ nome: 'correcao', prova: rota.prova, tema: tema.trim(), correcao });
    } catch (e) { nav.avisar(`${erroDe('corrigir', errMessage(e))} O texto está salvo aqui.`); }
    setEnviando(false);
  }

  return (
    <>
      <View style={{ gap: 2 }}>
        <Text variant="caption">Redação · {nomeDa(rota.prova)}</Text>
        <Text variant="heading" accessibilityRole="header">{rota.tema || 'Corrigir uma redação'}</Text>
      </View>
      {p && (
        <>
          <Text variant="body">{p.comando}</Text>
          <Card><Texto texto={p.apoio} /></Card>
          {caminhos ? <Card style={{ gap: 10 }}><Text variant="overline">Caminhos possíveis</Text><Markdown texto={p.caminhos.map((c) => `- ${c}`).join('\n')} cor={palette.text} /></Card>
            : <Button variant="ghost" icone="compass" title="Ver caminhos possíveis" onPress={() => setCaminhos(true)} style={{ alignSelf: 'flex-start' }} />}
        </>
      )}
      {!rota.tema && <TextField rotulo="Tema (opcional)" value={tema} onChangeText={setTema} maxLength={300} placeholder="O tema que a prova pediu" />}
      <TextField rotulo="Sua redação" value={texto} onChangeText={setTexto} multiline placeholder="Escreva aqui. Fica salvo sozinho." style={{ minHeight: 260, lineHeight: 24 }}
        ajuda={palavras && palavras < 50 ? `${palavras} palavras · a correção pede pelo menos 50` : palavras ? `${palavras} palavras · cerca de ${Math.max(1, Math.round(palavras / 10))} linhas de folha` : 'A folha tem 30 linhas, perto de 300 palavras.'} />
      <Button largo variant="secondary" icone={foto ? 'check' : 'camera'} title={foto ? `Foto escolhida: ${foto.nome.slice(0, 22)}` : 'Usar a foto da folha'} onPress={() => void escolherFoto()} />
      <Button size="g" largo title={enviando ? 'Corrigindo… leva até um minuto' : 'Corrigir'} loading={enviando} disabled={!foto && palavras < 50} onPress={() => void corrigir()} />
      <Text variant="micro">A Ely corrige pelos critérios da prova, com o PC ligado. A nota é uma estimativa.</Text>
    </>
  );
}

export function Correcao({ nav, rota }: { nav: Nav; rota: Extract<Rota, { nome: 'correcao' }> }) {
  const c = rota.correcao;
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text variant="caption">{nomeDa(rota.prova)} · estimativa</Text>
        <Text variant="display" accessibilityRole="header">{c.nota} de {c.max}</Text>
        {!!c.resumo && <Text variant="body">{c.resumo}</Text>}
      </View>
      {c.criterios.map((k) => (
        <Card key={k.nome} style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}><Text variant="bodyStrong" style={{ flex: 1 }}>{k.nome}</Text><Text variant="label" style={{ fontVariant: ['tabular-nums'] }}>{k.nota}/{k.max}</Text></View>
          <ProgressBar area="estudo" valor={k.nota / k.max} />
          <Text variant="caption">{k.comentario}</Text>
        </Card>
      ))}
      {c.melhorar.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionHeader titulo="Para a próxima" />
          <Card style={{ gap: 10 }}>{c.melhorar.map((m, i) => <Text key={m} variant="body">{i + 1}. {m}</Text>)}</Card>
        </View>
      )}
      <Button size="g" largo title="Concluir" onPress={nav.voltar} />
    </>
  );
}
