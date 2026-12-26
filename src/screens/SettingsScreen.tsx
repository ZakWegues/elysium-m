import { useCallback, useEffect, useState } from 'react';
import * as Application from 'expo-application';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { Icone, type NomeDeIcone } from '../components/Icone';
import * as Clipboard from 'expo-clipboard';
import * as Updates from 'expo-updates';
import { CartaoIlha } from '../components/hoje/CartaoIlha';
import { SecaoAjustesPc } from './ajustes/SecaoAjustesPc';
import AvisoAtualizacao from '../components/AvisoAtualizacao';
import { versaoInstalada } from '../lib/atualizacao';
import { aplicarOta, procurarOta } from '../lib/atualizacaoOta';
import { MOV } from '../lib/motion';
import { haptica } from '../lib/haptica';
import { definirNotificacoesAtivas, notificacoesAtivas, pedirPermissao } from '../lib/notificacoes';
import { listarPcs, Pairing } from '../lib/pairing';
import { ligarJunto, useJunto } from '../lib/temaJunto';
import { IP_DA_PONTE } from '../lib/ponte';
import { useEstadoPc } from '../lib/estadoPc';
import { buscarChavesDoPc, definirModoEly, esquecerChaves, ROTULO_MODO, temChaves, useModoEly, type ModoEly } from '../lib/elySozinha';
import { modoDaIlha } from '../lib/ilha';
import { resumoDaEly, resumoDaMemoria, resumoDoPareamento, resumoDoPc, resumoDosAvisos } from '../lib/resumosAjustes';
import type { GrupoAjustesPc, ModoDaLista } from '../lib/rpc';
import { callRpc, EstadoHermes, Perfil, PushCategory, PushPrefs } from '../lib/rpc';
import { pushAvailability, registerForPush } from '../lib/pushNotifications';
import { errMessage } from '../lib/errors';
import { erroDe } from '../lib/textos';
import { irPara } from '../lib/irPara';
import { buscarAjustes, secaoDe, SECOES, type SecaoAjustes } from '../lib/ajustesIndice';
import { useTheme, palettes, getPalette, ROTULO_FAMILIA, ROTULO_APARENCIA, FamiliaEscolha, ThemeName } from '../theme';
import { PAPEIS, type PapelId } from '../theme/fundo';
import { escolherImagemDeFundo } from '../theme/fundoGaleria';
import {
  ActionSheet, Button, ConfirmDialog, IconButton, ListGroup, ListRow, SectionHeader, SegmentedControl, Sheet, Snackbar, Text, TextField, useDesfazer,
  type EstadoDesfazer,
} from '../components/ui';
import { PainelMemoria } from './ControlScreen';
import { falaAntecipadaLigada, lerRespostasEscritas, ligarFalaAntecipada, ligarLerRespostasEscritas } from '../lib/falar';
import { ligarPalavra, palavraLigada, useEstadoPalavra } from '../lib/palavraNoCelular';
import { trocarModo, useModo } from '../lib/modo';
import { ligarBrilhoSegueAparelho, useBrilhoSegueAparelho } from '../lib/brilhoAparelho';
import { mudarLume, useAjusteDoLume } from '../lib/lume';
import { peleDoLume } from '../lib/lumeRegras';
import { LumeNosApps } from '../components/lume/LumeNosApps';
import { AjustesDoLume } from '../components/lume/AjustesDoLume';
import { ligarBarraVidro, useBarraVidro } from '../lib/barraVidro';
import { DesignsDosLugares } from '../components/ajustes/DesignsDosLugares';
import { ligarLumeFora, TEM_LUME_FORA, useLumeFora } from '../lib/lumeFlutuante';
import { ligarEconomia, useEconomia } from '../lib/ritmo';
import { BARRA_VIDRO } from '../components/BarraVidro';
import { SecaoNotificacoes } from './ajustes/SecaoNotificacoes';
import { SecaoElyPuxa } from './ajustes/SecaoElyPuxa';
import { SecaoConexoes } from './ajustes/SecaoConexoes';
import { VIDRO_NATIVO } from '../components/vidro/VidroNativo';

/**
 * 20/12 (Etapa 2) — os Ajustes em 8 grupos, numa lista (o dono: "configurações muito confusas,
 * tudo igual"). Antes eram 8 azulejos iguais em grade, cada um misturando coisas; agora:
 * Você · Ely · Aparência · Notificações · PC · Conexão e aparelhos · Sobre e ajuda · Zona de perigo.
 * Cada linha mostra o que está valendo; a busca no topo acha um ajuste pelo nome ou sinônimo;
 * texto salva sozinho ao sair do campo ("Salvo"); o que não volta (desparear, esquecer chaves)
 * mora no fim, em vermelho, com confirmação.
 */

const FAMILIA_OPTIONS: { value: FamiliaEscolha; label: string; icon: NomeDeIcone; nota: string }[] = [
  { value: 'dark', label: ROTULO_FAMILIA.dark, icon: 'circle', nota: 'Chapado, claro ou escuro' },
  { value: 'glass', label: ROTULO_FAMILIA.glass, icon: 'droplet', nota: 'Vidro sobre orbes coloridas' },
  { value: 'stark', label: ROTULO_FAMILIA.stark, icon: 'cpu', nota: 'HUD escuro' },
];

