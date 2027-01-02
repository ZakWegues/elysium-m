import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Image, Linking, StyleSheet, View } from 'react-native';
import { Icone } from '../../components/Icone';
import { Button, Card, Chip, ConfirmDialog, Esqueleto, ListGroup, ListRow, SectionHeader, Sheet, Snackbar, Text, TextField, Toque, useDesfazer } from '../../components/ui';
import { haQuanto } from '../../components/conexao/IndicadorConexao';
import { haptica } from '../../lib/haptica';
import {
  abrirAppPeloNome, abrirInfoDoApp, arrumarCelular, atualizarLumeFora, desfazerCuidado, iconeDoApp, lerAcesso, lerAppsDoPainel, lerGastos, lerPainel, limparCuidado, ligarLumeFora, mudarAppDoPainel, mudarPoder,
  ouvirABolota, pedirAcesso, pedirShizuku, reabrirApp, SITE_DO_SHIZUKU, TEM_PAINEL_SHIZUKU, TEM_TESTE_SHIZUKU, testarShizuku, useLumeFora, type AppDoPainel, type GastoDoApp, type PainelDoShizuku, type PassoDoTeste, type Poder,
} from '../../lib/lumeFlutuante';
import { diagTela } from '../../lib/telaDiag';
import { comAlfa, useTheme } from '../../theme';

const PODERES: [Poder, string, string][] = [
  ['fundo', 'Segurar quem gasta bateria', 'Só quando o app não está na tela. Dá para desfazer.'],
  ['permissoes', 'Mexer nas permissões dos apps', 'Só quando você toca na chave.'],
  ['congelar', 'Congelar e remover apps', 'Sempre pergunta antes.'],
  ['atualizar', 'Atualizar o ELYSIUM sozinho', 'Sem a tela de instalar do Android.'],
  ['avisar', 'Avisar se esquentar ou gastar demais', 'Nunca no meio de um jogo.'],
];
const PASSO: Record<string, { titulo: string; texto: string; botao: string }> = {
  sem: { titulo: 'Shizuku não instalado', texto: 'É um app gratuito. Com ele, o Lume mexe no celular na hora.', botao: 'Ver o Shizuku' },
  parado: { titulo: 'O Shizuku não respondeu', texto: 'Abra ele e toque em Iniciar. Depois de reiniciar o celular, precisa iniciar de novo.', botao: 'Abrir o Shizuku' },
  pedir: { titulo: 'Falta a sua permissão', texto: 'O Shizuku está ligado. Falta deixar o ELYSIUM usar.', botao: 'Permitir' },
};

