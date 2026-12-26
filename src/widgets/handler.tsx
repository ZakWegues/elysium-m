import React from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FlexWidget, registerWidgetTaskHandler, requestWidgetUpdate, TextWidget, type ColorProp, type WidgetInfo, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { loadPairing, Pairing, resolveActiveEndpoint } from '../lib/pairing';
import { callRpc } from '../lib/rpc';
import { copiaDoHoje, mudancasNaFila, mudarHoje, type MetodoFila } from '../lib/hojeOffline';
import { climaDoAparelho, lerClima } from '../lib/clima';
import { vestirMusica } from '../lib/ilha';
import { paletaDosWidgets } from './tema';
import { corComAlfa, tamanhoDoWidget, type Tamanho } from './medidas';
import {
  ClimaWidget, DadosPc, HojeWidget,
  WidgetClima, WidgetEly, WidgetHoje, WidgetPc,
} from './widgets';
import { atrasada, quandoTarefa } from '../lib/tarefasUi';
import { chaveDoWidget } from '../lib/chaveWidget';
import { chaveDosDados, desenharGuardadoAntes, linhaDeDiagnostico } from './guardado';
import { erroCurto } from '../lib/telaDiag';

/**
 * O handler dos widgets (bloco 73; reformulado em 14/11: 8 widgets que mudam com o tamanho). Roda
 * em segundo plano, sem UI, sempre que o Android pede (adicionar, atualizar a cada 30 min,
 * redimensionar) e a cada clique que não seja `OPEN_URI`. Registrado no `index.ts`.
 *
 * Os nomes ficaram os antigos onde o widget continua (Esfera = Ely, Estado = PC, Foco = Tempo):
 * quem já tinha esses na tela inicial não perde nada.
 */

/**
 * Fora do app ninguém sondou: o caminho que responde agora (casa, túnel ou ponte). 02/12: no
 * máximo 3 s de sondagem — passou disso, vai o pareamento salvo (o widget tem 30 s no total).
 */
async function pcQueResponde(): Promise<Pairing | null> {
  const p = await loadPairing();
  if (!p) return null;
  const achado = await Promise.race([resolveActiveEndpoint(p).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 3000))]);
  return achado ?? p;
}

export const WIDGET_ELY = 'Esfera';
export const WIDGET_PC = 'Estado';
export const WIDGET_HOJE = 'Hoje';
export const WIDGET_CLIMA = 'Clima';
// 01/12: o de música virou nativo (modules/notificacoes → MusicaWidget.kt), para o nome andar.

/** O tamanho padrão de cada um (o que o Android usa quando não informa a medida). */
const PADRAO: Record<string, Tamanho> = {
  [WIDGET_ELY]: { colunas: 4, linhas: 1 }, [WIDGET_PC]: { colunas: 2, linhas: 1 }, [WIDGET_HOJE]: { colunas: 4, linhas: 2 },
  [WIDGET_CLIMA]: { colunas: 4, linhas: 1 },
};

/** O aviso curto quando algo falha: o que importa, não a mensagem crua do erro. */
function avisoDeErro(err: unknown): string {
  const m = String((err as Error)?.message ?? err ?? '');
  if (/network|timeout|tempo|abort|failed to fetch|econn/i.test(m)) return 'PC desligado';
  if (/401|token/i.test(m)) return 'Pareie de novo no app';
  if (/404|desconhecido|não existe/i.test(m)) return 'Atualize o ELYSIUM do PC';
  return 'Não deu agora — tente no app';
}

function agora(): string {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function tempoLigado(seg: number): string {
  const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60);
  if (seg >= 86400) return `${Math.floor(seg / 86400)} d ${h % 24} h`;
  return h ? `${h} h ${m} min` : `${m} min`;
}

function horaCurta(ts: number): string {
  const d = new Date(ts);
  const hoje = new Date().toDateString() === d.toDateString();
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return hoje ? hora : `${d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')} ${hora}`;
}

// ── leitores: cada um devolve "desligado" em vez de lançar ─────────────────────────────────
async function lerPc(pairing: Pairing | null, t: Tamanho, aviso?: string): Promise<DadosPc> {
  if (!pairing) return { online: false, quando: agora(), aviso };
  try {
    const tel = await callRpc(pairing, 'system.telemetry', {}, { timeoutMs: 6000 }) as Record<string, unknown>;
    const d: DadosPc = {
      online: true, aviso, quando: agora(),
      cpu: Math.round(Number(tel.cpu_pct ?? 0)), ram: Math.round(Number(tel.ram_pct ?? 0)),
      uptime: typeof tel.uptime_sec === 'number' && tel.uptime_sec > 0 ? tempoLigado(tel.uptime_sec) : undefined,
    };
    // A saúde só cabe no tamanho grande (e custa uma leitura a mais).
    if (t.colunas >= 4 && t.linhas >= 2) {
      try {
        const { itens } = await callRpc(pairing, 'system.saude', {}, { timeoutMs: 12000 });
        const ruins = itens.filter((i) => i.nivel !== 'ok');
        const pior = ruins.find((i) => i.nivel === 'erro') ?? ruins[0];
        d.ruins = ruins.length;
        d.pior = pior ? pior.titulo : undefined;
      } catch { /* sem saúde, o resto vale */ }
    }
    return d;
  } catch {
    return { online: false, quando: agora(), aviso };
  }
}