export default function SettingsScreen({ pairing, onUnpair, onTrocarPc, onAdicionarPc, secaoInicial }: { pairing: Pairing; onUnpair: () => void; onTrocarPc: (id: string) => void; onAdicionarPc: () => void; /** 13/12 noite: a Ely levou direto a um grupo ("me leva para a aparência"). */ secaoInicial?: string | null }) {
  const { tokens, familiaResolvida, name } = useTheme();
  const [secao, setSecao] = useState<SecaoAjustes | null>(() => secaoDe(secaoInicial));
  const [busca, setBusca] = useState('');
  const [avisos, setAvisos] = useState(false);
  const modo = useModo();
  const fora = useLumeFora();
  const lume = useAjusteDoLume();
  const estadoPc = useEstadoPc();
  const toast = useDesfazer();
  useEffect(() => { notificacoesAtivas().then(setAvisos); }, [secao]);

  // O que cada linha mostra vem do que está valendo — lido ao abrir os Ajustes.
  const [ajustesPc, setAjustesPc] = useState<GrupoAjustesPc[] | null>(null);
  const [estilo, setEstilo] = useState<string | null>(null);
  const [nFatos, setNFatos] = useState<number | null>(null);
  const [nPcs, setNPcs] = useState(1);
  useEffect(() => {
    if (secao) return;
    let vivo = true;
    callRpc(pairing, 'pc.ajustes', {}, { timeoutMs: 8000 }).then((r) => { if (vivo) setAjustesPc(r.grupos); }).catch(() => {});
    callRpc(pairing, 'perfil.get', {}, { timeoutMs: 8000 }).then((p) => { if (vivo) setEstilo(p.estiloResposta); }).catch(() => {});
    callRpc(pairing, 'memory.list', {}, { timeoutMs: 8000 }).then((m) => { if (vivo) setNFatos(m.facts.length); }).catch(() => {});
    listarPcs().then((l) => { if (vivo) setNPcs(l.length); }).catch(() => {});
    return () => { vivo = false; };
  }, [pairing, secao]);

  const cor = getPalette(name, familiaResolvida);
  const resumo: Record<SecaoAjustes, string> = {
    voce: resumoDaMemoria(nFatos),
    ely: [resumoDaEly(ajustesPc, estilo), modo ? `modo ${modo.nome}` : null].filter(Boolean).join(' · '),
    aparencia: cor.rotulo.startsWith(ROTULO_FAMILIA[familiaResolvida]) ? cor.rotulo.replace(' — ', ' · ') : `${ROTULO_FAMILIA[familiaResolvida]} · ${cor.rotulo}`,
    avisos: resumoDosAvisos(avisos, modoDaIlha() !== 'desligado'),
    lume: lume.ligado || (TEM_LUME_FORA && fora.ligada) ? 'Mexe no PC para você' : 'Botão desligado',
    pc: resumoDoPc(ajustesPc),
    conexao: resumoDoPareamento(estadoPc.online, pairing.activeIp === IP_DA_PONTE, nPcs),
    sobre: `Versão ${versaoInstalada()}`,
    perigo: '',
  };

  if (!secao) {
    const achados = buscarAjustes(busca);
    const grupo = (ids: SecaoAjustes[]) => (
      <ListGroup>
        {ids.map((id, i) => {
          const s = SECOES.find((x) => x.id === id)!;
          return (
            <ListRow key={id} icone={s.icone as NomeDeIcone} area={s.area ?? undefined} titulo={s.titulo} valor={resumo[id]} acessorio="seta"
              perigo={id === 'perigo'} divisor={i > 0} onPress={() => setSecao(id)} />
          );
        })}
      </ListGroup>
    );
    return (
      <View style={{ gap: tokens.spacing.md }}>
        <TextField value={busca} onChangeText={setBusca} placeholder="Buscar nos ajustes" returnKeyType="search" accessibilityLabel="Buscar nos ajustes" />
        {busca.trim().length >= 2 ? (
          achados.length ? (
            <ListGroup>
              {achados.map((a, i) => (
                <ListRow key={a.nome} titulo={a.nome} valor={SECOES.find((s) => s.id === a.secao)?.titulo} acessorio="seta" divisor={i > 0}
                  onPress={() => { setBusca(''); if (a.nome === 'Conheça o ELYSIUM') irPara('tour'); else setSecao(a.secao); }} />
              ))}
            </ListGroup>
          ) : <Text variant="caption" style={{ textAlign: 'center' }}>Nada com "{busca.trim()}".</Text>
        ) : (
          <>
            {grupo(['voce', 'ely', 'lume', 'aparencia', 'avisos'])}
            {grupo(['pc', 'conexao', 'sobre'])}
            {grupo(['perigo'])}
            <ListGroup>
              <ListRow icone="compass" area="ely" titulo="Conheça o ELYSIUM" acessorio="seta" onPress={() => irPara('tour')} />
            </ListGroup>
          </>
        )}
      </View>
    );
  }

  return (
    <Animated.View entering={FadeIn.duration(MOV.base).reduceMotion(ReduceMotion.System)} style={{ gap: tokens.spacing.lg }}>
      <Voltar titulo={SECOES.find((s) => s.id === secao)!.titulo} onPress={() => setSecao(null)} />
      {secao === 'voce' && <SecaoVoce pairing={pairing} toast={toast} />}
      {secao === 'ely' && <SecaoEly pairing={pairing} toast={toast} />}
      {secao === 'lume' && <SecaoLume pairing={pairing} />}
      {secao === 'aparencia' && <SecaoAparencia pairing={pairing} />}
      {secao === 'avisos' && <SecaoAvisos pairing={pairing} />}
      {secao === 'pc' && (<><CerebroHermes pairing={pairing} /><SecaoAjustesPc pairing={pairing} /></>)}
      {secao === 'conexao' && <SecaoConexao pairing={pairing} onTrocarPc={onTrocarPc} onAdicionarPc={onAdicionarPc} />}
      {secao === 'sobre' && <SecaoSobre pairing={pairing} toast={toast} />}
      {secao === 'perigo' && <SecaoPerigo onUnpair={onUnpair} toast={toast} />}
      <Snackbar estado={toast} />
    </Animated.View>
  );
}

function Voltar({ titulo, onPress }: { titulo: string; onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={12} accessibilityRole="button" accessibilityHint="Volta aos Ajustes" style={styles.voltar}>
      <Icone name="chevron-left" size={20} color={palette.primary} />
      <Text variant="subheading">{titulo}</Text>
    </Pressable>
  );
}