/** O painel do Shizuku (01/01): como o celular está, o que o Lume pode, cada app com as permissões e o que já foi feito. */
export function SecaoShizuku() {
  const { palette, tokens } = useTheme();
  const toast = useDesfazer();
  const fora = useLumeFora();
  const [p, setP] = useState<PainelDoShizuku | null>(null);
  const [gastos, setGastos] = useState<GastoDoApp[] | null>(null);
  const [apps, setApps] = useState<AppDoPainel[] | null>(null);
  const [acesso, setAcesso] = useState(lerAcesso);
  const [cuidando, setCuidando] = useState(false);
  const [disse, setDisse] = useState('');
  const [aberto, setAberto] = useState<string | null>(null);
  const [testando, setTestando] = useState(false);
  const [teste, setTeste] = useState<PassoDoTeste[] | null>(null);
  const ler = useCallback(() => {
    setAcesso(lerAcesso()); atualizarLumeFora();
    void lerPainel().then((x) => { setP(x); if (x?.estado === 'pronto') void lerGastos().then(setGastos); else setGastos([]); });
    void lerAppsDoPainel().then(setApps);
  }, []);
  useEffect(() => {
    ler();
    const s = AppState.addEventListener('change', (v) => { if (v === 'active') { ler(); setTimeout(ler, 900); } });
    // Ligou, caiu ou foi permitido: o nativo avisa.
    const largar = ouvirABolota((tipo) => { if (tipo === 'shizuku') ler(); });
    return () => { s.remove(); largar(); };
  }, [ler]);

  if (!TEM_PAINEL_SHIZUKU) return <Text color={palette.textMuted}>Este painel chega com a próxima versão do app neste celular.</Text>;
  if (!p) return <Esqueleto linhas={3} />;
  const pronto = p.estado === 'pronto', passo = PASSO[p.estado];
  const resolver = () => {
    if (p.estado === 'sem') void Linking.openURL(SITE_DO_SHIZUKU);
    else if (p.estado === 'parado') void abrirAppPeloNome('Shizuku', ['moe.shizuku.privileged.api']);
    else { pedirShizuku(); setTimeout(ler, 4000); }
  };
  const cuidar = async () => { setCuidando(true); setDisse(''); setDisse(await arrumarCelular()); setCuidando(false); void haptica.leve(); ler(); };
  const testar = async () => {
    setTestando(true); setTeste(null);
    const l = await testarShizuku();
    setTeste(l); setTestando(false); void haptica.leve(); ler();
    // Só o nome do teste e o motivo: é o que dá para consertar de longe.
    diagTela(`shizuku ${p?.versao ?? ''}: ${l.filter((x) => x.certo).length} de ${l.length}`);
    for (const x of l) if (!x.certo || x.nome.startsWith('Caminho')) diagTela(`shizuku ${x.certo ? 'ok' : 'falhou'} · ${x.nome}: ${x.texto}`);
  };
  const voltar = async (id: string) => { const t = await desfazerCuidado(id); if (t) toast.mostrar(t); ler(); };
  const mudar = async (a: AppDoPainel, oque: string, sim: boolean): Promise<boolean> => {
    const erro = await mudarAppDoPainel(a.pacote, oque, sim);
    if (erro) toast.mostrar(erro); else void haptica.leve();
    ler();
    return !erro;
  };
  const quente = p.saude.graus >= 42, doApp = apps?.find((a) => a.pacote === aberto) ?? null;

  return (
    <View style={{ gap: tokens.spacing.lg }}>
      <Card style={{ gap: 14 }}>
        <View style={styles.linha}>
          <View style={[styles.selo, { backgroundColor: comAlfa(pronto ? palette.success : palette.warning, 0.18) }]}>
            <Icone name={pronto ? 'shield' : 'alert-triangle'} size={24} color={pronto ? palette.success : palette.warning} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="subheading">{pronto ? 'Shizuku ligado' : passo?.titulo ?? 'Shizuku'}</Text>
            <Text variant="caption">{pronto ? 'O Lume cuida do celular para você.' : passo?.texto}</Text>
          </View>
        </View>
        {pronto ? (
          <>
            <View style={styles.linha}>
              {([[`${p.saude.nivel}%`, p.saude.carregando ? 'carregando' : 'de bateria', palette.text], [`${Math.round(p.saude.graus)} °C`, quente ? 'está quente' : 'normal', quente ? palette.error : palette.text]] as const).map(([n, t, cor]) => (
                <View key={t} style={[styles.medida, { backgroundColor: palette.selecao }]}>
                  <Text variant="title" color={cor}>{n}</Text><Text variant="caption">{t}</Text>
                </View>
              ))}
            </View>
            <Button title={cuidando ? 'Olhando o celular' : 'Cuidar agora'} size="g" largo loading={cuidando} onPress={() => void cuidar()} />
            {disse ? <Text variant="body">{disse}</Text> : null}
          </>
        ) : <Button title={passo?.botao ?? 'Ver de novo'} size="g" largo onPress={resolver} />}
        {p.estado === 'parado' && TEM_TESTE_SHIZUKU ? (
          <View style={{ gap: 6 }}>
            <Text variant="caption">Lá já está ligado? Então é só reabrir o ELYSIUM: o Shizuku só fala com quem abriu depois dele.</Text>
            <Button title="Reabrir o ELYSIUM" variant="secondary" onPress={reabrirApp} />
          </View>
        ) : null}
      </Card>

      {p.velho ? (
        <Card style={{ gap: 10 }}>
          <Text variant="subheading">Seu Shizuku é antigo</Text>
          <Text variant="body">A versão {p.versao?.split('.r')[0]} parou em 2025 e falha no Android 17. O Shizuku-Next continua o projeto e funciona com os mesmos apps.</Text>
          <Text variant="caption">Remova o antigo, instale o novo, toque em Iniciar e volte aqui. Ele é de código aberto, mas não é dos autores originais, e quem usa o Shizuku ganha muito poder no celular.</Text>
          <Button title="Ver o Shizuku-Next" variant="secondary" largo onPress={() => void Linking.openURL(SITE_DO_SHIZUKU)} />
        </Card>
      ) : null}

      {TEM_TESTE_SHIZUKU && p.estado !== 'sem' ? (
        <View style={{ gap: tokens.spacing.sm }}>
          <SectionHeader titulo="Testar o Shizuku" />
          <Text variant="caption">Confere cada função sem mudar nada no celular.</Text>
          <Button title={testando ? 'Testando' : 'Testar agora'} variant="secondary" largo loading={testando} onPress={() => void testar()} />
          {teste ? (
            <ListGroup>
              {teste.map((x, i) => (
                <ListRow key={x.nome} titulo={x.nome} detalhe={x.texto} divisor={i > 0} direita={<Icone name={x.certo ? 'check' : 'x'} size={20} color={x.certo ? palette.success : palette.error} />} />
              ))}
            </ListGroup>
          ) : null}
          {teste?.some((x) => !x.certo && /security|permission|denied|not allowed/i.test(x.texto)) ? (
            <Text variant="caption">No Xiaomi e no POCO, ligue "Depuração USB (configurações de segurança)" nas opções do desenvolvedor e teste de novo.</Text>
          ) : null}
        </View>
      ) : null}

      {pronto && gastos?.length ? (
        <View style={{ gap: tokens.spacing.sm }}>
          <SectionHeader titulo="Quem mais gasta" />
          <ListGroup>
            {gastos.slice(0, 5).map((g, i) => (
              <ListRow key={g.pacote} esquerda={<IconeDoApp pacote={g.pacote} />} titulo={g.nome} valor={g.bateria ? `${g.bateria}% da bateria` : `${g.processador}% do processador`} acessorio="seta" divisor={i > 0}
                onPress={() => setAberto(g.pacote)} />
            ))}
          </ListGroup>
        </View>
      ) : null}

      <View style={{ gap: tokens.spacing.sm }}>
        <SectionHeader titulo="O que o Lume pode" />
        <ListGroup>
          {PODERES.map(([id, nome, nota], i) => (
            <ListRow key={id} titulo={nome} detalhe={nota} acessorio="switch" ligado={p.poderes[id]} divisor={i > 0}
              onToggle={(v) => { mudarPoder(id, v); setP({ ...p, poderes: { ...p.poderes, [id]: v } }); }} />
          ))}
        </ListGroup>
      </View>

      <View style={{ gap: tokens.spacing.sm }}>
        <SectionHeader titulo="O que o Lume precisa" />
        <ListGroup>
          <Liberado nome="Shizuku" para="Mexer em chaves, bateria e apps" sim={pronto} aoPedir={resolver} />
          <Liberado nome="Tocar nos apps" para="Ver a tela, tocar e escrever" sim={acesso.ligado} aoPedir={pedirAcesso} aoTravar={abrirInfoDoApp} divisor />
          <Liberado nome="Ficar por cima dos apps" para="A bolota do Lume no canto" sim={fora.permissao} aoPedir={() => { ligarLumeFora(true); }} divisor />
        </ListGroup>
      </View>

      <Apps apps={apps} aoAbrir={setAberto} />

      <View style={{ gap: tokens.spacing.sm }}>
        <SectionHeader titulo="O que já foi feito" acao={p.historico.length ? { rotulo: 'Limpar', onPress: () => { limparCuidado(); ler(); } } : undefined} />
        {p.historico.length ? (
          <ListGroup>
            {p.historico.slice(0, 20).map((h, i) => (
              <View key={h.id} style={[styles.feito, { borderTopWidth: i ? 1 : 0, borderTopColor: palette.divisor }]}>
                <View style={{ flex: 1, gap: 2 }}><Text variant="body">{h.texto}</Text><Text variant="caption">{haQuanto(h.em)}</Text></View>
                {h.desfeito ? <Text variant="caption">Desfeito</Text> : h.voltas.length ? <Button title="Desfazer" variant="ghost" size="p" disabled={!pronto} onPress={() => void voltar(h.id)} /> : null}
              </View>
            ))}
          </ListGroup>
        ) : <Text variant="caption">Nada ainda. Tudo o que ele mudar aparece aqui, com Desfazer.</Text>}
      </View>

      <FolhaDoApp app={doApp} poderes={p.poderes} pronto={pronto} aoMudar={mudar} aoFechar={() => setAberto(null)} />
      <Snackbar estado={toast} />
    </View>
  );
}