async function climaDoWidget(pairing: Pairing | null): Promise<ClimaWidget> {
  try {
    // 22/12: PC fechado ou sem internet não apaga o widget: consulta direta e, por fim, a última leitura.
    const cl = await lerClima(pairing).catch(climaDoAparelho);
    if (!cl) return { online: false, quando: agora() };
    return { online: true, cidade: cl.cidade, temperatura: cl.temperatura, descricao: cl.descricao, icone: cl.icone, max: cl.max, min: cl.min, horas: cl.horas, nascer: cl.nascer, porDoSol: cl.porDoSol, quando: agora() };
  } catch {
    return { online: false, quando: agora() };
  }
}

async function lerHoje(pairing: Pairing | null, aviso?: string): Promise<HojeWidget> {
  const vazio: HojeWidget = { online: false, quando: agora(), tarefas: [], totalTarefas: 0, habitos: [], aviso };
  if (!pairing) return vazio;
  try {
    // 02/12: o painel e os planos juntos (antes eram em fila e o widget estourava o tempo).
    const [p, { planos }] = await Promise.all([
      callRpc(pairing, 'hoje.painel', {}, { timeoutMs: 10000 }),
      callRpc(pairing, 'planos.listar', {}, { timeoutMs: 8000 }).catch(() => ({ planos: [] as Awaited<ReturnType<typeof callRpc<'planos.listar'>>>['planos'] })),
    ]);
    // PC antigo não manda as tarefas no painel: pede à parte.
    const tarefas = p.tarefas ?? (await callRpc(pairing, 'tarefas.list', { filtro: 'abertas' }, { timeoutMs: 8000 }).catch(() => ({ tarefas: [] }))).tarefas;
    const abertas = tarefas.filter((x) => !x.feita);
    const prox = p.lembretes[0] ? `${horaCurta(p.lembretes[0].em)} ${p.lembretes[0].texto}` : p.proximaRotina ? `${horaCurta(p.proximaRotina.em)} rotina ${p.proximaRotina.nome}` : undefined;
    // 01/12: o próximo item do plano (o primeiro com lembrete, senão o mais recente).
    const comProximo = [...planos.filter((x) => x.lembrete), ...planos].find((x) => !x.pendente && x.itens.some((i) => !i.feito));
    const proxItem = comProximo?.itens.find((i) => !i.feito);
    const plano = comProximo && proxItem ? `${comProximo.emoji} ${proxItem.titulo}` : undefined;
    return {
      online: true, aviso, quando: agora(), plano,
      saudacao: p.saudacao, frase: p.frase,
      temp: p.clima ? `${Math.round(p.clima.temperatura)}°` : undefined,
      proximo: prox,
      totalTarefas: abertas.length,
      tarefas: abertas.map((x) => ({ id: x.id, texto: x.texto, atrasada: atrasada(x), quando: x.prazo !== undefined ? quandoTarefa(x.prazo, x.semHora) : undefined })),
      habitos: p.habitos.filter((x) => x.valeHoje).map((x) => ({ id: x.id, nome: x.nome, feito: x.feitoHoje, sequencia: x.sequencia })),
    };
  } catch { return vazio; }
}

// ── cliques ─────────────────────────────────────────────────────────────────────────────
/** Executa o clique (RPC no PC). Devolve a frase curta que o widget mostra, ou undefined. */
async function executarClique(acao: string, dados: Record<string, unknown> | undefined, pairing: Pairing | null): Promise<string | undefined> {
  if (!pairing) return 'Pareie o celular no app';
  const d = dados ?? {};
  try {
    switch (acao) {
      case 'ACAO': {
        switch (String(d.acao ?? '')) {
          case 'lock': await callRpc(pairing, 'power.control', { operation: 'lock' }, { confirmed: true, timeoutMs: 8000 }); return 'Tela bloqueada';
          case 'print': { const r = await callRpc(pairing, 'screen.screenshot', {}, { timeoutMs: 10000 }); return r.message || 'Print tirado'; }
          case 'play': await callRpc(pairing, 'media.control', { operation: 'play' }, { timeoutMs: 8000 }); return 'Play/pause';
          case 'mute': await callRpc(pairing, 'volume.set', { level: 'mute' }, { timeoutMs: 8000 }); return 'Mudo';
          default: return undefined;
        }
      }
      case 'HABITO': {
        if (await pelaFila(pairing, 'habitos.marcar', { id: String(d.id ?? ''), feito: !d.feito })) return GUARDADO;
        const h = copiaDoHoje().painel?.habitos.find((x) => x.id === d.id);
        return !h ? undefined : h.feitoHoje ? `${h.nome}: ${h.sequencia} 🔥` : `${h.nome} desmarcado`;
      }
      case 'TAREFA': return await pelaFila(pairing, 'tarefas.concluir', { id: String(d.id ?? '') }) ? GUARDADO : 'Concluída ✓';
      default: return undefined;
    }
  } catch (err) {
    return avisoDeErro(err);
  }
}

