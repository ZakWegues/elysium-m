import { useCallback, useEffect, useState } from 'react';
import * as Application from 'expo-application';
import { CartaoIlha } from '../components/hoje/CartaoIlha';
import { SecaoAjustesPc } from './ajustes/SecaoAjustesPc';
import AvisoAtualizacao from '../components/AvisoAtualizacao';
import { versaoInstalada } from '../lib/atualizacao';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import Animated, { FadeIn, FadeInDown, ReduceMotion } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import * as Updates from 'expo-updates';
import { aplicarOta, procurarOta } from '../lib/atualizacaoOta';
import { MOV } from '../lib/motion';
import { haptica } from '../lib/haptica';
import { definirNotificacoesAtivas, notificacoesAtivas, pedirPermissao } from '../lib/notificacoes';
import { listarPcs, Pairing } from '../lib/pairing';
import { IP_DA_PONTE } from '../lib/ponte';
import { useEstadoPc } from '../lib/estadoPc';
import { buscarChavesDoPc, definirModoEly, esquecerChaves, ROTULO_MODO, temChaves, useModoEly, type ModoEly } from '../lib/elySozinha';
import { modoDaIlha } from '../lib/ilha';
import { resumoDaEly, resumoDaMemoria, resumoDoPareamento, resumoDoPc, resumoDosAvisos } from '../lib/resumosAjustes';
import type { GrupoAjustesPc } from '../lib/rpc';
import { callRpc, EstadoHermes, Perfil, PushCategory, PushPrefs } from '../lib/rpc';
import { pushAvailability, registerForPush } from '../lib/pushNotifications';
import { errMessage } from '../lib/errors';
import { useTheme, palettes, getPalette, ROTULO_FAMILIA, ROTULO_APARENCIA, FamiliaEscolha, ThemeName } from '../theme';
import { PAPEIS, type PapelId } from '../theme/fundo';
import { escolherImagemDeFundo } from '../theme/fundoGaleria';
import { Button, Card, Text, Toque, VidroSwitch } from '../components/ui';
import { PainelMemoria } from './ControlScreen';
import { falaAntecipadaLigada, lerRespostasEscritas, ligarFalaAntecipada, ligarLerRespostasEscritas } from '../lib/falar';
import { ligarPalavra, palavraLigada, useEstadoPalavra } from '../lib/palavraNoCelular';
import { trocarModo, useModo } from '../lib/modo';
import { ligarBrilhoSegueAparelho, useBrilhoSegueAparelho } from '../lib/brilhoAparelho';
import { mudarBolota, useAjusteDaBolota } from '../lib/bolotaAjuste';
import { ligarBarraVidro, useBarraVidro } from '../lib/barraVidro';
import { ligarBolha, TEM_BOLHA, useBolha } from '../lib/bolhaFlutuante';
import { ligarEconomia, useEconomia } from '../lib/ritmo';
import { BARRA_VIDRO } from '../components/BarraVidro';
import { SecaoNotificacoes } from './ajustes/SecaoNotificacoes';
import { VIDRO_NATIVO } from '../components/vidro/VidroNativo';
import { confirmDestructive } from '../lib/confirm';
import type { ModoDaLista } from '../lib/rpc';

/**
 * As duas famílias, mais "seguir o aparelho".
 *
 * Eram "Claro / Escuro / Sistema", o que descrevia o brilho e escondia a escolha real:
 * as duas famílias são desenhos diferentes, não o mesmo desenho com o brilho trocado.
 * Agora a pergunta é a mesma que o desktop faz, com o mesmo vocabulário.
 */
const FAMILIA_OPTIONS: { value: FamiliaEscolha; label: string; icon: keyof typeof Feather.glyphMap; nota: string }[] = [
  { value: 'dark', label: ROTULO_FAMILIA.dark, icon: 'circle', nota: 'Limpo e chapado, claro ou escuro, com o dourado do ELYSIUM' },
  { value: 'glass', label: ROTULO_FAMILIA.glass, icon: 'droplet', nota: 'Vidro líquido flutuando sobre orbes coloridas' },
  { value: 'stark', label: ROTULO_FAMILIA.stark, icon: 'cpu', nota: 'HUD escuro, em três cores de reator' },
];

/**
 * Ajustes em azulejos (bloco 91) — o mesmo desenho que o desktop ganhou no bloco 65. Era
 * uma lista corrida: estilo, cor, voz, notificações e "Sobre" um embaixo do outro, e
 * "Desparear" no fim de tudo. Agora a gaveta abre num hub; cada azulejo mostra o valor que
 * está valendo e abre a seção, com uma seta para voltar.
 */
// 09/12 (o dono: "não faz sentido a Ely flutuante e a Hyper Island em Jeito de responder; tem 9
// blocos e um buraco"): 8 blocos, 2×4. Voz e Jeito de responder viraram "Ely"; a Ely flutuante e
// a ilha moram em "Notificações e ilha"; o Cérebro (Hermes) foi para os Ajustes do PC.
const SECOES_VALIDAS = ['pc', 'aparencia', 'ely', 'modos', 'memoria', 'avisos', 'pareamento', 'sobre'] as const;
type Secao = 'pc' | 'aparencia' | 'ely' | 'modos' | 'memoria' | 'avisos' | 'pareamento' | 'sobre';