function Liberado({ nome, para, sim, aoPedir, aoTravar, divisor }: { nome: string; para: string; sim: boolean; aoPedir: () => void; aoTravar?: () => void; divisor?: boolean }) {
  const { palette } = useTheme();
  return <ListRow titulo={nome} detalhe={para} divisor={divisor} direita={sim ? <Icone name="check" size={20} color={palette.success} /> : (
    <View style={{ flexDirection: 'row' }}>{aoTravar ? <Button title="Travou?" variant="ghost" size="p" onPress={aoTravar} /> : null}<Button title="Permitir" variant="secondary" size="p" onPress={aoPedir} /></View>
  )} />;
}

const FILTROS = ['Todos', 'Câmera', 'Microfone', 'Localização', 'Segurados', 'Congelados'] as const;
/** Os apps do filtro e da busca, na ordem em que vieram. Pura. */
export function filtrarApps(apps: AppDoPainel[], filtro: string, busca: string): AppDoPainel[] {
  const sem = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), b = sem(busca.trim());
  return apps.filter((a) => (!b || sem(a.nome).includes(b)) && (filtro === 'Todos' || (filtro === 'Segurados' ? a.segurado : filtro === 'Congelados' ? a.congelado : a.permissoes[filtro])));
}
function Apps({ apps, aoAbrir }: { apps: AppDoPainel[] | null; aoAbrir: (pacote: string) => void }) {
  const { tokens } = useTheme();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<string>('Todos');
  const [tudo, setTudo] = useState(false);
  const l = useMemo(() => filtrarApps(apps ?? [], filtro, busca), [apps, filtro, busca]), vista = tudo ? l : l.slice(0, 8);
  return (
    <View style={{ gap: tokens.spacing.sm }}>
      <SectionHeader titulo="Permissões de cada app" />
      <TextField value={busca} onChangeText={setBusca} placeholder="Buscar um app" accessibilityLabel="Buscar um app" />
      <View style={styles.chips}>{FILTROS.map((f) => <Chip key={f} tipo="filtro" rotulo={f} ligado={filtro === f} onPress={() => setFiltro(f)} />)}</View>
      {!apps ? <Esqueleto linhas={5} /> : l.length ? (
        <ListGroup>
          {vista.map((a, i) => {
            const n = Object.values(a.permissoes).filter(Boolean).length;
            return <ListRow key={a.pacote} esquerda={<IconeDoApp pacote={a.pacote} />} titulo={a.nome} divisor={i > 0} acessorio="seta" onPress={() => aoAbrir(a.pacote)}
              valor={a.congelado ? 'Congelado' : a.segurado ? 'Segurado' : n ? `${n} ${n === 1 ? 'liberada' : 'liberadas'}` : 'Nenhuma'} />;
          })}
        </ListGroup>
      ) : <Text variant="caption">Nenhum app aqui.</Text>}
      {l.length > vista.length ? <Button title={`Ver os ${l.length}`} variant="ghost" onPress={() => setTudo(true)} /> : null}
    </View>
  );
}