/** Lê e grava o perfil do PC (o jeito de responder mora lá — vale no PC e aqui). */
function usePerfil(pairing: Pairing, toast: EstadoDesfazer) {
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    callRpc(pairing, 'perfil.get').then(setPerfil).catch((e) => setErro(erroDe('ler o seu perfil', errMessage(e))));
  }, [pairing]);
  const gravar = useCallback(async (patch: Partial<Perfil>, aviso = 'Salvo') => {
    setSalvando(true);
    try { setPerfil(await callRpc(pairing, 'perfil.set', patch)); void haptica.leve(); toast.mostrar(aviso); }
    catch (e) { Alert.alert('Não salvei', erroDe('salvar', errMessage(e))); }
    finally { setSalvando(false); }
  }, [pairing, toast]);
  return { perfil, erro, salvando, gravar };
}

/** Você: como a Ely te chama, as suas instruções e o que ela sabe de você. */
function SecaoVoce({ pairing, toast }: { pairing: Pairing; toast: EstadoDesfazer }) {
  const { palette, tokens } = useTheme();
  const { perfil, erro, gravar } = usePerfil(pairing, toast);
  const [tratamento, setTratamento] = useState('');
  const [instrucoes, setInstrucoes] = useState('');
  useEffect(() => { if (perfil) { setTratamento(perfil.tratamento ?? ''); setInstrucoes(perfil.instrucoesPessoais); } }, [perfil]);
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      {erro ? <Text variant="caption">{erro}</Text> : !perfil ? <ActivityIndicator color={palette.primary} /> : (
        <>
          {perfil.tratamento !== undefined && (
            <TextField rotulo="Como a Ely te chama" value={tratamento} onChangeText={setTratamento} maxLength={30} placeholder="chefe, o seu nome…"
              ajuda="Vazio: sem tratamento."
              onEndEditing={() => { if (tratamento.trim() !== (perfil.tratamento ?? '')) void gravar({ tratamento: tratamento.trim() }); }} />
          )}
          <TextField rotulo="Instruções pessoais" value={instrucoes} onChangeText={setInstrucoes} multiline maxLength={1500}
            placeholder="Ex.: sem emoji; preço sempre em reais; me corrija se eu estiver errado."
            ajuda="Salva sozinho ao sair do campo. Vale no PC e aqui."
            onEndEditing={() => { if (instrucoes !== perfil.instrucoesPessoais) void gravar({ instrucoesPessoais: instrucoes }); }}
            onBlur={() => { if (instrucoes !== perfil.instrucoesPessoais) void gravar({ instrucoesPessoais: instrucoes }); }} />
        </>
      )}
      <SectionHeader titulo="O que a Ely sabe" />
      <PainelMemoria pairing={pairing} onError={(err, ctx) => Alert.alert(ctx, errMessage(err))} />
    </View>
  );
}

/** Ely: voz, jeito de responder e modos. */
function SecaoEly({ pairing, toast }: { pairing: Pairing; toast: EstadoDesfazer }) {
  const { palette, tokens } = useTheme();
  const { perfil, erro, salvando, gravar } = usePerfil(pairing, toast);
  const [prontas, setProntas] = useState('');
  useEffect(() => { if (perfil) setProntas((perfil.respostasProntas ?? []).join('\n')); }, [perfil]);
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <SectionHeader titulo="Voz" />
      <VozSection />
      <SectionHeader titulo="Jeito de responder" />
      {erro ? <Text variant="caption">{erro}</Text> : !perfil ? <ActivityIndicator color={palette.primary} /> : (
        <View style={{ gap: tokens.spacing.md }}>
          <View style={{ gap: 6 }}>
            <Text variant="label" color={palette.textMuted}>Tamanho das respostas</Text>
            <SegmentedControl rotulo="Tamanho das respostas" valor={perfil.estiloResposta}
              opcoes={[{ id: 'direto', rotulo: 'Direto' }, { id: 'equilibrado', rotulo: 'Equilibrado' }, { id: 'detalhado', rotulo: 'Detalhado' }]}
              onChange={(v) => { if (!salvando) void gravar({ estiloResposta: v }); }} />
          </View>
          <ListGroup>
            {perfil.respostasRapidas !== undefined && (
              <ListRow icone="check-square" titulo="Respostas rápidas" detalhe="Botões Sim, Não e as opções dela" acessorio="switch" ligado={perfil.respostasRapidas} onToggle={(v) => void gravar({ respostasRapidas: v })} />
            )}
            {perfil.semCensura !== undefined && (
              <ListRow icone="unlock" titulo="Modo sem censura" detalhe="A conversa vai para o modelo do PC" acessorio="switch" ligado={perfil.semCensura} onToggle={(v) => void gravar({ semCensura: v })} divisor />
            )}
            {perfil.semCensura === true && perfil.semCensuraSoLocal !== undefined && (
              <ListRow icone="hard-drive" titulo="Só o PC" detalhe="Nada vai para o Gemini, nem a pesquisa" acessorio="switch" ligado={perfil.semCensuraSoLocal} onToggle={(v) => void gravar({ semCensuraSoLocal: v })} divisor />
            )}
          </ListGroup>
          {perfil.respostasRapidas !== undefined && (
            <TextField rotulo="Respostas prontas" value={prontas} onChangeText={setProntas} multiline maxLength={400} ajuda="Uma por linha, até 6. Salva ao sair do campo."
              onEndEditing={() => { if (prontas !== (perfil.respostasProntas ?? []).join('\n')) void gravar({ respostasProntas: prontas.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 6) }); }}
              onBlur={() => { if (prontas !== (perfil.respostasProntas ?? []).join('\n')) void gravar({ respostasProntas: prontas.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 6) }); }} />
          )}
          {perfil.respostasRapidas !== undefined && (
            <View style={{ gap: 6 }}>
              <Text variant="label" color={palette.textMuted}>Respostas interativas (telas no chat)</Text>
              <ListGroup>
                {([['nunca', 'Nunca'], ['pedir', 'Quando eu pedir'], ['perguntar', 'A Ely pergunta'], ['priorizar', 'Sempre que couber']] as const).map(([valor, rotulo], i) => (
                  <ListRow key={valor} titulo={rotulo} acessorio="check" ligado={(perfil.respostasInterativas ?? 'perguntar') === valor} divisor={i > 0}
                    onPress={() => void gravar({ respostasInterativas: valor })} />
                ))}
              </ListGroup>
            </View>
          )}
        </View>
      )}
      <SectionHeader titulo="Modos" />
      <SecaoModos pairing={pairing} toast={toast} />
    </View>
  );
}