const GUARDADO = 'Guardado, vai para o PC depois';
/** O toque no widget entra na mesma fila do Hoje: sem o PC, não se perde. Devolve se ficou esperando. */
async function pelaFila(pairing: Pairing, metodo: MetodoFila, params: Record<string, unknown>): Promise<boolean> {
  await Promise.race([mudarHoje(pairing, metodo, params), new Promise((r) => setTimeout(r, 9000))]);
  return mudancasNaFila() > 0;
}

/** O widget pronto para desenhar (nome + tamanho + dados frescos do PC). null = nome desconhecido. */
/**
 * 01/12 (o dono: "às vezes o widget fica transparente"): erro ou demora na leitura desenhava um
 * widget VAZIO. Agora: cada leitura tem prazo; se falhar, vale a última que deu certo (guardada); e
 * nunca sai um widget vazio — no pior caso, o cartão "toque para abrir".
 */
const PRAZO_WIDGET_MS = 14_000;
const ultimos = new Map<string, React.JSX.Element>();

type Dados = DadosPc | HojeWidget | ClimaWidget;

/** Os dados frescos de um widget (null = a Ely, que não lê nada). */
async function lerDados(nome: string, t: Tamanho, aviso?: string): Promise<Dados | null> {
  if (nome === WIDGET_ELY) return null;
  const pairing = await pcQueResponde();
  switch (nome) {
    case WIDGET_PC: return lerPc(pairing, t, aviso);
    case WIDGET_HOJE: return lerHoje(pairing, aviso);
    case WIDGET_CLIMA: return climaDoWidget(pairing);
    default: return null;
  }
}

async function desenhar(nome: string, t: Tamanho, dados: Dados | null): Promise<React.JSX.Element | null> {
  const [p, chave] = await Promise.all([paletaDosWidgets(), chaveDoWidget()]);
  switch (nome) {
    case WIDGET_ELY: return <WidgetEly p={p} t={t} chave={chave} />;
    case WIDGET_PC: return dados ? <WidgetPc p={p} t={t} d={dados as DadosPc} chave={chave} /> : null;
    case WIDGET_HOJE: return dados ? <WidgetHoje p={p} t={t} h={dados as HojeWidget} chave={chave} /> : null;
    case WIDGET_CLIMA: return dados ? <WidgetClima p={p} t={t} cl={dados as ClimaWidget} chave={chave} /> : null;
    default: return null;
  }
}

async function lerGuardado(nome: string): Promise<string | null> {
  try { return await AsyncStorage.getItem(chaveDosDados(nome)); } catch { return null; }
}

/**
 * 01/12: cada leitura tem prazo e nunca sai um widget vazio. 02/12: o último desenho bom é guardado
 * como DADOS no aparelho (sobrevive ao processo morrer); sem o fresco, vale o guardado.
 */
async function montarSeguro(info: Pick<WidgetInfo, 'widgetName' | 'width' | 'height'>, aviso?: string, diag?: string[]): Promise<React.JSX.Element> {
  const nome = info.widgetName;
  const chaveCache = `${nome}:${info.width}x${info.height}`;
  const t: Tamanho = PADRAO[nome] ? tamanhoDoWidget(info.width, info.height, PADRAO[nome]) : { colunas: 2, linhas: 1 };
  const t0 = Date.now();
  try {
    const el = await Promise.race([
      (async () => {
        if (!PADRAO[nome]) return null;
        const dados = await lerDados(nome, t, aviso);
        // Só guarda o que veio do PC de verdade (desligado não apaga o último bom).
        if (dados && (dados as { online?: boolean }).online) void AsyncStorage.setItem(chaveDosDados(nome), JSON.stringify({ ...dados, aviso: undefined })).catch(() => {});
        return desenhar(nome, t, dados);
      })(),
      new Promise<null>((r) => setTimeout(() => r(null), PRAZO_WIDGET_MS)),
    ]);
    if (el) { ultimos.set(chaveCache, el); diag?.push(linhaDeDiagnostico(nome, t.colunas, t.linhas, 'fresco', Date.now() - t0)); return el; }
    diag?.push(linhaDeDiagnostico(nome, t.colunas, t.linhas, 'caiu no prazo', Date.now() - t0));
  } catch (e) { diag?.push(`${linhaDeDiagnostico(nome, t.colunas, t.linhas, 'erro')}: ${erroCurto(e)}`); }
  const ultimo = ultimos.get(chaveCache);
  if (ultimo) return ultimo;
  const guardado = await lerGuardado(nome);
  if (desenharGuardadoAntes(nome, guardado)) {
    const el = await desenhar(nome, t, JSON.parse(guardado!) as Dados).catch(() => null);
    if (el) return el;
  }
  const p = await paletaDosWidgets();
  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', backgroundColor: corComAlfa(p.surface, 0.96) as ColorProp, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
      clickAction="OPEN_URI" clickActionData={{ uri: 'elysium://hoje' }}>
      <TextWidget text="ELYSIUM · toque para abrir" style={{ fontSize: 12, color: p.textMuted as ColorProp }} />
    </FlexWidget>
  );
}