function FolhaDoApp({ app, poderes, pronto, aoMudar, aoFechar }: { app: AppDoPainel | null; poderes: Record<Poder, boolean>; pronto: boolean; aoMudar: (a: AppDoPainel, oque: string, sim: boolean) => Promise<boolean>; aoFechar: () => void }) {
  const { palette, tokens } = useTheme();
  const [confirma, setConfirma] = useState<'congelar' | 'remover' | null>(null);
  useEffect(() => { setConfirma(null); }, [app?.pacote]);
  if (!app) return null;
  const perms = Object.entries(app.permissoes);
  const porque = !pronto ? 'Ligue o Shizuku para mudar.' : app.fixo ? 'É parte do celular. Daqui só dá para ver.' : '';
  const podePerm = !porque && poderes.permissoes;
  return (
    <>
      <Sheet visivel={!confirma} onFechar={aoFechar} titulo={app.nome}>
        <View style={{ gap: tokens.spacing.md, paddingBottom: 8 }}>
          {porque ? <Text variant="caption">{porque}</Text> : null}
          {perms.length ? (
            <View>
              {perms.map(([nome, sim], i) => podePerm
                ? <ListRow key={nome} titulo={nome} acessorio="switch" ligado={sim} divisor={i > 0} onToggle={(v) => void aoMudar(app, `perm:${nome}`, v)} />
                : <ListRow key={nome} titulo={nome} valor={sim ? 'Liberada' : 'Negada'} divisor={i > 0} />)}
            </View>
          ) : <Text variant="caption">Este app não pede câmera, microfone, lugar nem nada parecido.</Text>}
          {!porque && poderes.fundo ? (
            app.nunca ? <Text variant="caption">Nunca é segurado, para você não perder mensagem nem aula.</Text>
              : <ListRow titulo="Segurar fora da tela" detalhe="Gasta menos. Os avisos dele podem atrasar." acessorio="switch" ligado={app.segurado} onToggle={(v) => void aoMudar(app, 'fundo', v)} divisor />
          ) : null}
          {!porque && poderes.congelar ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title={app.congelado ? 'Descongelar' : 'Congelar'} variant="secondary" style={{ flex: 1 }} onPress={() => { if (app.congelado) void aoMudar(app, 'congelar', false); else setConfirma('congelar'); }} />
              <Button title="Remover" variant="destructive" style={{ flex: 1 }} onPress={() => setConfirma('remover')} />
            </View>
          ) : null}
        </View>
      </Sheet>
      <ConfirmDialog visivel={!!confirma} perigo={confirma === 'remover'} titulo={confirma === 'remover' ? `Remover ${app.nome}?` : `Congelar ${app.nome}?`}
        texto={confirma === 'remover' ? 'O app sai do celular e o que estava guardado nele se apaga. Para voltar, instale de novo.' : 'O app some da lista e não roda até você descongelar aqui. Nada dele se apaga.'}
        confirmar={confirma === 'remover' ? 'Remover' : 'Congelar'} onCancelar={() => setConfirma(null)}
        onConfirmar={() => { const q = confirma!; setConfirma(null); void aoMudar(app, q, true).then((ok) => { if (ok) aoFechar(); }); }} />
    </>
  );
}

const icones = new Map<string, string>();
const IconeDoApp = memo(function IconeDoApp({ pacote }: { pacote: string }) {
  const { palette } = useTheme();
  const [png, setPng] = useState(icones.get(pacote) ?? '');
  useEffect(() => { let vivo = true; if (!icones.has(pacote)) void iconeDoApp(pacote).then((t) => { icones.set(pacote, t); if (vivo) setPng(t); }); return () => { vivo = false; }; }, [pacote]);
  return png ? <Image source={{ uri: `data:image/png;base64,${png}` }} style={styles.icone} /> : <View style={[styles.icone, { backgroundColor: palette.selecao }]} />;
});

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  selo: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  medida: { flex: 1, borderRadius: 16, paddingVertical: 12, alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  feito: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  icone: { width: 36, height: 36, borderRadius: 10 },
});
