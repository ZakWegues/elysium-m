import { useFolgaDaBarra } from '../lib/folgaBarra';
import { useRolagemDaBarra } from '../lib/barraRolagem';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import type { Pairing } from '../lib/pairing';
import { callRpc, type BlocoEstudo, type Cartao as CartaoRevisao, type CorrecaoRedacao, type EstudoMateria, type EstudoStatus, type ProvaEstudo, type QuestaoEstudo, type TipoSessaoEstudo } from '../lib/rpc';
import { errMessage } from '../lib/errors';
import { haptica } from '../lib/haptica';
import { emFluxoExterno } from '../lib/atualizacaoOta';
import { useTheme } from '../theme';
import { ScreenHeader, Text, useFolgaDoTopo } from '../components/ui';
import { Markdown } from '../components/Markdown';
import { useAbaAtiva, useAoReativar } from '../components/AbaViva';

/**
 * 20/12 — aba Estudo: Fuvest, Enem e Provão Paulista, no motor do Rumo ao Estágio. Tudo mora no
 * PC (services/estudo.ts); aqui é desenho e RPC, como na aba do desktop. Telas dentro da aba:
 * painel, tema (resumo + vídeos), quiz (treino corrige na hora; simulado cronometrado só no fim),
 * resultado, redação e cartões. Nada avisa sozinho.
 */

const PROVAS: [ProvaEstudo, string][] = [['fuvest', 'Fuvest'], ['enem', 'Enem'], ['provao', 'Provão']];
const NOME_TIPO: Record<TipoSessaoEstudo, string> = { tema: 'Treino do tema', materia: 'Treino da matéria', mini: 'Mini-simulado', simulado: 'Simulado', erros: 'Refazer erros' };
const CARREGANDO: Record<TipoSessaoEstudo, string> = { tema: 'Gerando as questões do tema…', materia: 'Gerando 10 questões…', mini: 'Montando o mini-simulado…', simulado: 'Montando o simulado (leva um minuto)…', erros: 'Pegando seus erros…' };
const SEG = 180;
const LETRAS = 'ABCDE';
const pct = (ok: number, n: number) => (n ? `${Math.round((ok / n) * 100)}%` : '–');

type Quiz = { nome: 'quiz'; sessao: string; tipo: TipoSessaoEstudo; questoes: QuestaoEstudo[]; i: number; resp: Record<string, number | null>; sel: number | null; mostrou: boolean; cronometro: boolean; fimEm: number };
type Tela =
  | { nome: 'painel' }
  | { nome: 'carregando'; texto: string }
  | { nome: 'tema'; id: string; titulo: string; materia: string; apostila?: string; erro?: string; videos?: { videos: { titulo: string; canal: string; url: string }[]; busca: string } }
  | Quiz
  | { nome: 'resultado'; r: { ok: number; n: number; porMateria: { materia: string; ok: number; n: number }[] }; questoes: QuestaoEstudo[]; resp: Record<string, number | null>; tipo: TipoSessaoEstudo }
  | { nome: 'redacao'; prova: 'fuvest' | 'enem'; correcao?: CorrecaoRedacao }
  | { nome: 'cartoes'; lista: CartaoRevisao[] | null; i: number; virado: boolean; acertos: number };