/** O cérebro do PC: com o Hermes ligado ele pensa e age por trás da Ely; fora do ar, responde a reserva. */
function CerebroHermes({ pairing }: { pairing: Pairing }) {
  const [h, setH] = useState<EstadoHermes | null>(null);
  const [mexendo, setMexendo] = useState(false);
  useEffect(() => { callRpc(pairing, 'hermes.status').then(setH).catch(() => setH(null)); }, [pairing]);
  if (!h) return null;
  const rotulo = { pronto: 'No ar', subindo: 'Subindo…', 'sem-hermes': 'Não instalado no PC', erro: 'Fora do ar, a reserva responde', desligado: 'Desligado' }[h.estado];
  async function alternar(ligar: boolean) {
    if (mexendo) return;
    setMexendo(true);
    try { setH(await callRpc(pairing, 'hermes.set', { cerebro: ligar ? 'hermes' : 'elysium' })); void haptica.leve(); }
    catch (e) { Alert.alert('Cérebro', erroDe('trocar o cérebro', errMessage(e))); }
    finally { setMexendo(false); }
  }
  return (
    <ListGroup>
      <ListRow icone="cpu" area="pc" titulo="Cérebro Hermes" detalhe={`${h.ligado ? rotulo : 'Desligado: Groq e modelo local'}${h.ligado && h.modelo ? ` · ${h.modelo.split('/').pop()}` : ''}`}
        acessorio="switch" ligado={h.ligado} onToggle={alternar} />
    </ListGroup>
  );
}