export default function SettingsScreen({ pairing, onUnpair, onTrocarPc, onAdicionarPc, secaoInicial }: { pairing: Pairing; onUnpair: () => void; onTrocarPc: (id: string) => void; onAdicionarPc: () => void; /** 13/12 noite: a Ely levou direto a um bloco ("me leva para a aparência"). */ secaoInicial?: string | null }) {
  const { palette, tokens, familiaResolvida, name } = useTheme();
  const [secao, setSecao] = useState<Secao | null>(() => (SECOES_VALIDAS as readonly string[]).includes(secaoInicial ?? '') ? (secaoInicial as Secao) : null);
  const [avisos, setAvisos] = useState(false);
  const modo = useModo();
  const bolha = useBolha();
  const estadoPc = useEstadoPc();
  useEffect(() => { notificacoesAtivas().then(setAvisos); }, [secao]);

  // 09/12: o que cada bloco mostra vem do que está valendo — lido uma vez ao abrir os Ajustes.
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
  const azulejos: { id: Secao; titulo: string; icone: keyof typeof Feather.glyphMap; resumo: string; bolinhas?: string[] }[] = [
    // 12/11: os Ajustes do PC (Cérebro, sem censura, voz do PC…) — primeiro, que é o que mais se procura.
    { id: 'pc', titulo: 'Ajustes do PC', icone: 'cpu', resumo: resumoDoPc(ajustesPc) },
    { id: 'aparencia', titulo: 'Aparência', icone: 'droplet', resumo: cor.rotulo.startsWith(ROTULO_FAMILIA[familiaResolvida]) ? cor.rotulo : `${ROTULO_FAMILIA[familiaResolvida]} · ${cor.rotulo}`, bolinhas: [cor.primary, cor.background, cor.text] },
    { id: 'ely', titulo: 'Ely', icone: 'message-circle', resumo: resumoDaEly(ajustesPc, estilo) },
    { id: 'modos', titulo: 'Modos', icone: 'layers', resumo: modo ? `Ligado: ${modo.nome}` : 'Nenhum ligado' },
    // Fase 23: a memória da Ely também mora aqui (é o mesmo painel da aba PC).
    { id: 'memoria', titulo: 'O que a Ely sabe', icone: 'bookmark', resumo: resumoDaMemoria(nFatos) },
    { id: 'avisos', titulo: 'Notificações e ilha', icone: 'bell', resumo: resumoDosAvisos(avisos, modoDaIlha() !== 'desligado', TEM_BOLHA && bolha.ligada) },
    { id: 'pareamento', titulo: 'Pareamento', icone: 'wifi', resumo: resumoDoPareamento(estadoPc.online, pairing.activeIp === IP_DA_PONTE, nPcs) },
    { id: 'sobre', titulo: 'Sobre', icone: 'info', resumo: `Versão ${versaoInstalada()}` },
  ];

  if (!secao) {
    return (
      <View style={styles.hub}>
        {azulejos.map((a, i) => (
          <Animated.View key={a.id} style={styles.celula} entering={FadeInDown.delay(i * 30).duration(MOV.base).reduceMotion(ReduceMotion.System)}>
            <Toque onPress={() => setSecao(a.id)} accessibilityRole="button" accessibilityLabel={`${a.titulo}: ${a.resumo}`} style={{ flex: 1 }}>
              <Card glass style={styles.azulejo}>
                <View style={[styles.iconeAzulejo, { backgroundColor: palette.primarySoft, borderRadius: tokens.radii.md }]}>
                  <Feather name={a.icone} size={19} color={palette.primary} />
                </View>
                <Text variant="label" numberOfLines={1}>{a.titulo}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  {a.bolinhas?.map((b, k) => (
                    <View key={k} style={[styles.bolinhaAzulejo, { backgroundColor: b, borderColor: palette.glassBorder }]} />
                  ))}
                  <Text variant="caption" color={palette.textMuted} numberOfLines={1} style={{ flexShrink: 1 }}>{a.resumo}</Text>
                </View>
              </Card>
            </Toque>
          </Animated.View>
        ))}
      </View>
    );
  }

  return (
    <Animated.View entering={FadeIn.duration(MOV.base).reduceMotion(ReduceMotion.System)} style={{ gap: tokens.spacing.lg }}>
      <Pressable onPress={() => setSecao(null)} hitSlop={12} accessibilityRole="button" accessibilityHint="Volta aos Ajustes" style={styles.voltar}>
        <Feather name="chevron-left" size={18} color={palette.primary} />
        <Text variant="label" color={palette.primary}>{azulejos.find(a => a.id === secao)?.titulo}</Text>
      </Pressable>
      {secao === 'pc' && <CerebroHermes pairing={pairing} />}
      {secao === 'pc' && <SecaoAjustesPc pairing={pairing} />}
      {secao === 'aparencia' && <SecaoAparencia />}
      {secao === 'ely' && <VozSection />}
      {secao === 'ely' && <SecaoConversa pairing={pairing} />}
      {secao === 'modos' && <SecaoModos pairing={pairing} />}
      {secao === 'memoria' && <PainelMemoria pairing={pairing} onError={(err, ctx) => Alert.alert(ctx, errMessage(err))} />}
      {/* Fase 22: uma seção só — o aviso local e o push do PC no mesmo cartão. */}
      {secao === 'avisos' && (
        <View style={{ gap: tokens.spacing.sm }}>
          <CartaoBolha />
          <CartaoIlha pairing={pairing} />
        </View>
      )}
      {secao === 'avisos' && <SecaoNotificacoes pairing={pairing} />}
      {secao === 'avisos' && (
        <Card glass style={{ gap: tokens.spacing.md }}>
          <AvisosLocais />
          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: palette.glassBorder }} />
          <PushSection pairing={pairing} />
        </Card>
      )}
      {secao === 'pareamento' && <SecaoPareamento pairing={pairing} onUnpair={onUnpair} onTrocarPc={onTrocarPc} onAdicionarPc={onAdicionarPc} />}
      {secao === 'sobre' && <SecaoSobre pairing={pairing} />}
    </Animated.View>
  );
}

/**
 * Jeito de responder (bloco 134): o tamanho das respostas e as instruções em texto livre.
 * Mora na config do PC (dado pessoal fica nos dados do app, não no código) — o celular
 * só lê e grava pelo RPC.
 */
/** 01/12: a Ely flutuante por cima dos apps (o nativo é o modules/bolha). 09/12: mora em "Notificações e ilha". */
function CartaoBolha() {
  const { palette, tokens } = useTheme();
  const bolha = useBolha();
  if (!TEM_BOLHA) return null;
  return (
        <View style={[styles.familiaBtn, { borderRadius: tokens.radii.md, borderColor: palette.border }]}>
          <Feather name="circle" size={17} color={bolha.ligada ? palette.primary : palette.textMuted} />
          <View style={{ flex: 1 }}>
            <Text variant="body">Ely flutuante</Text>
            <Text variant="caption" color={palette.textMuted}>
              {bolha.ligada && !bolha.permissao
                ? 'Falta permitir "exibir sobre outros apps".'
                : 'Por cima de qualquer app, no canto inferior esquerdo. Arraste o canto; toque para falar, segure para escrever.'}
            </Text>
          </View>
          <VidroSwitch value={bolha.ligada} onValueChange={(v) => { ligarBolha(v); }} accessibilityLabel="Ely flutuante por cima dos apps" />
        </View>
  );
}