export default function EstudoScreen({ pairing, onPedir }: { pairing: Pairing; onPedir: (texto: string) => void }) {
  const { palette, tokens } = useTheme();
  const folgaDaBarra = useFolgaDaBarra();
  const folgaTopo = useFolgaDoTopo();
  const aoRolar = useRolagemDaBarra();
  const ativa = useAbaAtiva();
  const rolagem = useRef<ScrollView>(null);
  const [st, setSt] = useState<EstudoStatus | null>(null);
  const [edital, setEdital] = useState<EstudoMateria[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [prova, setProva] = useState<ProvaEstudo>('fuvest');
  const [tela, setTelaBruta] = useState<Tela>({ nome: 'painel' });
  const [puxando, setPuxando] = useState(false);
  const [agora, setAgora] = useState(Date.now());
  const telaRef = useRef(tela);
  telaRef.current = tela;
  const setTela = useCallback((t: Tela) => { setTelaBruta(t); rolagem.current?.scrollTo({ y: 0, animated: false }); }, []);

  const carregar = useCallback(async () => {
    try {
      const [s, e] = await Promise.all([callRpc(pairing, 'estudo.status', {}, { timeoutMs: 15000 }), callRpc(pairing, 'estudo.edital', {}, { timeoutMs: 15000 })]);
      setSt(s); setEdital(e.materias); setErro(null);
    } catch (err) { setErro(errMessage(err)); }
  }, [pairing]);
  useEffect(() => { void carregar(); }, [carregar]);
  useAoReativar(() => { if (telaRef.current.nome === 'painel') void carregar(); });

  // Voltar do Android dentro da aba: volta ao painel (no quiz, pede confirmação).
  useEffect(() => {
    if (!ativa) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const t = telaRef.current;
      if (t.nome === 'painel') return false;
      if (t.nome === 'quiz') { sairDoQuiz(); return true; }
      if (t.nome !== 'carregando') setTela({ nome: 'painel' });
      return true;
    });
    return () => sub.remove();
  });

  // Relógio do simulado.
  const quiz = tela.nome === 'quiz' ? tela : null;
  useEffect(() => {
    if (!quiz?.cronometro) return;
    const id = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(id);
  }, [quiz?.cronometro, quiz?.i]);
  useEffect(() => {
    if (quiz?.cronometro && agora >= quiz.fimEm) { avancar({ ...quiz, resp: { ...quiz.resp, [quiz.questoes[quiz.i].id]: null } }); }
  });

  async function comecar(tipo: TipoSessaoEstudo, extra: Record<string, string> = {}) {
    void haptica.leve();
    setTela({ nome: 'carregando', texto: CARREGANDO[tipo] });
    try {
      const s = await callRpc(pairing, 'estudo.questoes', { tipo, prova, ...extra }, { timeoutMs: 180000 });
      setAgora(Date.now());
      setTela({ nome: 'quiz', sessao: s.sessao, tipo: s.tipo, questoes: s.questoes, i: 0, resp: {}, sel: null, mostrou: false, cronometro: tipo === 'mini' || tipo === 'simulado', fimEm: Date.now() + SEG * 1000 });
    } catch (err) { Alert.alert('Não consegui', errMessage(err)); setTela({ nome: 'painel' }); }
  }

  function avancar(q: Quiz) {
    if (q.i + 1 >= q.questoes.length) { void terminar(q); return; }
    setTelaBruta({ ...q, i: q.i + 1, sel: null, mostrou: false, fimEm: Date.now() + SEG * 1000 });
    rolagem.current?.scrollTo({ y: 0, animated: false });
  }

  async function terminar(q: Quiz) {
    const respostas = Object.entries(q.resp).map(([id, resposta]) => ({ id, resposta }));
    if (!respostas.length) { setTela({ nome: 'painel' }); return; }
    setTela({ nome: 'carregando', texto: 'Corrigindo…' });
    try {
      const r = await callRpc(pairing, 'estudo.responder', { sessao: q.sessao, respostas }, { timeoutMs: 20000 });
      setTela({ nome: 'resultado', r, questoes: q.questoes, resp: q.resp, tipo: q.tipo });
    } catch (err) { Alert.alert('Não consegui corrigir', errMessage(err)); setTela({ nome: 'painel' }); }
    void carregar();
  }

  function sairDoQuiz() {
    const q = telaRef.current;
    if (q.nome !== 'quiz') return;
    Alert.alert('Sair?', 'O que você já respondeu conta; o resto não.', [{ text: 'Continuar' }, { text: 'Sair', style: 'destructive', onPress: () => void terminar(q) }]);
  }

  function abrirTema(id: string) {
    let titulo = id, materia = '';
    for (const m of edital) { const t = m.temas.find((x) => x.id === id); if (t) { titulo = t.nome; materia = m.nome; } }
    setTela({ nome: 'tema', id, titulo, materia });
    const aqui = () => telaRef.current.nome === 'tema' && (telaRef.current as { id: string }).id === id;
    callRpc(pairing, 'estudo.apostila', { tema: id }, { timeoutMs: 120000 })
      .then((r) => { if (aqui()) setTelaBruta((t) => (t.nome === 'tema' ? { ...t, apostila: r.texto } : t)); })
      .catch((err) => { if (aqui()) setTelaBruta((t) => (t.nome === 'tema' ? { ...t, erro: errMessage(err) } : t)); });
    callRpc(pairing, 'estudo.videos', { tema: id }, { timeoutMs: 90000 })
      .then((r) => { if (aqui()) setTelaBruta((t) => (t.nome === 'tema' ? { ...t, videos: r } : t)); })
      .catch(() => { if (aqui()) setTelaBruta((t) => (t.nome === 'tema' ? { ...t, videos: { videos: [], busca: '' } } : t)); });
  }

  async function abrirCartoes() {
    setTela({ nome: 'cartoes', lista: null, i: 0, virado: false, acertos: 0 });
    try {
      const r = await callRpc(pairing, 'cartoes.list', {}, { timeoutMs: 15000 });
      const venc = new Set(r.vencidos);
      setTelaBruta({ nome: 'cartoes', lista: r.cartoes.filter((c) => venc.has(c.id)), i: 0, virado: false, acertos: 0 });
    } catch (err) { Alert.alert('Não consegui', errMessage(err)); setTela({ nome: 'painel' }); }
  }

  async function marcar(b: BlocoEstudo) {
    void haptica.tique();
    try { setSt(await callRpc(pairing, 'estudo.marcar', { bloco: b.id, feito: !b.feito })); } catch (err) { Alert.alert('Não consegui', errMessage(err)); }
  }

  function fazerBloco(b: BlocoEstudo) {
    if (b.tipo === 'revisao') void abrirCartoes();
    else if (b.tema) abrirTema(b.tema);
    else if (b.tipo === 'simulado') void comecar('mini');
    else if (b.tipo === 'erros') void comecar('erros');
    else if (b.tipo === 'redacao') setTela({ nome: 'redacao', prova: 'fuvest' });
  }

  async function pesquisar(metodo: 'estudo.leituras' | 'estudo.datas') {
    void haptica.leve();
    try { setSt(await callRpc(pairing, metodo, {}, { timeoutMs: 120000 })); } catch (err) { Alert.alert('A pesquisa não achou', errMessage(err)); }
  }

  const cor = { borda: palette.border, sup: palette.surface, mudo: palette.textMuted, pri: palette.primary };
  const raio = tokens.radii.lg;
  const voltarAoPainel = () => setTela({ nome: 'painel' });

  // ---------- telas ----------
  function painel() {
    if (!st) return erro ? <Text variant="body" color={cor.mudo} style={{ textAlign: 'center', marginTop: 48 }}>O Estudo mora no PC. {erro}</Text> : <ActivityIndicator color={cor.pri} style={{ marginTop: 40 }} />;
    const resp = st.materias.filter((m) => m.n);
    return (
      <>
        {st.proxima && <Text variant="caption">{st.proxima.prova} {st.proxima.fase}: faltam {st.proxima.dias} dias</Text>}
        <Secao titulo="Hoje">
          <Cartao style={{ gap: 0, paddingVertical: 4 }}>
            {st.plano.length ? st.plano.map((b, i) => (
              <View key={b.id} style={[styles.bloco, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: cor.borda }]}>
                <Pressable onPress={() => void marcar(b)} hitSlop={8} style={[styles.check, { borderColor: b.feito ? cor.pri : cor.borda, backgroundColor: b.feito ? cor.pri : 'transparent' }]} accessibilityRole="checkbox" accessibilityState={{ checked: b.feito }}>
                  {b.feito && <Feather name="check" size={14} color={palette.onPrimary} />}
                </Pressable>
                <Pressable onPress={() => !b.feito && fazerBloco(b)} style={{ flex: 1, opacity: b.feito ? 0.5 : 1 }}>
                  <Text variant="body" style={{ fontWeight: '600' }}>{b.titulo}{b.essencial ? '' : <Text variant="caption"> · extra</Text>}</Text>
                  <Text variant="caption">{b.detalhe}</Text>
                </Pressable>
                {!b.feito && b.tipo !== 'leitura' && <Feather name="chevron-right" size={18} color={cor.mudo} />}
              </View>
            )) : <Text variant="caption" style={{ padding: 10 }}>Nada para hoje.</Text>}
          </Cartao>
        </Secao>
        <Secao titulo="Treinar">
          <View style={styles.chips}>{PROVAS.map(([id, n]) => <Chip key={id} rotulo={n} on={prova === id} aoTocar={() => setProva(id)} />)}</View>
          <View style={styles.chips}>
            <Botao rotulo="Mini-simulado · 15" icone="clock" aoTocar={() => void comecar('mini')} />
            <Botao rotulo="Simulado · 45" icone="clock" aoTocar={() => void comecar('simulado')} />
            <Botao rotulo={`Erros (${st.erros})`} icone="repeat" desligado={!st.erros} aoTocar={() => void comecar('erros')} />
            <Botao rotulo={`Cartões${st.cartoesVencidos ? ` (${st.cartoesVencidos})` : ''}`} icone="layers" aoTocar={() => void abrirCartoes()} />
          </View>
          <Text variant="caption">Por matéria, 10 questões com correção na hora:</Text>
          <View style={styles.chips}>{edital.map((m) => <Chip key={m.id} rotulo={m.nome} aoTocar={() => void comecar('materia', { materia: m.id })} />)}</View>
          <Text variant="caption">Questões geradas no estilo da prova, não oficiais.</Text>
        </Secao>
        <Secao titulo="Desempenho">
          {resp.length ? <Cartao>{resp.map((m) => <Barra key={m.id} nome={m.nome} ok={m.ok} n={m.n} />)}</Cartao> : <Text variant="caption">Faça um treino e o acerto por matéria aparece aqui.</Text>}
          {st.fracos.length > 0 && <View style={styles.chips}>{st.fracos.map((f) => <Chip key={f.tema} alerta rotulo={`${f.nome} ${Math.round(f.acc * 100)}%`} aoTocar={() => abrirTema(f.tema)} />)}</View>}
          {st.ultimo && <Text variant="caption">Último simulado: {st.ultimo.ok}/{st.ultimo.n} em {new Date(st.ultimo.em).toLocaleDateString('pt-BR')}.</Text>}
        </Secao>
        <Secao titulo="Temas">
          {edital.map((m) => <MateriaDobravel key={m.id} m={m} aoTema={abrirTema} />)}
        </Secao>
        <Secao titulo="Redação" acao={{ rotulo: 'Corrigir uma', icone: 'edit-3', aoTocar: () => setTela({ nome: 'redacao', prova: 'fuvest' }) }}>
          {st.redacoes.length ? st.redacoes.slice().reverse().map((r) => <Text key={r.em} variant="caption" color={palette.text}><Text variant="caption" style={{ fontWeight: '700' }}>{r.nota}/{r.max}</Text> · {r.prova === 'enem' ? 'Enem' : 'Fuvest'} · {new Date(r.em).toLocaleDateString('pt-BR')}{r.resumo ? ` — ${r.resumo}` : ''}</Text>)
            : <Text variant="caption">Escreva ou fotografe a folha; a Ely dá a nota pelos critérios da Fuvest ou do Enem.</Text>}
        </Secao>
        <Secao titulo={`Leituras da Fuvest${st.leituras?.ano ? ` ${st.leituras.ano}` : ''}`} acao={{ rotulo: st.leituras ? 'Atualizar' : 'Buscar a lista', icone: 'search', aoTocar: () => void pesquisar('estudo.leituras') }}>
          {st.leituras ? (
            <>
              {st.leituras.lista.map((o) => (
                <View key={o.id} style={styles.linha}>
                  <Pressable onPress={async () => { void haptica.tique(); try { setSt(await callRpc(pairing, 'estudo.marcarLeitura', { id: o.id, lida: !o.lida })); } catch { /* fica */ } }} hitSlop={8} style={[styles.check, { borderColor: o.lida ? cor.pri : cor.borda, backgroundColor: o.lida ? cor.pri : 'transparent' }]} accessibilityRole="checkbox" accessibilityState={{ checked: o.lida }}>
                    {o.lida && <Feather name="check" size={14} color={palette.onPrimary} />}
                  </Pressable>
                  <Text variant="body" style={{ flex: 1 }}>{o.titulo}{o.autor ? <Text variant="caption"> · {o.autor}</Text> : null}</Text>
                  <Pressable onPress={() => onPedir(`Me faz um resumo de ${o.titulo}${o.autor ? `, de ${o.autor}` : ''}, para a Fuvest: enredo, personagens, contexto e o que costuma cair.`)} hitSlop={8}><Text variant="label" color={cor.pri}>Resumo</Text></Pressable>
                </View>
              ))}
              <Fontes fontes={st.leituras.fontes} />
            </>
          ) : <Text variant="caption">A lista oficial vem por pesquisa, com a fonte.</Text>}
        </Secao>
        <Secao titulo="Provas" acao={{ rotulo: st.datas ? 'Atualizar' : 'Buscar as datas', icone: 'calendar', aoTocar: () => void pesquisar('estudo.datas') }}>
          {st.datas ? (
            <>
              {st.datas.lista.map((d) => <Text key={`${d.prova}${d.fase}`} variant="body"><Text variant="body" style={{ fontWeight: '600' }}>{d.prova}</Text> {d.fase} · {new Date(`${d.data}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}</Text>)}
              <Fontes fontes={st.datas.fontes} />
            </>
          ) : <Text variant="caption">As datas oficiais vêm por pesquisa; com elas, o plano muda na reta final.</Text>}
        </Secao>
      </>
    );
  }

  function telaTema(t: Extract<Tela, { nome: 'tema' }>) {
    return (
      <>
        <Voltar aoTocar={voltarAoPainel} />
        <View style={{ gap: 4 }}>
          <Text variant="caption">{t.materia}</Text>
          <Text variant="heading">{t.titulo}</Text>
        </View>
        <View style={styles.chips}>
          <Botao principal rotulo="Treinar 8 questões" icone="play" aoTocar={() => void comecar('tema', { tema: t.id })} />
          <Botao rotulo="Conversar com a Ely" icone="message-circle" aoTocar={() => onPedir(`Me explica ${t.titulo} (${t.materia}) para o vestibular, com exemplos, e depois me faz perguntas.`)} />
        </View>
        <Secao titulo="Vídeos">
          {t.videos === undefined ? <Text variant="caption">Procurando vídeos…</Text> : t.videos.videos.length ? t.videos.videos.map((v) => (
            <Pressable key={v.url} onPress={() => void Linking.openURL(v.url)} style={styles.linha} accessibilityRole="link">
              <Feather name="play-circle" size={18} color={cor.pri} />
              <View style={{ flex: 1 }}><Text variant="body" numberOfLines={2}>{v.titulo}</Text><Text variant="caption">{v.canal}</Text></View>
            </Pressable>
          )) : <Text variant="caption">A pesquisa não achou agora.</Text>}
          {!!t.videos?.busca && <Pressable onPress={() => void Linking.openURL(t.videos!.busca)}><Text variant="label" color={cor.pri}>Buscar no YouTube</Text></Pressable>}
        </Secao>
        <Secao titulo="Resumo">
          <Cartao>{t.apostila ? <Markdown texto={t.apostila} cor={palette.text} /> : t.erro ? <Text variant="caption">{t.erro}</Text> : <View style={styles.linha}><ActivityIndicator size="small" color={cor.pri} /><Text variant="caption">Escrevendo o resumo…</Text></View>}</Cartao>
        </Secao>
      </>
    );
  }

  function telaQuiz(q: Quiz) {
    const questao = q.questoes[q.i];
    const corrigindo = !q.cronometro && q.mostrou;
    const r = Math.max(0, Math.ceil((q.fimEm - agora) / 1000));
    return (
      <>
        <View style={styles.linha}>
          <Voltar aoTocar={sairDoQuiz} rotulo="Sair" />
          <Text variant="caption" style={{ flex: 1, textAlign: 'center' }}>{NOME_TIPO[q.tipo]} · {q.i + 1}/{q.questoes.length}</Text>
          {q.cronometro ? <Text variant="label" color={r <= 20 ? palette.error : palette.text} style={{ fontVariant: ['tabular-nums'] }}>{Math.floor(r / 60)}:{String(r % 60).padStart(2, '0')}</Text> : <View style={{ width: 40 }} />}
        </View>
        <View style={[styles.trilho, { backgroundColor: palette.primarySoft, flex: 0 }]}><View style={{ width: `${Math.round((q.i / q.questoes.length) * 100)}%`, height: '100%', backgroundColor: cor.pri }} /></View>
        <Markdown texto={questao.enunciado} cor={palette.text} />
        <View style={{ gap: 8 }}>
          {questao.alternativas.map((a, j) => {
            const certa = corrigindo && j === questao.certa;
            const errada = corrigindo && j === q.sel && j !== questao.certa;
            const sel = !corrigindo && j === q.sel;
            return (
              <Pressable key={j} disabled={corrigindo} onPress={() => { void haptica.tique(); setTelaBruta({ ...q, sel: j }); }}
                style={[styles.alt, { borderRadius: raio, borderColor: certa ? palette.success : errada ? palette.error : sel ? cor.pri : cor.borda, backgroundColor: sel ? palette.primarySoft : errada ? palette.errorSoft : cor.sup }]} accessibilityRole="radio" accessibilityState={{ selected: sel }}>
                <Text variant="label" color={sel ? cor.pri : cor.mudo}>{LETRAS[j]}</Text>
                <Text variant="body" style={{ flex: 1 }}>{a}</Text>
              </Pressable>
            );
          })}
        </View>
        {corrigindo && (
          <Cartao style={{ borderColor: q.sel === questao.certa ? palette.success : palette.error }}>
            <Text variant="body"><Text variant="body" style={{ fontWeight: '700' }}>{q.sel === questao.certa ? 'Certa. ' : `Era a ${LETRAS[questao.certa]}. `}</Text>{questao.explicacao}</Text>
          </Cartao>
        )}
        {corrigindo
          ? <Botao principal rotulo={q.i + 1 < q.questoes.length ? 'Próxima' : 'Ver resultado'} aoTocar={() => avancar(q)} />
          : <Botao principal desligado={q.sel === null} rotulo={q.cronometro ? (q.i + 1 < q.questoes.length ? 'Confirmar e seguir' : 'Terminar') : 'Responder'} aoTocar={() => {
              const resp = { ...q.resp, [questao.id]: q.sel };
              if (q.cronometro) avancar({ ...q, resp }); else setTelaBruta({ ...q, resp, mostrou: true });
            }} />}
      </>
    );
  }

  function telaResultado(t: Extract<Tela, { nome: 'resultado' }>) {
    const nomeMat = (id: string) => edital.find((m) => m.id === id)?.nome ?? id;
    const erradas = t.questoes.filter((q) => q.id in t.resp && t.resp[q.id] !== q.certa);
    return (
      <>
        <View style={{ gap: 4 }}>
          <Text variant="caption">{NOME_TIPO[t.tipo]}</Text>
          <Text variant="display">{t.r.ok} de {t.r.n}</Text>
          <Text variant="caption">{pct(t.r.ok, t.r.n)} de acerto{erradas.length ? ` · ${erradas.length} ${erradas.length === 1 ? 'erro foi' : 'erros foram'} para o caderno e viraram cartão` : ''}.</Text>
        </View>
        {t.r.porMateria.length > 1 && <Secao titulo="Por matéria"><Cartao>{t.r.porMateria.map((m) => <Barra key={m.materia} nome={nomeMat(m.materia)} ok={m.ok} n={m.n} />)}</Cartao></Secao>}
        {erradas.length > 0 && (
          <Secao titulo="Correção">
            {erradas.map((q) => (
              <Cartao key={q.id}>
                <Markdown texto={q.enunciado} cor={palette.text} />
                <Text variant="caption">Você: {t.resp[q.id] === null ? 'sem resposta' : `${LETRAS[t.resp[q.id]!]}) ${q.alternativas[t.resp[q.id]!]}`}</Text>
                <Text variant="body" style={{ fontWeight: '600' }}>Certa: {LETRAS[q.certa]}) {q.alternativas[q.certa]}</Text>
                <Text variant="caption">{q.explicacao}</Text>
              </Cartao>
            ))}
          </Secao>
        )}
        <Botao principal rotulo="Voltar ao Estudo" aoTocar={() => setTela({ nome: 'painel' })} />
      </>
    );
  }

  function telaCartoes(t: Extract<Tela, { nome: 'cartoes' }>) {
    const c = t.lista?.[t.i];
    if (!t.lista) return <><Voltar aoTocar={voltarAoPainel} /><ActivityIndicator color={cor.pri} style={{ marginTop: 40 }} /></>;
    if (!c) return <><Voltar aoTocar={voltarAoPainel} /><Text variant="heading">{t.lista.length ? 'Revisão feita' : 'Nada para revisar hoje'}</Text><Text variant="caption">{t.lista.length ? `${t.acertos} de ${t.lista.length} de primeira.` : 'Os erros dos treinos voltam aqui no dia certo.'}</Text></>;
    const responder = async (acertou: boolean) => {
      void haptica.tique();
      try { await callRpc(pairing, 'cartoes.responder', { id: c.id, acertou }, { timeoutMs: 10000 }); } catch (err) { Alert.alert('Não consegui', errMessage(err)); }
      setTelaBruta({ ...t, i: t.i + 1, virado: false, acertos: t.acertos + (acertou ? 1 : 0) });
      if (t.i + 1 >= t.lista!.length) void carregar();
    };
    return (
      <>
        <Voltar aoTocar={voltarAoPainel} />
        <Text variant="caption">Cartão {t.i + 1} de {t.lista.length}</Text>
        <Cartao style={{ padding: 20 }}>
          <Text variant="subheading">{c.frente}</Text>
          {t.virado && <Text variant="body" style={{ fontWeight: '600', marginTop: 12 }}>{c.verso}</Text>}
        </Cartao>
        {t.virado
          ? <View style={styles.chips}><Botao principal rotulo="Acertei" icone="check" aoTocar={() => void responder(true)} /><Botao rotulo="Errei" icone="x" aoTocar={() => void responder(false)} /></View>
          : <Botao principal rotulo="Mostrar a resposta" aoTocar={() => setTelaBruta({ ...t, virado: true })} />}
      </>
    );
  }

  const corpo = tela.nome === 'painel' ? painel()
    : tela.nome === 'carregando' ? <View style={[styles.linha, { marginTop: 40, justifyContent: 'center' }]}><ActivityIndicator color={cor.pri} /><Text variant="caption">{tela.texto}</Text></View>
    : tela.nome === 'tema' ? telaTema(tela)
    : tela.nome === 'quiz' ? telaQuiz(tela)
    : tela.nome === 'resultado' ? telaResultado(tela)
    : tela.nome === 'redacao' ? <Redacao pairing={pairing} tela={tela} setTela={setTela} aoCorrigir={() => void carregar()} />
    : telaCartoes(tela);

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Estudo" flutuante />
      <ScrollView
        ref={rolagem}
        onScroll={aoRolar}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: tokens.spacing.lg, paddingTop: folgaTopo, gap: tokens.spacing.lg, paddingBottom: Math.max(120, tokens.spacing.lg + folgaDaBarra) }}
        refreshControl={tela.nome === 'painel' ? <RefreshControl refreshing={puxando} onRefresh={async () => { setPuxando(true); await carregar(); setPuxando(false); }} tintColor={cor.pri} colors={[cor.pri]} /> : undefined}
      >
        {corpo}
      </ScrollView>
    </View>
  );
}

// ---------- peças (fora da tela: definidas dentro, remontariam a cada render) ----------

type Icone = keyof typeof Feather.glyphMap;

function Secao({ titulo, acao, children }: { titulo: string; acao?: { rotulo: string; icone: Icone; aoTocar: () => void }; children: React.ReactNode }) {
  const { palette } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.linha}>
        <Text variant="label" color={palette.textMuted} style={{ flex: 1 }}>{titulo}</Text>
        {acao && <Pressable onPress={acao.aoTocar} hitSlop={10} style={styles.linha} accessibilityRole="button"><Feather name={acao.icone} size={14} color={palette.primary} /><Text variant="label" color={palette.primary}>{acao.rotulo}</Text></Pressable>}
      </View>
      {children}
    </View>
  );
}

function Chip({ rotulo, on, aoTocar, alerta }: { rotulo: string; on?: boolean; aoTocar?: () => void; alerta?: boolean }) {
  const { palette } = useTheme();
  return (
    <Pressable onPress={aoTocar} style={[styles.chip, { borderColor: alerta ? palette.error : on ? palette.primary : palette.border, backgroundColor: on ? palette.primarySoft : 'transparent' }]} accessibilityRole="button" accessibilityState={{ selected: !!on }}>
      <Text variant="caption" color={alerta ? palette.error : palette.text}>{rotulo}</Text>
    </Pressable>
  );
}

function Botao({ rotulo, icone, aoTocar, principal, desligado }: { rotulo: string; icone?: Icone; aoTocar: () => void; principal?: boolean; desligado?: boolean }) {
  const { palette } = useTheme();
  return (
    <Pressable onPress={aoTocar} disabled={desligado} style={[styles.botao, { opacity: desligado ? 0.45 : 1, backgroundColor: principal ? palette.primary : palette.surfaceRaised, borderColor: principal ? palette.primary : palette.border }]} accessibilityRole="button">
      {icone && <Feather name={icone} size={15} color={principal ? palette.onPrimary : palette.text} />}
      <Text variant="label" color={principal ? palette.onPrimary : palette.text}>{rotulo}</Text>
    </Pressable>
  );
}

function Voltar({ aoTocar, rotulo = 'Estudo' }: { aoTocar: () => void; rotulo?: string }) {
  const { palette } = useTheme();
  return <Pressable onPress={aoTocar} hitSlop={10} style={styles.linha} accessibilityRole="button"><Feather name="arrow-left" size={16} color={palette.textMuted} /><Text variant="label" color={palette.textMuted}>{rotulo}</Text></Pressable>;
}

function Barra({ nome, ok, n }: { nome: string; ok: number; n: number }) {
  const { palette } = useTheme();
  return (
    <View style={styles.linha}>
      <Text variant="caption" color={palette.text} style={{ width: 110 }} numberOfLines={1}>{nome}</Text>
      <View style={[styles.trilho, { backgroundColor: palette.primarySoft }]}><View style={{ width: `${Math.round((ok / Math.max(1, n)) * 100)}%`, height: '100%', backgroundColor: palette.primary, borderRadius: 3 }} /></View>
      <Text variant="caption" style={{ width: 64, textAlign: 'right' }}>{pct(ok, n)} · {n}</Text>
    </View>
  );
}

function Cartao({ children, style }: { children: React.ReactNode; style?: object }) {
  const { palette, tokens } = useTheme();
  return <View style={[styles.cartao, { borderColor: palette.border, backgroundColor: palette.surface, borderRadius: tokens.radii.lg }, style]}>{children}</View>;
}

function Fontes({ fontes }: { fontes: string[] }) {
  const { palette } = useTheme();
  if (!fontes.length) return null;
  return (
    <View style={styles.chips}>
      <Text variant="caption">Fonte:</Text>
      {fontes.map((u) => { let h = u; try { h = new URL(u).hostname.replace(/^www\./, ''); } catch { /* fica a url */ } return <Pressable key={u} onPress={() => void Linking.openURL(u)}><Text variant="caption" color={palette.primary}>{h}</Text></Pressable>; })}
    </View>
  );
}

function MateriaDobravel({ m, aoTema }: { m: EstudoMateria; aoTema: (id: string) => void }) {
  const { palette } = useTheme();
  const [aberta, setAberta] = useState(false);
  const ok = m.temas.reduce((s, t) => s + t.ok, 0), n = m.temas.reduce((s, t) => s + t.n, 0);
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border, paddingTop: 8, gap: 6 }}>
      <Pressable onPress={() => setAberta((a) => !a)} style={styles.linha} accessibilityRole="button" accessibilityState={{ expanded: aberta }}>
        <Text variant="body" style={{ flex: 1 }}>{m.nome}</Text>
        <Text variant="caption">{pct(ok, n)}</Text>
        <Feather name={aberta ? 'chevron-up' : 'chevron-down'} size={16} color={palette.textMuted} />
      </Pressable>
      {aberta && m.temas.map((t) => (
        <Pressable key={t.id} onPress={() => aoTema(t.id)} style={[styles.linha, { paddingLeft: 8, paddingVertical: 4 }]}>
          <Text variant="body" style={{ flex: 1 }}>{t.nome}</Text>
          <Text variant="caption">{t.n ? `${pct(t.ok, t.n)} · ${t.n}` : 'novo'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Redacao({ pairing, tela, setTela, aoCorrigir }: { pairing: Pairing; tela: Extract<Tela, { nome: 'redacao' }>; setTela: (t: Tela) => void; aoCorrigir: () => void }) {
  const { palette, tokens } = useTheme();
  const [prova, setProva] = useState<'fuvest' | 'enem'>(tela.prova);
  const [tema, setTema] = useState('');
  const [texto, setTexto] = useState('');
  const [foto, setFoto] = useState<{ nome: string; mime: string; base64: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const c = tela.correcao;

  if (c) {
    return (
      <>
        <Voltar aoTocar={() => setTela({ nome: 'painel' })} />
        <View style={{ gap: 4 }}>
          <Text variant="caption">Redação · {prova === 'enem' ? 'Enem' : 'Fuvest'} · estimativa</Text>
          <Text variant="display">{c.nota} / {c.max}</Text>
          {!!c.resumo && <Text variant="caption">{c.resumo}</Text>}
        </View>
        {c.criterios.map((k) => (
          <Cartao key={k.nome}>
            <View style={styles.linha}><Text variant="body" style={{ flex: 1, fontWeight: '600' }}>{k.nome}</Text><Text variant="label" color={palette.primary}>{k.nota}/{k.max}</Text></View>
            <Text variant="caption">{k.comentario}</Text>
          </Cartao>
        ))}
        {c.melhorar.length > 0 && <View style={{ gap: 6 }}><Text variant="label" color={palette.textMuted}>Para a próxima</Text>{c.melhorar.map((m) => <Text key={m} variant="body">• {m}</Text>)}</View>}
        <Botao rotulo="Corrigir outra" aoTocar={() => setTela({ nome: 'redacao', prova })} />
      </>
    );
  }

  async function escolherFoto() {
    const r = await emFluxoExterno(() => DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true }));
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    if ((a.size ?? 0) > 9_000_000) { Alert.alert('Foto grande demais', 'Até 9 MB.'); return; }
    try { setFoto({ nome: a.name, mime: a.mimeType ?? 'image/jpeg', base64: await new File(a.uri).base64() }); } catch (err) { Alert.alert('Não consegui ler a foto', errMessage(err)); }
  }

  async function corrigir() {
    if (!texto.trim() && !foto) { Alert.alert('Falta a redação', 'Cole o texto ou escolha a foto da folha.'); return; }
    setEnviando(true);
    try {
      const correcao = await callRpc(pairing, 'estudo.redacao', { prova, texto: texto.trim() || undefined, tema: tema.trim() || undefined, imagem: foto ? { mime: foto.mime, base64: foto.base64 } : undefined }, { timeoutMs: 150000 });
      setTela({ nome: 'redacao', prova, correcao });
      aoCorrigir();
    } catch (err) { Alert.alert('Não consegui corrigir', errMessage(err)); }
    setEnviando(false);
  }

  const campo = { borderColor: palette.border, backgroundColor: palette.surface, color: palette.text, borderRadius: tokens.radii.lg };
  return (
    <>
      <Voltar aoTocar={() => setTela({ nome: 'painel' })} />
      <View style={{ gap: 4 }}>
        <Text variant="heading">Corrigir uma redação</Text>
        <Text variant="caption">Cole o texto ou mande a foto da folha. A nota é uma estimativa pelos critérios da prova.</Text>
      </View>
      <View style={styles.chips}><Chip rotulo="Fuvest" on={prova === 'fuvest'} aoTocar={() => setProva('fuvest')} /><Chip rotulo="Enem" on={prova === 'enem'} aoTocar={() => setProva('enem')} /></View>
      <TextInput value={tema} onChangeText={setTema} placeholder="Tema proposto (opcional)" placeholderTextColor={palette.textFaint} maxLength={300} style={[styles.campo, campo]} />
      <TextInput value={texto} onChangeText={setTexto} placeholder="Cole aqui a redação…" placeholderTextColor={palette.textFaint} multiline textAlignVertical="top" style={[styles.campo, campo, { minHeight: 220 }]} />
      <View style={styles.chips}>
        <Botao rotulo={foto ? foto.nome.slice(0, 24) : 'Foto da folha'} icone="camera" aoTocar={() => void escolherFoto()} />
        <Botao principal rotulo={enviando ? 'Corrigindo…' : 'Corrigir'} icone="check" desligado={enviando} aoTocar={() => void corrigir()} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  botao: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  cartao: { gap: 8, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  bloco: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 2 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  trilho: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  alt: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 13, borderWidth: StyleSheet.hairlineWidth },
  campo: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
});