/** Modos da Ely: um toque liga ou desliga; os criados por ele dá para apagar. Criar abre uma folha. */
function SecaoModos({ pairing, toast }: { pairing: Pairing; toast: EstadoDesfazer }) {
  const { palette, tokens } = useTheme();
  const modo = useModo();
  const [lista, setLista] = useState<ModoDaLista[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [apagando, setApagando] = useState<ModoDaLista | null>(null);
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState('');
  const [instrucao, setInstrucao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const carregar = useCallback(() => {
    callRpc(pairing, 'modos.list').then((r) => { setLista(r.modos); setErro(null); }).catch((e) => setErro(erroDe('ler os modos', errMessage(e))));
  }, [pairing]);
  useEffect(() => { carregar(); }, [carregar]);

  async function alternar(m: ModoDaLista) {
    void haptica.leve();
    try { await trocarModo(pairing, modo?.id === m.id ? null : m.id); } catch (e) { Alert.alert('Modos', erroDe('trocar o modo', errMessage(e))); }
  }
  async function apagar(m: ModoDaLista) {
    try { await callRpc(pairing, 'modos.delete', { id: m.id }, { confirmed: true }); toast.mostrar(`Modo ${m.nome} apagado`); carregar(); }
    catch (e) { Alert.alert('Modos', erroDe('apagar', errMessage(e))); }
  }
  async function criar() {
    if (!nome.trim() || instrucao.trim().length < 10) return;
    setSalvando(true);
    try {
      await callRpc(pairing, 'modos.save', { nome: nome.trim(), instrucao: instrucao.trim(), ...(icone.trim() ? { icone: icone.trim() } : {}) });
      setNome(''); setIcone(''); setInstrucao(''); setCriando(false);
      void haptica.sucesso(); toast.mostrar('Modo criado'); carregar();
    } catch (e) { Alert.alert('Modos', erroDe('criar o modo', errMessage(e))); }
    finally { setSalvando(false); }
  }

  if (erro) return <Text variant="caption">{erro}</Text>;
  if (!lista) return <ActivityIndicator color={palette.primary} />;
  const linha = (m: ModoDaLista, i: number) => (
    <ListRow key={m.id} titulo={`${m.icone ? `${m.icone}  ` : ''}${m.nome}`} detalhe={m.meu ? m.instrucao ?? m.resumo : m.resumo} acessorio="check" ligado={modo?.id === m.id}
      divisor={i > 0} onPress={() => void alternar(m)}
      direita={m.meu ? <IconButton icone="trash-2" rotulo={`Apagar o modo ${m.nome}`} onPress={() => setApagando(m)} tamanho={16} /> : undefined} />
  );
  const meus = lista.filter((m) => m.meu);
  return (
    <View style={{ gap: tokens.spacing.md }}>
      <ListGroup>{lista.filter((m) => !m.meu).map(linha)}</ListGroup>
      {meus.length > 0 && <ListGroup>{meus.map(linha)}</ListGroup>}
      <Button title="Novo modo" variant="secondary" icone="plus" onPress={() => setCriando(true)} disabled={meus.length >= 12} />
      <Text variant="micro">Ou pela voz: "cria um modo entrevistador que…". "Sai do modo" volta ao normal.</Text>
      <Sheet visivel={criando} onFechar={() => setCriando(false)} titulo="Novo modo">
        <View style={{ gap: tokens.spacing.md }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ width: 70 }}><TextField rotulo="Ícone" value={icone} onChangeText={setIcone} maxLength={2} placeholder="✦" style={{ textAlign: 'center' }} /></View>
            <View style={{ flex: 1 }}><TextField rotulo="Nome" value={nome} onChangeText={setNome} maxLength={30} placeholder="Entrevistador" /></View>
          </View>
          <TextField rotulo="Como a Ely responde neste modo" value={instrucao} onChangeText={setInstrucao} multiline maxLength={1500}
            placeholder="Uma pergunta de entrevista por vez, e avalie minha resposta." />
          <Button title="Criar modo" size="g" largo loading={salvando} disabled={!nome.trim() || instrucao.trim().length < 10} onPress={() => void criar()} />
        </View>
      </Sheet>
      <ConfirmDialog visivel={!!apagando} titulo={`Apagar o modo ${apagando?.nome ?? ''}?`} texto="A instrução dele some do PC." confirmar="Apagar"
        onConfirmar={() => { if (apagando) void apagar(apagando); }} onCancelar={() => setApagando(null)} />
    </View>
  );
}

/** Conexão e aparelhos: os PCs, a Ely sem o PC, rodar no fundo e os endereços. */
function SecaoConexao({ pairing, onTrocarPc, onAdicionarPc }: { pairing: Pairing; onTrocarPc: (id: string) => void; onAdicionarPc: () => void }) {
  const { tokens } = useTheme();
  const [pcs, setPcs] = useState<{ id: string; nome: string; ativo: boolean }[]>([]);
  useEffect(() => { listarPcs().then(setPcs).catch(() => setPcs([])); }, [pairing]);
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <SectionHeader titulo="PCs pareados" />
      <ListGroup>
        {pcs.map((p, i) => (
          <ListRow key={p.id} icone="monitor" area={p.ativo ? 'pc' : undefined} titulo={p.nome} valor={p.ativo ? 'Em uso' : 'Usar este'} acessorio={p.ativo ? 'check' : 'seta'} ligado={p.ativo}
            divisor={i > 0} onPress={p.ativo ? undefined : () => onTrocarPc(p.id)} />
        ))}
        <ListRow icone="plus" titulo="Parear outro PC" detalhe="Até 5 PCs; cada um com as próprias conversas" acessorio="seta" onPress={onAdicionarPc} divisor={pcs.length > 0} />
      </ListGroup>
      <SecaoConexoes pairing={pairing} />
      <SectionHeader titulo="Ely sem o PC" />
      <ElySemOPc pairing={pairing} />
      {Platform.OS === 'android' && (
        <>
          <SectionHeader titulo="Bateria" />
          <ListGroup>
            <ListRow icone="battery-charging" titulo="Rodar no fundo" detalhe="Tira o ELYSIUM da economia de bateria do Android" acessorio="seta"
              onPress={() => {
                IntentLauncher.startActivityAsync('android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', { data: 'package:com.zak.elysium.m' })
                  .catch(() => IntentLauncher.startActivityAsync('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => {}));
              }} />
          </ListGroup>
        </>
      )}
      <SectionHeader titulo="Endereços do PC" />
      <ListGroup>
        {pairing.endpoints.map((ip, i) => (
          <ListRow key={ip} icone={ip === pairing.activeIp ? 'check-circle' : 'circle'} area={ip === pairing.activeIp ? 'musica' : undefined} titulo={ip}
            valor={ip === IP_DA_PONTE ? 'ponte' : /^100\./.test(ip) ? 'túnel' : ip === pairing.activeIp ? `ativo · ${pairing.port}` : undefined} divisor={i > 0} />
        ))}
      </ListGroup>
      <Text variant="micro">O app tenta todos e fica no que responde. O do túnel vale fora de casa.</Text>
    </View>
  );
}

/** A Ely do celular sem o PC: modo e chaves (esquecer as chaves mora na Zona de perigo). */
function ElySemOPc({ pairing }: { pairing: Pairing }) {
  const { tokens } = useTheme();
  const modo = useModoEly();
  const [comChaves, setComChaves] = useState<boolean | null>(null);
  const [buscando, setBuscando] = useState(false);
  useEffect(() => { void temChaves().then(setComChaves); }, []);
  const buscar = async () => {
    setBuscando(true);
    try {
      const vieram = await buscarChavesDoPc(pairing);
      setComChaves(vieram.length > 0);
      Alert.alert(vieram.length ? 'Chaves recebidas' : 'Nenhuma chave', vieram.length ? `A Ely do celular já responde sem o PC (${vieram.join(', ')}).` : 'O PC não tem chave nenhuma salva.');
    } catch (e) {
      Alert.alert('Não recebi as chaves', erroDe('buscar as chaves', e instanceof Error ? e.message : null));
    } finally { setBuscando(false); }
  };
  return (
    <View style={{ gap: tokens.spacing.sm }}>
      <SegmentedControl rotulo="Ely sem o PC" valor={modo} onChange={(m: ModoEly) => definirModoEly(m)}
        opcoes={(['auto', 'celular', 'pc'] as ModoEly[]).map((m) => ({ id: m, rotulo: ROTULO_MODO[m] }))} />
      <Text variant="micro">
        {modo === 'auto' ? 'Usa o PC quando ele responde; sem ele, a Ely responde daqui.'
          : modo === 'celular' ? 'Sempre daqui, mesmo com o PC ligado. Ações no PC ficam de fora.'
          : 'Só pelo PC. Sem ele, o pedido espera para ir depois.'}
      </Text>
      {comChaves === false && (
        <>
          <Button title="Buscar chaves do PC" variant="secondary" icone="key" loading={buscando} onPress={() => void buscar()} />
          <Text variant="micro">Antes, no PC: Ajustes → Conexão e aparelhos → "Mandar chaves ao celular" (vale 10 min).</Text>
        </>
      )}
      {comChaves && <Text variant="micro">Chaves guardadas no cofre do Android.</Text>}
    </View>
  );
}

function SecaoAparencia({ pairing }: { pairing: Pairing }) {
  const { name, palette, tokens, familia, familiaResolvida, setTheme, setFamilia, aparencia, setAparencia, claro } = useTheme();
  const segue = useBrilhoSegueAparelho();
  const barraDeVidro = useBarraVidro();
  const economia = useEconomia();
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <SectionHeader titulo="Estilo" />
      <ListGroup>
        {FAMILIA_OPTIONS.map((opt, i) => (
          <ListRow key={opt.value} icone={opt.icon} titulo={opt.label} detalhe={opt.nota} acessorio="check" ligado={opt.value === familia} divisor={i > 0} onPress={() => setFamilia(opt.value)} />
        ))}
      </ListGroup>
      {familia === 'dark' && (
        <View style={{ gap: 6 }}>
          <SegmentedControl rotulo="Claro ou escuro" valor={aparencia} onChange={setAparencia}
            opcoes={(['auto', 'claro', 'escuro'] as const).map((a) => ({ id: a, rotulo: ROTULO_APARENCIA[a] }))} />
          {aparencia === 'auto' && <Text variant="micro">Agora {claro ? 'claro' : 'escuro'}, como o celular.</Text>}
        </View>
      )}
      <SectionHeader titulo="Cor de destaque" />
      <View style={styles.swatchRow}>
        {(Object.keys(palettes) as ThemeName[]).map((key) => {
          const p = getPalette(key, familiaResolvida, claro);
          const selected = key === name;
          return (
            <Pressable key={key} onPress={() => setTheme(key)} accessibilityRole="radio" accessibilityState={{ selected }}
              style={[styles.swatch, { borderRadius: 16, borderWidth: selected ? 2 : 1, borderColor: selected ? p.primary : palette.border, backgroundColor: palette.surface }]}>
              <View style={styles.swatchDots}>
                <View style={[styles.dot, { backgroundColor: p.primary }]} />
                <View style={[styles.dot, { backgroundColor: p.accent }]} />
              </View>
              <Text variant="label">{p.rotulo.split(' — ').pop()}</Text>
            </Pressable>
          );
        })}
      </View>
      <DesignsDosLugares />
      <MesmoVisual pairing={pairing} />
      <SecaoFundo />
      <SectionHeader titulo="Movimento e bateria" />
      <ListGroup>
        <ListRow icone="battery" titulo="Economia de bateria" detalhe="Para o fundo e a esfera" acessorio="switch" ligado={economia} onToggle={ligarEconomia} />
        {BARRA_VIDRO ? <ListRow icone="droplet" titulo="Barra com liquid glass" acessorio="switch" ligado={barraDeVidro} onToggle={ligarBarraVidro} divisor /> : null}
        {VIDRO_NATIVO && familiaResolvida !== 'stark' ? <ListRow icone="sun" titulo="Brilho segue o celular" detalhe="O reflexo do vidro inclina com o aparelho" acessorio="switch" ligado={segue} onToggle={ligarBrilhoSegueAparelho} divisor /> : null}
      </ListGroup>
    </View>
  );
}

/** A chave mora no PC: com PC antigo ou fora do ar, nem aparece. */
function MesmoVisual({ pairing }: { pairing: Pairing }) {
  const junto = useJunto();
  if (junto === null) return null;
  return <ListGroup><ListRow icone="monitor" titulo="Mesmo visual no PC" detalhe="Trocou de um lado, troca do outro" acessorio="switch" ligado={junto} onToggle={(v) => { ligarJunto(pairing, v).catch((e) => Alert.alert('Não consegui mudar', errMessage(e))); }} /></ListGroup>;
}

/** O fundo do app — o animado do tema, um papel de parede colorido ou uma imagem da galeria. */
function SecaoFundo() {
  const { palette, fundo, setFundo } = useTheme();
  const opcoes: { chave: string; rotulo: string; amostra: readonly string[]; ativo: boolean; escolher: () => void }[] = [
    { chave: 'animado', rotulo: 'Animado do tema', amostra: palette.blobs, ativo: fundo.tipo === 'animado', escolher: () => setFundo({ tipo: 'animado' }) },
    ...(Object.keys(PAPEIS) as PapelId[]).map((id) => ({
      chave: id, rotulo: PAPEIS[id].nome, amostra: PAPEIS[id].cores.slice(0, 3),
      ativo: fundo.tipo === 'papel' && fundo.id === id, escolher: () => setFundo({ tipo: 'papel', id }),
    })),
  ];
  async function daGaleria() {
    try { const novo = await escolherImagemDeFundo(fundo); if (novo) setFundo(novo); }
    catch (e) { Alert.alert('Não usei essa imagem', errMessage(e)); }
  }
  return (
    <>
      <SectionHeader titulo="Fundo" />
      <View style={styles.swatchRow}>
        {opcoes.map((o) => (
          <Pressable key={o.chave} onPress={o.escolher} accessibilityRole="radio" accessibilityState={{ selected: o.ativo }}
            style={[styles.swatch, { borderRadius: 16, borderWidth: o.ativo ? 2 : 1, borderColor: o.ativo ? palette.primary : palette.border, backgroundColor: palette.surface }]}>
            <View style={styles.swatchDots}>{o.amostra.map((c) => <View key={c} style={[styles.dot, { backgroundColor: c }]} />)}</View>
            <Text variant="label">{o.rotulo}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => { void daGaleria(); }} accessibilityRole="button"
          style={[styles.swatch, { borderRadius: 16, borderWidth: fundo.tipo === 'imagem' ? 2 : 1, borderColor: fundo.tipo === 'imagem' ? palette.primary : palette.border, backgroundColor: palette.surface }]}>
          <Icone name="image" size={18} color={palette.textMuted} />
          <Text variant="label">{fundo.tipo === 'imagem' ? 'Trocar imagem' : 'Da galeria'}</Text>
        </Pressable>
      </View>
    </>
  );
}

/** O Lume: onde ele aparece neste celular e os ajustes que valem no PC. O visual fica em Aparência. */
function SecaoLume({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const { ligado } = useAjusteDoLume();
  const fora = useLumeFora();
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <ListGroup>
        <ListRow icone="navigation" area="pc" titulo="Botão do Lume no app" acessorio="switch" ligado={ligado} onToggle={(v) => mudarLume({ ligado: v })} />
        {TEM_LUME_FORA ? (
          <ListRow icone="layers" area="ely" titulo="Lume por cima dos apps" detalhe={fora.ligada && !fora.permissao ? 'Falta permitir "exibir sobre outros apps"' : 'Bolota no canto de baixo, à esquerda'}
            acessorio="switch" ligado={fora.ligada} onToggle={(v) => { ligarLumeFora(v); }} divisor />
        ) : null}
      </ListGroup>
      <LumeNosApps pele={peleDoLume('basico', palette)} />
      <AjustesDoLume pairing={pairing} pele={peleDoLume('basico', palette)} />
    </View>
  );
}

/** Notificações: neste celular, as do PC (por canal) e a ilha. */
function SecaoAvisos({ pairing }: { pairing: Pairing }) {
  const { tokens } = useTheme();
  const [local, setLocal] = useState(false);
  useEffect(() => { notificacoesAtivas().then(setLocal); }, []);
  async function alternarLocal(v: boolean) {
    if (v && !(await pedirPermissao())) {
      Alert.alert('Permissão negada', 'Libere as notificações do ELYSIUM-M nas configurações do Android.');
      return;
    }
    await definirNotificacoesAtivas(v);
    setLocal(v);
    void haptica.leve();
  }
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <ListGroup>
        <ListRow icone="smartphone" area="hoje" titulo="Avisar neste celular" detalhe="Lembretes tocam mesmo sem rede" acessorio="switch" ligado={local} onToggle={(v) => void alternarLocal(v)} />
      </ListGroup>
      <SectionHeader titulo="Avisos do PC" />
      <PushSection pairing={pairing} />
      <SecaoElyPuxa pairing={pairing} />
      <SectionHeader titulo="Ilha e leitura" />
      <CartaoIlha pairing={pairing} />
      <SecaoNotificacoes pairing={pairing} />
    </View>
  );
}

const CATEGORY_LABEL: Record<PushCategory, { rotulo: string; icone: NomeDeIcone }> = {
  reminder: { rotulo: 'Lembretes', icone: 'clock' },
  anomaly: { rotulo: 'Saúde do PC', icone: 'activity' },
  mailbox: { rotulo: 'Caixa de recados', icone: 'inbox' },
  pc: { rotulo: 'PC desligou', icone: 'power' },
};

function PushSection({ pairing }: { pairing: Pairing }) {
  const { tokens } = useTheme();
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  const [busy, setBusy] = useState(false);
  const availability = pushAvailability();
  const load = useCallback(async () => {
    try { setPrefs(await callRpc(pairing, 'push.getPrefs')); } catch { setPrefs(null); }
  }, [pairing]);
  useEffect(() => { void load(); }, [load]);
  async function enable() {
    setBusy(true);
    try {
      const result = await registerForPush(pairing);
      if (result.status === 'denied') Alert.alert('Permissão negada', 'Libere as notificações do ELYSIUM-M nas configurações do Android.');
      else if (result.status === 'unsupported') Alert.alert('Não disponível', result.reason);
      else await load();
    } catch (err) { Alert.alert('Não registrei', erroDe('registrar este aparelho', errMessage(err))); }
    finally { setBusy(false); }
  }
  async function alternar(category: PushCategory) {
    if (!prefs) return;
    const muted = prefs.muted.includes(category) ? prefs.muted.filter((c) => c !== category) : [...prefs.muted, category];
    try { setPrefs(await callRpc(pairing, 'push.setPrefs', { muted })); } catch (err) { Alert.alert('Não salvei', erroDe('salvar', errMessage(err))); }
  }
  return (
    <View style={{ gap: tokens.spacing.sm }}>
      {prefs ? (
        <ListGroup>
          {(Object.keys(CATEGORY_LABEL) as PushCategory[]).map((c, i) => (
            <ListRow key={c} icone={CATEGORY_LABEL[c].icone} titulo={CATEGORY_LABEL[c].rotulo} acessorio="switch" ligado={!prefs.muted.includes(c)} onToggle={() => void alternar(c)} divisor={i > 0} />
          ))}
        </ListGroup>
      ) : <Text variant="caption">O PC não respondeu agora.</Text>}
      {availability.available
        ? <Button title={prefs?.deviceCount ? `Registrar de novo (${prefs.deviceCount} aparelho${prefs.deviceCount === 1 ? '' : 's'})` : 'Registrar este aparelho'} variant="secondary" size="p" onPress={() => void enable()} loading={busy} />
        : <Text variant="micro">{availability.reason}</Text>}
    </View>
  );
}

/** Voz das respostas: só a neural do PC. "Ouvir Ely" e "Ler respostas" à vista; o resto em Avançado. */
function VozSection() {
  const { palette, tokens } = useTheme();
  const [palavra, setPalavra] = useState(true);
  const [ler, setLer] = useState(true);
  const [antecipada, setAntecipada] = useState(true);
  const estado = useEstadoPalavra();
  useEffect(() => { palavraLigada().then(setPalavra); lerRespostasEscritas().then(setLer); falaAntecipadaLigada().then(setAntecipada); }, []);
  return (
    <View style={{ gap: tokens.spacing.xs }}>
      <ListGroup>
        <ListRow icone="mic" area="ely" titulo='Ouvir "Ely"' detalhe="Com a Início ou o Chat na tela" acessorio="switch" ligado={palavra} onToggle={(v) => { setPalavra(v); ligarPalavra(v); }} />
        <ListRow icone="volume-2" area="ely" titulo="Ler respostas digitadas" acessorio="switch" ligado={ler} onToggle={(v) => { setLer(v); ligarLerRespostasEscritas(v); }} divisor />
        <ListRow icone="fast-forward" titulo="Falar antes de terminar" detalhe="Se a fala picotar, desligue" acessorio="switch" ligado={antecipada} onToggle={(v) => { setAntecipada(v); ligarFalaAntecipada(v); }} divisor />
      </ListGroup>
      {palavra && (
        <Text variant="micro" color={estado.fase === 'falhou' ? palette.error : palette.textMuted}>
          {estado.fase === 'ouvindo' ? `Escutando ${estado.offline ? 'no próprio celular' : 'pelo Google'}.`
            : estado.fase === 'falhou' ? `Não está escutando: ${estado.motivo}.`
            : 'Pausado enquanto os Ajustes estão abertos.'}
        </Text>
      )}
    </View>
  );
}

/** "Procurar atualização" do app (OTA): diz o que achou em vez de calar. */
function BotaoProcurarOta() {
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const { isUpdatePending } = Updates.useUpdates();
  async function procurar() {
    setOcupado(true);
    const r = await procurarOta(true);
    setOcupado(false);
    setEstado(r === 'baixada' ? 'Baixada. Toque em Reiniciar.' : r === 'nada' ? 'Este celular já está com a última.' : r === 'desligado' ? 'Atualização pelo ar desligada nesta versão.' : 'Não consegui procurar agora (sem internet?).');
  }
  if (isUpdatePending) return <Button title="Reiniciar e atualizar" icone="refresh-cw" largo onPress={() => aplicarOta()} />;
  return (
    <View style={{ gap: 6 }}>
      <Button title="Procurar atualização" variant="secondary" icone="download" largo loading={ocupado} onPress={() => void procurar()} />
      {estado ? <Text variant="micro" style={{ textAlign: 'center' }}>{estado}</Text> : null}
    </View>
  );
}

/** Versão, atualização pelo ar e o diagnóstico que dá para colar numa conversa. */
function SecaoSobre({ pairing, toast }: { pairing: Pairing; toast: EstadoDesfazer }) {
  const { tokens } = useTheme();
  const [pc, setPc] = useState<string>('…');
  useEffect(() => {
    callRpc(pairing, 'pairing.endpoints', {}, { timeoutMs: 5000 })
      .then((r) => setPc(`${r.hostname ?? 'PC'} · ${r.endpoints.length} ${r.endpoints.length === 1 ? 'endereço' : 'endereços'}${r.hasTunnel ? ' · túnel' : ''}`))
      .catch(() => setPc('fora de alcance'));
  }, [pairing]);
  const linhas: [string, string][] = [
    ['Versão do app', `${versaoInstalada()} (${Application.nativeBuildVersion ?? '?'})`],
    ['Atualização', Updates.updateId ? `${Updates.updateId.slice(0, 8)} · ${Updates.createdAt ? Updates.createdAt.toLocaleDateString('pt-BR') : ''}` : 'a do APK'],
    ['Runtime', String(Updates.runtimeVersion ?? '—').slice(0, 12)],
    ['PC', pc],
    ['Endereço ativo', `${pairing.activeIp}:${pairing.port}`],
  ];
  async function copiar() {
    const doCelular = ['ELYSIUM-M — diagnóstico', ...linhas.map(([k, v]) => `${k}: ${v}`), `Canal: ${String(Updates.channel ?? '—')}`, `Em: ${new Date().toLocaleString('pt-BR')}`].join('\n');
    let doPc = '';
    try { doPc = (await callRpc(pairing, 'system.diagnostico', {}, { timeoutMs: 15000 })).texto; } catch { doPc = '(PC fora de alcance — só o do celular)'; }
    await Clipboard.setStringAsync(`${doCelular}\n\n${doPc}`);
    void haptica.sucesso();
    toast.mostrar('Diagnóstico copiado');
  }
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <AvisoAtualizacao pairing={pairing} modo="sobre" />
      <ListGroup>
        {linhas.map(([k, v], i) => <ListRow key={k} titulo={k} valor={v} divisor={i > 0} />)}
      </ListGroup>
      <BotaoProcurarOta />
      <Button title="Copiar diagnóstico" variant="secondary" icone="clipboard" largo onPress={() => void copiar()} />
    </View>
  );
}

/** O que não volta: cada ação com a sua confirmação. */
function SecaoPerigo({ onUnpair, toast }: { onUnpair: () => void; toast: EstadoDesfazer }) {
  const { tokens } = useTheme();
  const [pcs, setPcs] = useState(1);
  const [comChaves, setComChaves] = useState(false);
  const [confirma, setConfirma] = useState<'desparear' | 'chaves' | null>(null);
  useEffect(() => { listarPcs().then((l) => setPcs(l.length)).catch(() => {}); void temChaves().then(setComChaves); }, []);
  const desparear = pcs > 1 ? 'Esquecer este PC' : 'Desparear';
  return (
    <View style={{ gap: tokens.spacing.md }}>
      <ListGroup>
        <ListRow icone="log-out" titulo={desparear} detalhe={pcs > 1 ? 'Volta para o outro PC pareado' : 'Precisa ler o QR do PC de novo'} perigo acessorio="seta" onPress={() => setConfirma('desparear')} />
        {comChaves ? <ListRow icone="key" titulo="Esquecer as chaves deste celular" detalhe="A Ely sem o PC para de responder" perigo acessorio="seta" onPress={() => setConfirma('chaves')} divisor /> : null}
      </ListGroup>
      <ConfirmDialog visivel={confirma === 'desparear'} titulo={`${desparear}?`} texto={pcs > 1 ? 'As conversas deste PC somem deste celular.' : 'Este celular para de falar com o PC até parear de novo pelo QR.'}
        confirmar={desparear} onConfirmar={onUnpair} onCancelar={() => setConfirma(null)} />
      <ConfirmDialog visivel={confirma === 'chaves'} titulo="Esquecer as chaves?" texto="Para voltar, busque as chaves do PC de novo em Conexão e aparelhos." confirmar="Esquecer"
        onConfirmar={() => { void esquecerChaves().then(() => { setComChaves(false); toast.mostrar('Chaves esquecidas'); }); }} onCancelar={() => setConfirma(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  voltar: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 40 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: '47%', flexGrow: 1, padding: 14, gap: 8, alignItems: 'flex-start', minHeight: 72 },
  swatchDots: { flexDirection: 'row', gap: 6 },
  dot: { width: 16, height: 16, borderRadius: 8 },
});