function SecaoConversa({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [rascunho, setRascunho] = useState('');
  const [tratamento, setTratamento] = useState('');
  const [prontas, setProntas] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    callRpc(pairing, 'perfil.get')
      .then((p) => { setPerfil(p); setRascunho(p.instrucoesPessoais); setTratamento(p.tratamento ?? ''); setProntas((p.respostasProntas ?? []).join('\n')); })
      .catch((e) => setErro(`O PC não respondeu (ou é anterior à 1.8.0): ${errMessage(e)}`));
  }, [pairing]);
  async function gravar(patch: Partial<Perfil>) {
    setSalvando(true);
    try { setPerfil(await callRpc(pairing, 'perfil.set', patch)); haptica.leve(); }
    catch (e) { Alert.alert('Jeito de responder', errMessage(e)); }
    finally { setSalvando(false); }
  }
  if (erro) return <Text variant="caption" color={palette.textMuted}>{erro}</Text>;
  if (!perfil) return <ActivityIndicator color={palette.primary} />;
  const estilos: { valor: Perfil['estiloResposta']; rotulo: string; nota: string }[] = [
    { valor: 'direto', rotulo: 'Direto', nota: 'O mínimo que resolve' },
    { valor: 'equilibrado', rotulo: 'Equilibrado', nota: 'Conforme a pergunta' },
    { valor: 'detalhado', rotulo: 'Detalhado', nota: 'Com o porquê e exemplos' },
  ];
  return (
    <View style={{ gap: tokens.spacing.sm }}>
      <Text variant="subheading">Tamanho das respostas</Text>
      {estilos.map(o => {
        const sel = perfil.estiloResposta === o.valor;
        return (
          <Pressable key={o.valor} disabled={salvando} onPress={() => gravar({ estiloResposta: o.valor })}
            style={[styles.familiaBtn, { borderRadius: tokens.radii.md, backgroundColor: sel ? palette.primarySoft : 'transparent', borderColor: sel ? palette.primary : palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text variant="body" color={sel ? palette.primary : palette.text}>{o.rotulo}</Text>
              <Text variant="caption" color={palette.textMuted}>{o.nota}</Text>
            </View>
            {sel && <Feather name="check" size={16} color={palette.primary} />}
          </Pressable>
        );
      })}
      {/* Fase 16: a persona chama o dono pelo tratamento ("chefe"). PC antigo não tem o campo. */}
      {perfil.tratamento !== undefined && (
        <>
          <Text variant="subheading" style={{ marginTop: tokens.spacing.md }}>Como a Ely te chama</Text>
          <Text variant="caption" color={palette.textMuted}>Ex.: chefe, senhor, o seu nome. Vazio = sem tratamento.</Text>
          <TextInput
            value={tratamento}
            onChangeText={setTratamento}
            onEndEditing={() => { if (tratamento.trim() !== (perfil.tratamento ?? '')) gravar({ tratamento: tratamento.trim() }); }}
            maxLength={30}
            placeholder="chefe"
            placeholderTextColor={palette.textMuted}
            style={{ color: palette.text, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.border, borderRadius: tokens.radii.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 }}
          />
        </>
      )}
      <Text variant="subheading" style={{ marginTop: tokens.spacing.md }}>Como a Ely responde</Text>
      <Text variant="caption" color={palette.textMuted}>
        Em texto livre: como você quer ser tratado, o que evitar, o que sempre incluir. Vale no PC e aqui.
      </Text>
      <TextInput
        value={rascunho}
        onChangeText={setRascunho}
        multiline
        maxLength={1500}
        placeholder="Ex.: sem emoji; preço sempre em reais; me corrija se eu estiver errado."
        placeholderTextColor={palette.textMuted}
        style={{ minHeight: 110, textAlignVertical: 'top', color: palette.text, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.border, borderRadius: tokens.radii.md, padding: 12, fontSize: 14 }}
      />
      <Button title={salvando ? 'Salvando…' : 'Salvar instruções'} disabled={salvando || rascunho === perfil.instrucoesPessoais} onPress={() => gravar({ instrucoesPessoais: rascunho })} />
      {/* 05/11: com censura = o cérebro de sempre (Gemini); sem censura = a conversa no modelo do PC. */}
      {perfil.semCensura !== undefined && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: tokens.spacing.md }}>
          <View style={{ flex: 1 }}>
            <Text variant="subheading">Modo sem censura</Text>
            <Text variant="caption" color={palette.textMuted}>A conversa passa a ser escrita pelo modelo do PC, sem recusas. A pesquisa continua no Gemini; lembretes, apps e telas seguem iguais. Mais lento e mais simples. Também dá para falar “modo sem censura” e “modo com censura”.</Text>
          </View>
          <VidroSwitch value={perfil.semCensura} disabled={salvando} onValueChange={(v) => gravar({ semCensura: v })} accessibilityLabel="Modo sem censura" />
        </View>
      )}
      {/* 05/11: dentro do modo sem censura, o nível "só o PC" — nada vai para o Gemini. */}
      {perfil.semCensura === true && perfil.semCensuraSoLocal !== undefined && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: tokens.spacing.sm, paddingLeft: tokens.spacing.md }}>
          <View style={{ flex: 1 }}>
            <Text variant="subheading">Só o PC</Text>
            <Text variant="caption" color={palette.textMuted}>Nada vai para o Gemini, nem a pesquisa — tudo é respondido pelo modelo do PC. Use quando o Gemini recusa antes. Perde a busca na web e o “me lembra de X” escrito livre.</Text>
          </View>
          <VidroSwitch value={perfil.semCensuraSoLocal} disabled={salvando} onValueChange={(v) => gravar({ semCensuraSoLocal: v })} accessibilityLabel="Sem censura só o PC" />
        </View>
      )}
      {/* 22/10: respostas rápidas e telas interativas. PC anterior à 2.15 não tem os campos. */}
      {perfil.respostasRapidas !== undefined && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: tokens.spacing.md }}>
            <View style={{ flex: 1 }}>
              <Text variant="subheading">Respostas rápidas</Text>
              <Text variant="caption" color={palette.textMuted}>Botões embaixo da resposta quando ela pergunta: Sim, Não, as opções dela e “Outra resposta…”. Falar continua valendo.</Text>
            </View>
            <VidroSwitch value={perfil.respostasRapidas} disabled={salvando} onValueChange={(v) => gravar({ respostasRapidas: v })} accessibilityLabel="Respostas rápidas" />
          </View>
          <Text variant="subheading" style={{ marginTop: tokens.spacing.sm }}>Respostas prontas</Text>
          <Text variant="caption" color={palette.textMuted}>Uma por linha, até 6.</Text>
          <TextInput
            value={prontas}
            onChangeText={setProntas}
            multiline
            maxLength={400}
            style={{ minHeight: 90, textAlignVertical: 'top', color: palette.text, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.border, borderRadius: tokens.radii.md, padding: 12, fontSize: 14 }}
          />
          <Button title="Salvar respostas prontas" disabled={salvando || prontas === (perfil.respostasProntas ?? []).join('\n')}
            onPress={() => gravar({ respostasProntas: prontas.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 6) })} />
          <Text variant="subheading" style={{ marginTop: tokens.spacing.md }}>Respostas interativas</Text>
          <Text variant="caption" color={palette.textMuted}>Telas no chat (gráfico, mapa, tabela, calculadora, flashcards). Ainda em construção: por enquanto só fica guardado.</Text>
          {([['nunca', 'Nunca'], ['pedir', 'Quando eu pedir'], ['perguntar', 'A Ely pergunta quando fizer sentido'], ['priorizar', 'Priorizar sempre que couber']] as const).map(([valor, rotulo]) => {
            const sel = (perfil.respostasInterativas ?? 'perguntar') === valor;
            return (
              <Pressable key={valor} disabled={salvando} onPress={() => gravar({ respostasInterativas: valor })}
                style={[styles.familiaBtn, { borderRadius: tokens.radii.md, backgroundColor: sel ? palette.primarySoft : 'transparent', borderColor: sel ? palette.primary : palette.border }]}>
                <Text variant="body" color={sel ? palette.primary : palette.text} style={{ flex: 1 }}>{rotulo}</Text>
                {sel && <Feather name="check" size={16} color={palette.primary} />}
              </Pressable>
            );
          })}
        </>
      )}
    </View>
  );
}

/**
 * Fase 21: o cérebro do PC. Com o Hermes ligado, ele pensa e age por trás da Ely; fora do ar,
 * responde a reserva (selo "RESERVA" na bolha). PC anterior à fase 21 não tem o método: some.
 */