/** As linhas do diagnóstico vão para o log do PC (origem "widget"), com prazo curto. */
async function mandarDiagnostico(linhas: string[]): Promise<void> {
  if (!linhas.length) return;
  try {
    const p = await loadPairing();
    if (!p) return;
    await Promise.race([callRpc(p, 'diag.registrar', { origem: 'widget', linhas: linhas.slice(0, 20) }, { timeoutMs: 3000 }), new Promise((r) => setTimeout(r, 3000))]);
  } catch { /* sem PC, sem log */ }
}

// Só no Android (a prévia web do app, usada para comparar as telas com o PC, não tem widget).
if (Platform.OS === 'android') registerWidgetTaskHandler(async (props: WidgetTaskHandlerProps) => {
  const { widgetInfo, widgetAction, renderWidget, clickAction, clickActionData } = props;
  if (widgetAction === 'WIDGET_DELETED') return;
  const diag: string[] = [];
  const nome = widgetInfo.widgetName;
  // 02/12: o desenho guardado vai na hora (o widget nunca fica vazio esperando o PC).
  const t0 = Date.now();
  const guardado = await lerGuardado(nome);
  if (desenharGuardadoAntes(nome, guardado) && PADRAO[nome]) {
    const t = tamanhoDoWidget(widgetInfo.width, widgetInfo.height, PADRAO[nome]);
    const el = await desenhar(nome, t, JSON.parse(guardado!) as Dados).catch(() => null);
    if (el) { renderWidget(el); diag.push(linhaDeDiagnostico(nome, t.colunas, t.linhas, `guardado (${widgetAction})`, Date.now() - t0)); }
  }
  let aviso: string | undefined;
  if (widgetAction === 'WIDGET_CLICK' && clickAction && clickAction !== 'OPEN_URI') {
    aviso = await executarClique(clickAction, clickActionData as Record<string, unknown> | undefined, await pcQueResponde());
  }
  renderWidget(await montarSeguro(widgetInfo, aviso, diag));
  await mandarDiagnostico(diag);
  // O aviso some depois de alguns segundos (redesenha sem ele).
  if (aviso) {
    setTimeout(() => {
      requestWidgetUpdate({ widgetName: widgetInfo.widgetName, renderWidget: async (info) => montarSeguro(info) }).catch(() => {});
    }, 6000);
  }
});

/** Redesenha um tipo de widget com dados frescos (cada instância no seu tamanho). */
async function atualizar(nome: string): Promise<void> {
  try { await requestWidgetUpdate({ widgetName: nome, renderWidget: async (info) => montarSeguro(info) }); }
  catch { /* sem widget na tela, ou lib indisponível (Expo Go) */ }
}

/**
 * Chamado pelo app quando ele tem dados frescos (voltou ao primeiro plano): os widgets não
 * esperam os 30 min do Android.
 */
export async function atualizarWidgetEstado(_pairing?: Pairing | null): Promise<void> {
  for (const nome of [WIDGET_PC, WIDGET_HOJE, WIDGET_CLIMA]) await atualizar(nome);
}

/** 24/12: trocou o design ou o tema dos widgets: esquece o desenho antigo e refaz todos. */
export async function redesenharWidgets(): Promise<void> {
  ultimos.clear();
  // O de música é desenhado no nativo: recebe as cores prontas (vazio = Colorido).
  const p = await paletaDosWidgets();
  vestirMusica(p.liso ? [p.surface, p.text, p.textMuted].map((cor) => corComAlfa(cor, 1).slice(0, 7)) : []);
  await Promise.all([WIDGET_ELY, WIDGET_PC, WIDGET_HOJE, WIDGET_CLIMA].map(atualizar));
}