function CerebroHermes({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [h, setH] = useState<EstadoHermes | null>(null);
  const [mexendo, setMexendo] = useState(false);
  useEffect(() => { callRpc(pairing, 'hermes.status').then(setH).catch(() => setH(null)); }, [pairing]);
  if (!h) return null;
  const rotulo = { pronto: 'No ar', subindo: 'Subindo…', 'sem-hermes': 'Não instalado no PC', erro: 'Fora do ar — respondendo a reserva', desligado: 'Desligado' }[h.estado];
  async function alternar(ligar: boolean) {
    setMexendo(true);
    try { setH(await callRpc(pairing, 'hermes.set', { cerebro: ligar ? 'hermes' : 'elysium' })); haptica.leve(); }
    catch (e) { Alert.alert('Cérebro', errMessage(e)); }
    finally { setMexendo(false); }
  }
  return (
    <View style={{ gap: 4, marginBottom: tokens.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="subheading">Cérebro Hermes</Text>
          <Text variant="caption" color={h.ligado && h.estado === 'pronto' ? palette.primary : palette.textMuted}>
            {h.ligado ? rotulo : 'Desligado — Groq e modelo local'}{h.ligado && h.modelo ? ` · ${h.modelo.split('/').pop()}` : ''}
          </Text>
        </View>
        <VidroSwitch value={h.ligado} disabled={mexendo} onValueChange={alternar} accessibilityLabel="Usar o Hermes como cérebro" />
      </View>
      <Text variant="caption" color={palette.textMuted}>
        O Hermes do PC pensa e age com a voz e o jeito da Ely. Se ele cair ou demorar, responde a reserva.
      </Text>
    </View>
  );
}

/**
 * Modos da Ely (fase 20): um toque liga ou desliga; os criados por ele dá para apagar. Criar
 * aqui ou pela voz ("cria um modo entrevistador que…"). Tudo mora no PC.
 */
function SecaoModos({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const modo = useModo();
  const [lista, setLista] = useState<ModoDaLista[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState('');
  const [instrucao, setInstrucao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const carregar = useCallback(() => {
    callRpc(pairing, 'modos.list')
      .then(r => { setLista(r.modos); setErro(null); })
      .catch(e => setErro(`O PC não respondeu (ou ainda não tem modos): ${errMessage(e)}`));
  }, [pairing]);
  useEffect(() => { carregar(); }, [carregar]);

  async function alternar(m: ModoDaLista) {
    haptica.leve();
    try { await trocarModo(pairing, modo?.id === m.id ? null : m.id); }
    catch (e) { Alert.alert('Modos', errMessage(e)); }
  }
  async function apagar(m: ModoDaLista) {
    if ((await confirmDestructive(`Apagar o modo ${m.nome}?`, 'A instrução dele some do PC.')) !== 'confirmed') return;
    try { await callRpc(pairing, 'modos.delete', { id: m.id }, { confirmed: true }); carregar(); }
    catch (e) { Alert.alert('Modos', errMessage(e)); }
  }
  async function criar() {
    if (!nome.trim() || !instrucao.trim()) return;
    setSalvando(true);
    try {
      await callRpc(pairing, 'modos.save', { nome: nome.trim(), instrucao: instrucao.trim(), ...(icone.trim() ? { icone: icone.trim() } : {}) });
      setNome(''); setIcone(''); setInstrucao('');
      haptica.sucesso();
      carregar();
    } catch (e) { Alert.alert('Modos', errMessage(e)); }
    finally { setSalvando(false); }
  }

  if (erro) return <Text variant="caption" color={palette.textMuted}>{erro}</Text>;
  if (!lista) return <ActivityIndicator color={palette.primary} />;
  const linha = (m: ModoDaLista) => {
    const sel = modo?.id === m.id;
    return (
      <Pressable key={m.id} onPress={() => alternar(m)} accessibilityLabel={`${sel ? 'Desligar' : 'Ligar'} o modo ${m.nome}`}
        style={[styles.familiaBtn, { borderRadius: tokens.radii.md, backgroundColor: sel ? palette.primarySoft : 'transparent', borderColor: sel ? palette.primary : palette.border }]}>
        <Text variant="label" color={palette.primary} style={{ minWidth: 28, textAlign: 'center' }}>{m.icone}</Text>
        <View style={{ flex: 1 }}>
          <Text variant="body" color={sel ? palette.primary : palette.text}>{m.nome}</Text>
          <Text variant="caption" color={palette.textMuted} numberOfLines={2}>{m.meu ? m.instrucao ?? m.resumo : m.resumo}</Text>
        </View>
        {sel && <Feather name="check" size={16} color={palette.primary} />}
        {m.meu && (
          <Pressable onPress={() => apagar(m)} hitSlop={10} accessibilityLabel={`Apagar o modo ${m.nome}`}>
            <Feather name="trash-2" size={16} color={palette.textMuted} />
          </Pressable>
        )}
      </Pressable>
    );
  };
  const meus = lista.filter(m => m.meu);
  return (
    <View style={{ gap: tokens.spacing.sm }}>
      <Text variant="caption" color={palette.textMuted}>
        Diga “modo matemática”, “modo inglês”… e a Ely muda o jeito de responder até você dizer “sai do modo” (ou ficar 6 horas sem usar). Vale no PC e aqui.
      </Text>
      {lista.filter(m => !m.meu).map(linha)}
      <Text variant="subheading" style={{ marginTop: tokens.spacing.md }}>Os seus{meus.length ? ` (${meus.length} de 12)` : ''}</Text>
      {meus.length ? meus.map(linha) : <Text variant="caption" color={palette.textMuted}>Nenhum ainda. Pela voz: “cria um modo entrevistador que me faz perguntas de entrevista de emprego”.</Text>}
      <View style={{ flexDirection: 'row', gap: tokens.spacing.sm, marginTop: tokens.spacing.sm }}>
        <TextInput value={icone} onChangeText={setIcone} maxLength={2} placeholder="✦" placeholderTextColor={palette.textMuted}
          style={{ width: 52, textAlign: 'center', color: palette.text, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.border, borderRadius: tokens.radii.md, paddingVertical: 10, fontSize: 15 }} />
        <TextInput value={nome} onChangeText={setNome} maxLength={30} placeholder="Nome (ex.: Entrevistador)" placeholderTextColor={palette.textMuted}
          style={{ flex: 1, color: palette.text, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.border, borderRadius: tokens.radii.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 }} />
      </View>
      <TextInput value={instrucao} onChangeText={setInstrucao} multiline maxLength={1500}
        placeholder="Como a Ely responde neste modo (ex.: uma pergunta de entrevista por vez, e avalie minha resposta)"
        placeholderTextColor={palette.textMuted}
        style={{ minHeight: 90, textAlignVertical: 'top', color: palette.text, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.border, borderRadius: tokens.radii.md, padding: 12, fontSize: 14 }} />
      <Button title={salvando ? 'Criando…' : 'Criar modo'} disabled={salvando || !nome.trim() || instrucao.trim().length < 10} onPress={criar} />
    </View>
  );
}

function SecaoPareamento({ pairing, onUnpair, onTrocarPc, onAdicionarPc }: { pairing: Pairing; onUnpair: () => void; onTrocarPc: (id: string) => void; onAdicionarPc: () => void }) {
  const { palette, tokens } = useTheme();
  // Vários PCs (bloco 121): a lista, o ativo marcado, trocar com um toque.
  const [pcs, setPcs] = useState<{ id: string; nome: string; ativo: boolean }[]>([]);
  useEffect(() => { listarPcs().then(setPcs).catch(() => setPcs([])); }, [pairing]);
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <View style={{ gap: tokens.spacing.xs }}>
        <Text variant="subheading">PCs pareados</Text>
        {pcs.map(p => (
          <Pressable key={p.id} onPress={() => !p.ativo && onTrocarPc(p.id)} style={styles.linhaEndereco} disabled={p.ativo}>
            <Feather name={p.ativo ? 'check-circle' : 'monitor'} size={15} color={p.ativo ? palette.success : palette.textMuted} />
            <Text variant="body" style={{ flex: 1 }}>{p.nome}</Text>
            <Text variant="caption" color={p.ativo ? palette.success : palette.primary}>{p.ativo ? 'em uso' : 'usar este'}</Text>
          </Pressable>
        ))}
        <Button title="Parear outro PC" variant="secondary" onPress={onAdicionarPc} />
        <Text variant="caption" color={palette.textMuted}>
          Cada PC tem as próprias conversas e recados neste celular. Até 5 PCs.
        </Text>
      </View>
      <ElySemOPc pairing={pairing} />
      {/* 21/10: o Android fecha app "economizando bateria" e a conversa caía no fundo. */}
      {Platform.OS === 'android' && (
        <View style={{ gap: tokens.spacing.xs }}>
          <Text variant="subheading">Rodar no fundo</Text>
          <Button title="Deixar a Ely rodar com o app minimizado" variant="secondary" onPress={() => {
            IntentLauncher.startActivityAsync('android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', { data: 'package:com.zak.elysium.m' })
              .catch(() => IntentLauncher.startActivityAsync('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => {}));
          }} />
          <Text variant="caption" color={palette.textMuted}>
            Tira o ELYSIUM da economia de bateria do Android: a conexão com o PC e o modo live não são cortados quando você minimiza. Gasta um pouco mais de bateria.
          </Text>
        </View>
      )}
      <Card glass style={{ gap: tokens.spacing.md, flexDirection: 'row', alignItems: 'center' }}>
        <View
          style={[
            styles.pairedIcon,
            { backgroundColor: palette.primarySoft, borderRadius: tokens.radii.full },
          ]}
        >
          <Feather name="wifi" size={18} color={palette.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="subheading">Pareado</Text>
          <Text variant="body" color={palette.textMuted}>
            {pairing.activeIp}:{pairing.port}
          </Text>
          {pairing.endpoints.length > 1 && (
            <Text variant="caption" color={palette.textMuted}>
              {pairing.endpoints.length} endereços conhecidos
              {pairing.hostname ? ` · ${pairing.hostname}` : ''}
            </Text>
          )}
        </View>
      </Card>
      <View style={{ gap: tokens.spacing.xs }}>
        <Text variant="subheading">Endereços do PC</Text>
        <Text variant="caption" color={palette.textMuted}>
          O app tenta todos e fica no que responde. O do túnel é o que vale fora de casa.
        </Text>
        {pairing.endpoints.map(ip => (
          <View key={ip} style={styles.linhaEndereco}>
            <Feather name={ip === pairing.activeIp ? 'check-circle' : 'circle'} size={14} color={ip === pairing.activeIp ? palette.success : palette.textMuted} />
            <Text variant="body" style={{ flex: 1 }}>{ip}</Text>
            {/^100\./.test(ip) && <Text variant="caption" color={palette.textMuted}>túnel</Text>}
          </View>
        ))}
      </View>
      <Button title={pcs.length > 1 ? 'Esquecer este PC' : 'Desparear'} variant="destructive" onPress={onUnpair} />
    </View>
  );
}

function SecaoAparencia() {
  const { name, palette, tokens, familia, familiaResolvida, setTheme, setFamilia, aparencia, setAparencia, claro } = useTheme();
  const segue = useBrilhoSegueAparelho();
  const bolota = useAjusteDaBolota();
  const barraDeVidro = useBarraVidro();
  const economia = useEconomia();
  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <View style={{ gap: tokens.spacing.sm }}>
        <Text variant="subheading">Estilo</Text>
        <Text variant="caption" color={palette.textMuted}>
          Básico, Soft Glass ou Stark.
        </Text>
        {FAMILIA_OPTIONS.map((opt) => {
          const selected = opt.value === familia;
          return (
            <Pressable
              key={opt.value}
              onPress={() => setFamilia(opt.value)}
              style={[
                styles.familiaBtn,
                {
                  borderRadius: tokens.radii.md,
                  backgroundColor: selected ? palette.primarySoft : 'transparent',
                  borderColor: selected ? palette.primary : palette.border,
                },
              ]}
            >
              <Feather
                name={opt.icon}
                size={17}
                color={selected ? palette.primary : palette.textMuted}
              />
              <View style={{ flex: 1 }}>
                <Text variant="body" color={selected ? palette.primary : palette.text}>
                  {opt.label}
                </Text>
                <Text variant="caption" color={palette.textMuted}>{opt.nota}</Text>
              </View>
              {selected && <Feather name="check" size={16} color={palette.primary} />}
            </Pressable>
          );
        })}
      </View>

      {/* 13/12: o Básico tem claro, escuro e automático (segue o celular). */}
      {familia === 'dark' && (
        <View style={{ gap: tokens.spacing.sm }}>
          <Text variant="subheading">Modo</Text>
          <View style={[styles.segmento, { borderRadius: tokens.radii.full, backgroundColor: palette.surface3 }]}>
            {(['auto', 'claro', 'escuro'] as const).map((a) => {
              const sel = a === aparencia;
              return (
                <Pressable key={a} onPress={() => setAparencia(a)} accessibilityRole="button" accessibilityState={{ selected: sel }}
                  style={[styles.segmentoOpcao, { borderRadius: tokens.radii.full, backgroundColor: sel ? palette.surface : 'transparent' }]}>
                  <Feather name={a === 'auto' ? 'smartphone' : a === 'claro' ? 'sun' : 'moon'} size={14} color={sel ? palette.text : palette.textMuted} />
                  <Text variant="label" color={sel ? palette.text : palette.textMuted}>{ROTULO_APARENCIA[a]}</Text>
                </Pressable>
              );
            })}
          </View>
          {aparencia === 'auto' && (
            <Text variant="caption" color={palette.textMuted}>Agora {claro ? 'claro' : 'escuro'}, como o celular.</Text>
          )}
        </View>
      )}

      <View style={{ gap: tokens.spacing.sm }}>
        <Text variant="subheading">Cor</Text>
        <Text variant="caption" color={palette.textMuted}>
          Quatro cores dentro do estilo {ROTULO_FAMILIA[familiaResolvida]}.
        </Text>
        <View style={styles.swatchRow}>
          {(Object.keys(palettes) as ThemeName[]).map((key) => {
            // Do modo ATUAL, não das paletas claras: as duas caras de um tema são bem
            // diferentes, e mostrar a clara no escuro faria a amostra mentir sobre o que
            // vai acontecer ao tocar nela.
            const p = getPalette(key, familiaResolvida, claro);
            const selected = key === name;
            return (
              <Pressable
                key={key}
                onPress={() => setTheme(key)}
                style={[
                  styles.swatch,
                  {
                    borderRadius: tokens.radii.lg,
                    borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                    borderColor: selected ? p.primary : palette.border,
                    backgroundColor: palette.surface,
                  },
                ]}
              >
                <View style={styles.swatchDots}>
                  <View style={[styles.dot, { backgroundColor: p.primary }]} />
                  <View style={[styles.dot, { backgroundColor: p.accent }]} />
                </View>
                {/* O nome do desktop, não o interno: na família Vidro, "Elísio" chama-se
                    "Vidro — Âmbar", e mostrar o nome interno faria as duas telas do mesmo
                    ecossistema divergirem no vocabulário. */}
                <Text variant="label">{p.rotulo}</Text>
                {selected && <Feather name="check" size={16} color={p.primary} />}
              </Pressable>
            );
          })}
        </View>
      </View>

      <SecaoFundo />

      {/* 09/11 (APK 2.10.0): só com o vidro nativo (Android 13+) e fora do Stark. */}
      {VIDRO_NATIVO && familiaResolvida !== 'stark' && (
        <View style={[styles.familiaBtn, { borderRadius: tokens.radii.md, borderColor: palette.border }]}>
          <Feather name="sun" size={17} color={segue ? palette.primary : palette.textMuted} />
          <View style={{ flex: 1 }}>
            <Text variant="body">Brilho segue o celular</Text>
            <Text variant="caption" color={palette.textMuted}>
              O reflexo do vidro inclina quando você inclina o aparelho. Com “reduzir movimento” do Android ligado, fica parado.
            </Text>
          </View>
          <VidroSwitch value={segue} onValueChange={ligarBrilhoSegueAparelho} accessibilityLabel="Brilho segue o celular" />
        </View>
      )}

      {BARRA_VIDRO ? (
        <View style={[styles.familiaBtn, { borderRadius: tokens.radii.md, borderColor: palette.border }]}>
          <Feather name="droplet" size={17} color={barraDeVidro ? palette.primary : palette.textMuted} />
          <View style={{ flex: 1 }}>
            <Text variant="body">Barra com liquid glass</Text>
            <Text variant="caption" color={palette.textMuted}>
              Desligada, fica a barra com desfoque.
            </Text>
          </View>
          <VidroSwitch value={barraDeVidro} onValueChange={ligarBarraVidro} accessibilityLabel="Barra com liquid glass" />
        </View>
      ) : null}

      <View style={[styles.familiaBtn, { borderRadius: tokens.radii.md, borderColor: palette.border }]}>
        <Feather name="battery" size={17} color={economia ? palette.primary : palette.textMuted} />
        <View style={{ flex: 1 }}>
          <Text variant="body">Economia de bateria</Text>
          <Text variant="caption" color={palette.textMuted}>
            Para o fundo e a esfera. Desligada, entra sozinha com 20% ou com a economia do Android.
          </Text>
        </View>
        <VidroSwitch value={economia} onValueChange={ligarEconomia} accessibilityLabel="Economia de bateria" />
      </View>

      <View style={[styles.familiaBtn, { borderRadius: tokens.radii.md, borderColor: palette.border }]}>
        <Feather name="circle" size={17} color={bolota.estado !== 'desligada' ? palette.primary : palette.textMuted} />
        <View style={{ flex: 1 }}>
          <Text variant="body">Bolota da Ely</Text>
          <Text variant="caption" color={palette.textMuted}>
            Arraste até o canto superior esquerdo para guardar; segure ali para soltar.
          </Text>
        </View>
        <VidroSwitch value={bolota.estado !== 'desligada'} onValueChange={(v) => mudarBolota({ estado: v ? 'solta' : 'desligada' })} accessibilityLabel="Bolota da Ely" />
      </View>

    </View>
  );
}

/**
 * 30/10: o fundo do app — o animado do tema, um papel de parede colorido (bom para o vidro da
 * Glass) ou uma imagem da galeria.
 */
function SecaoFundo() {
  const { palette, tokens, fundo, setFundo } = useTheme();
  const opcoes: { chave: string; rotulo: string; amostra: readonly string[]; ativo: boolean; escolher: () => void }[] = [
    { chave: 'animado', rotulo: 'Animado do tema', amostra: palette.blobs, ativo: fundo.tipo === 'animado', escolher: () => setFundo({ tipo: 'animado' }) },
    ...(Object.keys(PAPEIS) as PapelId[]).map((id) => ({
      chave: id, rotulo: PAPEIS[id].nome, amostra: PAPEIS[id].cores.slice(0, 3),
      ativo: fundo.tipo === 'papel' && fundo.id === id, escolher: () => setFundo({ tipo: 'papel', id }),
    })),
  ];
  async function daGaleria() {
    try {
      const novo = await escolherImagemDeFundo(fundo);
      if (novo) setFundo(novo);
    } catch (e) {
      Alert.alert('Não consegui usar essa imagem', errMessage(e));
    }
  }
  return (
    <View style={{ gap: tokens.spacing.sm }}>
      <Text variant="subheading">Fundo</Text>
      <Text variant="caption" color={palette.textMuted}>
        Papéis coloridos deixam o vidro da Glass mais vivo. Ou use uma imagem sua.
      </Text>
      <View style={styles.swatchRow}>
        {opcoes.map((o) => (
          <Pressable
            key={o.chave}
            onPress={o.escolher}
            style={[styles.swatch, { borderRadius: tokens.radii.md, borderWidth: o.ativo ? 2 : StyleSheet.hairlineWidth, borderColor: o.ativo ? palette.primary : palette.border, backgroundColor: palette.surface }]}
          >
            <View style={styles.swatchDots}>
              {o.amostra.map((c) => <View key={c} style={[styles.dot, { backgroundColor: c }]} />)}
            </View>
            <Text variant="label">{o.rotulo}</Text>
            {o.ativo && <Feather name="check" size={16} color={palette.primary} />}
          </Pressable>
        ))}
        <Pressable
          onPress={() => { void daGaleria(); }}
          style={[styles.swatch, { borderRadius: tokens.radii.md, borderWidth: fundo.tipo === 'imagem' ? 2 : StyleSheet.hairlineWidth, borderColor: fundo.tipo === 'imagem' ? palette.primary : palette.border, backgroundColor: palette.surface }]}
        >
          <Feather name="image" size={18} color={palette.primary} />
          <Text variant="label">{fundo.tipo === 'imagem' ? 'Trocar imagem' : 'Da galeria'}</Text>
          {fundo.tipo === 'imagem' && <Feather name="check" size={16} color={palette.primary} />}
        </Pressable>
      </View>
    </View>
  );
}

/** O interruptor que antes morava só na aba Rotinas: avisos locais neste aparelho. */
function AvisosLocais() {
  const { palette, tokens } = useTheme();
  const [ligado, setLigado] = useState(false);
  useEffect(() => { notificacoesAtivas().then(setLigado); }, []);
  async function alternar(v: boolean) {
    if (v && !(await pedirPermissao())) {
      Alert.alert('Permissão negada', 'Libere as notificações do ELYSIUM-M nas configurações do Android.');
      return;
    }
    await definirNotificacoesAtivas(v);
    setLigado(v);
    haptica.leve();
  }
  return (
    <View style={{ gap: tokens.spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.sm }}>
        <Feather name="smartphone" size={18} color={palette.primary} />
        <Text variant="body" style={{ flex: 1 }}>Avisar neste celular</Text>
        <VidroSwitch value={ligado} onValueChange={alternar} accessibilityLabel="Avisar neste celular" />
      </View>
      <Text variant="caption" color={palette.textMuted}>
        Rotinas e lembretes do PC viram notificação aqui — pela rede ou pelo túnel, sem nuvem.
        Lembretes tocam mesmo sem rede (ficam agendados no aparelho).
      </Text>
    </View>
  );
}

/** "Procurar atualização" do app (OTA): diz o que achou em vez de calar (07/10). */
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
  if (isUpdatePending) return <Button title="Reiniciar e atualizar" onPress={() => aplicarOta()} />;
  return (
    <View style={{ gap: 6 }}>
      <Button title={ocupado ? 'Procurando…' : 'Procurar atualização do app'} variant="secondary" onPress={procurar} disabled={ocupado} />
      {estado ? <Text variant="caption">{estado}</Text> : null}
    </View>
  );
}

/** Versão, atualização pelo ar e um diagnóstico que dá para colar numa conversa. */
function SecaoSobre({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [pc, setPc] = useState<string>('…');
  useEffect(() => {
    callRpc(pairing, 'pairing.endpoints', {}, { timeoutMs: 5000 })
      .then(r => setPc(`${r.hostname ?? 'PC'} · ${r.endpoints.length} endereço(s)${r.hasTunnel ? ' · túnel' : ''}`))
      .catch(() => setPc('fora de alcance'));
  }, [pairing]);
  const linhas: [string, string][] = [
    // A versão NATIVA: um OTA traz o app.json novo por cima de um APK velho (bloco 95).
    ['Versão do app', `${versaoInstalada()} (${Application.nativeBuildVersion ?? '?'})`],
    ['Runtime', String(Updates.runtimeVersion ?? '—').slice(0, 12)],
    ['Canal', String(Updates.channel ?? '—')],
    ['Atualização', Updates.updateId ? `${Updates.updateId.slice(0, 8)} · ${Updates.createdAt ? Updates.createdAt.toLocaleDateString('pt-BR') : ''}` : 'a do APK'],
    ['PC', pc],
    ['Endereço ativo', `${pairing.activeIp}:${pairing.port}`],
  ];
  async function copiar() {
    const doCelular = ['ELYSIUM-M — diagnóstico', ...linhas.map(([k, v]) => `${k}: ${v}`), `Em: ${new Date().toLocaleString('pt-BR')}`].join('\n');
    // O do PC vem junto quando ele responde (bloco 97): versão, modelos, log — o que
    // precisa para entender um problema que atravessa os dois lados.
    let doPc = '';
    try { doPc = (await callRpc(pairing, 'system.diagnostico', {}, { timeoutMs: 15000 })).texto; } catch { doPc = '(PC fora de alcance — só o do celular)'; }
    await Clipboard.setStringAsync(`${doCelular}\n\n${doPc}`);
    haptica.sucesso();
    Alert.alert('Copiado', 'O diagnóstico do celular e o do PC estão na área de transferência.');
  }
  return (
    <View style={{ gap: tokens.spacing.md }}>
      <AvisoAtualizacao pairing={pairing} modo="sobre" />
      <Card glass style={{ gap: tokens.spacing.sm }}>
        {linhas.map(([k, v]) => (
          <View key={k} style={styles.linhaEndereco}>
            <Text variant="caption" color={palette.textMuted} style={{ width: 110 }}>{k}</Text>
            <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>{v}</Text>
          </View>
        ))}
      </Card>
      <BotaoProcurarOta />
      <Button title="Copiar diagnóstico" variant="secondary" onPress={copiar} />
      <Text variant="caption" color={palette.textMuted}>
        ELYSIUM-M é o companheiro do assistente ELYSIUM do PC. Conversa, voz, controle
        remoto, rotinas e a caixa de recados falam com o servidor do PC na rede de casa, ou
        pelo túnel fora dela.
      </Text>
    </View>
  );
}

/** Voz das respostas: só a neural do PC (25/10 — a do Android saiu). */
function VozSection() {
  const { palette, tokens } = useTheme();
  const [palavra, setPalavra] = useState(true);
  const [ler, setLer] = useState(true);
  const [antecipada, setAntecipada] = useState(true);
  // Fase 22: só "Ouvir Ely" e "Ler respostas" à vista; o resto mora em Avançado.
  const [avancado, setAvancado] = useState(false);
  const estado = useEstadoPalavra();
  useEffect(() => { palavraLigada().then(setPalavra); lerRespostasEscritas().then(setLer); falaAntecipadaLigada().then(setAntecipada); }, []);
  return (
    <View style={{ gap: tokens.spacing.sm }}>
      {/* Bloco 129: a palavra de ativação do celular. Vale na hora (aoMudarPalavra). */}
      <View style={[styles.familiaBtn, { borderRadius: tokens.radii.md, borderColor: palette.border }]}>
        <Feather name="mic" size={17} color={palavra ? palette.primary : palette.textMuted} />
        <View style={{ flex: 1 }}>
          <Text variant="body">Ouvir “Ely”</Text>
          <Text variant="caption" color={palette.textMuted}>
            Com o app aberto na Início ou no Chat, diga “Ely” e o seu pedido (ou “Ely, pausa a música”). Ela responde uma vez; para outro pedido, diga “Ely” de novo. Só com o app na tela — nada escuta em segundo plano.
          </Text>
        </View>
        <VidroSwitch value={palavra} onValueChange={(v) => { setPalavra(v); ligarPalavra(v); }} accessibilityLabel="Ouvir “Ely”" />
      </View>
      <View style={[styles.familiaBtn, { borderRadius: tokens.radii.md, borderColor: palette.border }]}>
        <Feather name="volume-2" size={17} color={ler ? palette.primary : palette.textMuted} />
        <View style={{ flex: 1 }}>
          <Text variant="body">Ler respostas digitadas</Text>
          <Text variant="caption" color={palette.textMuted}>
            Quando você digita, ela também fala o começo da resposta. Pedidos por voz sempre respondem falando.
          </Text>
        </View>
        <VidroSwitch value={ler} onValueChange={(v) => { setLer(v); ligarLerRespostasEscritas(v); }} accessibilityLabel="Ler respostas digitadas" />
      </View>
      <Pressable onPress={() => setAvancado(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: avancado }}
        hitSlop={7} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, minHeight: 32 }}>
        <Feather name={avancado ? 'chevron-down' : 'chevron-right'} size={16} color={palette.primary} />
        <Text variant="label" color={palette.primary}>Avançado</Text>
      </Pressable>
      {avancado && (<>
      <View style={[styles.familiaBtn, { borderRadius: tokens.radii.md, borderColor: palette.border }]}>
        <Feather name="fast-forward" size={17} color={antecipada ? palette.primary : palette.textMuted} />
        <View style={{ flex: 1 }}>
          <Text variant="body">Começar a falar antes de terminar</Text>
          <Text variant="caption" color={palette.textMuted}>
            No pedido por voz, ela fala a primeira frase assim que fica pronta. Se a fala picotar, desligue.
          </Text>
        </View>
        <VidroSwitch value={antecipada} onValueChange={(v) => { setAntecipada(v); ligarFalaAntecipada(v); }} accessibilityLabel="Começar a falar antes de terminar" />
      </View>
      {palavra && (
        <Text variant="caption" color={estado.fase === 'falhou' ? palette.error : palette.textMuted}>
          {estado.fase === 'ouvindo' ? `Agora: escutando ${estado.offline ? 'no próprio celular' : 'pelo Google (online)'}.`
            : estado.fase === 'falhou' ? `Agora: não está escutando — ${estado.motivo}.`
            : 'Agora: pausado (escuta só com a Início ou o Chat na tela, e para enquanto Ajustes está aberto).'}
        </Text>
      )}
      </>)}
    </View>
  );
}

const CATEGORY_LABEL: Record<PushCategory, string> = {
  reminder: 'Lembretes',
  anomaly: 'Alertas do PC',
  mailbox: 'Caixa de recados',
  pc: 'ELYSIUM fechou ou PC desligou',
};

function PushSection({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  const [busy, setBusy] = useState(false);
  const availability = pushAvailability();

  const load = useCallback(async () => {
    try {
      setPrefs(await callRpc(pairing, 'push.getPrefs'));
    } catch {
      // PC fora do ar não deve impedir o resto dos Ajustes de aparecer.
      setPrefs(null);
    }
  }, [pairing]);

  useEffect(() => { load(); }, [load]);

  async function enable() {
    setBusy(true);
    try {
      const result = await registerForPush(pairing);
      if (result.status === 'denied') {
        Alert.alert(
          'Permissão negada',
          'Libere as notificações do ELYSIUM-M nas configurações do Android para receber lembretes.'
        );
      } else if (result.status === 'unsupported') {
        Alert.alert('Não disponível', result.reason);
      } else {
        Alert.alert('Pronto', 'Este aparelho vai receber notificações do PC.');
        await load();
      }
    } catch (err) {
      Alert.alert('Falha ao registrar', errMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggleCategory(category: PushCategory) {
    if (!prefs) return;
    const muted = prefs.muted.includes(category)
      ? prefs.muted.filter(c => c !== category)
      : [...prefs.muted, category];
    try {
      setPrefs(await callRpc(pairing, 'push.setPrefs', { muted }));
    } catch (err) {
      Alert.alert('Falha ao salvar', errMessage(err));
    }
  }

  return (
    <View style={{ gap: tokens.spacing.sm }}>
      <Text variant="caption" color={palette.textMuted}>
        Avisos do PC (lembretes, alertas, recados) chegam pela nuvem da Expo — funcionam mesmo fora da sua rede.
      </Text>

      <View style={{ gap: tokens.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.sm }}>
          <Feather name="bell" size={18} color={palette.primary} />
          <Text variant="body" style={{ flex: 1 }}>
            {prefs ? `${prefs.deviceCount} aparelho(s) registrado(s)` : 'PC indisponível'}
          </Text>
          {busy && <ActivityIndicator size="small" color={palette.primary} />}
        </View>

        {availability.available ? (
          <Button title="Registrar este aparelho" variant="secondary" onPress={enable} loading={busy} />
        ) : (
          <View style={{ flexDirection: 'row', gap: tokens.spacing.sm, alignItems: 'flex-start' }}>
            <Feather name="info" size={16} color={palette.textMuted} style={{ marginTop: 2 }} />
            <Text variant="caption" color={palette.textMuted} style={{ flex: 1 }}>
              {availability.reason}
            </Text>
          </View>
        )}

        {prefs && (Object.keys(CATEGORY_LABEL) as PushCategory[]).map(category => {
          const on = !prefs.muted.includes(category);
          return (
            <Pressable
              key={category}
              onPress={() => toggleCategory(category)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.sm }}
            >
              <Feather
                name={on ? 'check-square' : 'square'}
                size={18}
                color={on ? palette.primary : palette.textMuted}
              />
              <Text variant="body" color={on ? palette.text : palette.textMuted}>
                {CATEGORY_LABEL[category]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hub: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  celula: { width: '48%', flexGrow: 1 },
  azulejo: { gap: 6, paddingVertical: 14, minHeight: 118 },
  bolinhaAzulejo: { width: 10, height: 10, borderRadius: 5, borderWidth: StyleSheet.hairlineWidth },
  iconeAzulejo: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  voltar: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  linhaEndereco: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  familiaBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 11,
    paddingVertical: 11, paddingHorizontal: 13,
    borderWidth: StyleSheet.hairlineWidth,
  },
  schemeRow: { flexDirection: 'row', gap: 8 },
  schemeBtn: {
    flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pairedIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  segmento: { flexDirection: 'row', padding: 4, gap: 4 },
  segmentoOpcao: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9 },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  swatch: {
    width: '47%',
    padding: 14,
    gap: 8,
    alignItems: 'flex-start',
  },
  swatchDots: {
    flexDirection: 'row',
    gap: 6,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
});

/** 10/12: a Ely do celular sem o PC (lib/elySozinha.ts): modo e chaves. */
function ElySemOPc({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const modo = useModoEly();
  const [comChaves, setComChaves] = useState<boolean | null>(null);
  const [buscando, setBuscando] = useState(false);
  useEffect(() => { void temChaves().then(setComChaves); }, []);
  const buscar = async () => {
    setBuscando(true);
    try {
      const vieram = await buscarChavesDoPc(pairing);
      setComChaves(vieram.length > 0);
      Alert.alert('Pronto', vieram.length ? `A Ely do celular já responde sem o PC (${vieram.join(', ')}).` : 'O PC não tem chave nenhuma salva.');
    } catch (e) {
      Alert.alert('Não deu', e instanceof Error ? e.message : 'O PC não respondeu.');
    } finally { setBuscando(false); }
  };
  return (
    <View style={{ gap: tokens.spacing.xs }}>
      <Text variant="subheading">Ely sem o PC</Text>
      <View style={{ flexDirection: 'row', gap: tokens.spacing.xs }}>
        {(['auto', 'celular', 'pc'] as ModoEly[]).map((m) => (
          <View key={m} style={{ flex: 1 }}>
            <Button title={ROTULO_MODO[m]} variant={m === modo ? 'primary' : 'secondary'} onPress={() => definirModoEly(m)} />
          </View>
        ))}
      </View>
      <Text variant="caption" color={palette.textMuted}>
        {modo === 'auto' ? 'Usa o PC quando ele responde; com ele desligado ou fora de alcance, a Ely responde daqui (conversa, pesquisa e lembranças).'
          : modo === 'celular' ? 'Sempre daqui, mesmo com o PC ligado. Ações no PC ficam de fora.'
          : 'Só pelo PC. Com ele fora, o pedido fica guardado para mandar depois.'}
      </Text>
      {comChaves
        ? <Button title="Esquecer as chaves deste celular" variant="secondary" onPress={() => { void esquecerChaves().then(() => setComChaves(false)); }} />
        : <Button title="Buscar chaves do PC" variant="secondary" loading={buscando} onPress={buscar} />}
      {!comChaves && (
        <Text variant="caption" color={palette.textMuted}>
          Antes, no PC: Ajustes → Gemini → “Mandar chaves ao celular” (vale 10 min). Elas ficam guardadas no cofre do Android.
        </Text>
      )}
    </View>
  );
}
