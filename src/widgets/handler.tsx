import React from 'react';
import { Platform } from 'react-native';
import { FlexWidget, registerWidgetTaskHandler, requestWidgetUpdate, TextWidget, type ColorProp, type WidgetInfo, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { requireOptionalNativeModule } from 'expo';
import { loadPairing, Pairing, resolveActiveEndpoint } from '../lib/pairing';
import { callRpc } from '../lib/rpc';
import { paletaDosWidgets } from './tema';
import { corComAlfa, tamanhoDoWidget, type Tamanho } from './medidas';
import {
  ClimaWidget, DadosPc, HojeWidget, MusicaWidget,
  WidgetClima, WidgetEly, WidgetHoje, WidgetMusica, WidgetPc,
} from './widgets';
import { atrasada, quandoTarefa } from '../lib/tarefasUi';
import { chaveDoWidget } from '../lib/chaveWidget';

/**
 * O handler dos widgets (bloco 73; reformulado em 14/11: 8 widgets que mudam com o tamanho). Roda
 * em segundo plano, sem UI, sempre que o Android pede (adicionar, atualizar a cada 30 min,
 * redimensionar) e a cada clique que não seja `OPEN_URI`. Registrado no `index.ts`.
 *
 * Os nomes ficaram os antigos onde o widget continua (Esfera = Ely, Estado = PC, Foco = Tempo):
 * quem já tinha esses na tela inicial não perde nada.
 */

/** Fora do app ninguém sondou: o caminho que responde agora (casa, túnel ou ponte). */
async function pcQueResponde(): Promise<Pairing | null> {
  const p = await loadPairing();
  return p && ((await resolveActiveEndpoint(p).catch(() => null)) ?? p);
}

export const WIDGET_ELY = 'Esfera';
export const WIDGET_PC = 'Estado';
export const WIDGET_HOJE = 'Hoje';
export const WIDGET_CLIMA = 'Clima';
export const WIDGET_MUSICA = 'Musica';

/** O tamanho padrão de cada um (o que o Android usa quando não informa a medida). */
const PADRAO: Record<string, Tamanho> = {
  [WIDGET_ELY]: { colunas: 4, linhas: 1 }, [WIDGET_PC]: { colunas: 2, linhas: 1 }, [WIDGET_HOJE]: { colunas: 4, linhas: 2 },
  [WIDGET_CLIMA]: { colunas: 2, linhas: 1 }, [WIDGET_MUSICA]: { colunas: 4, linhas: 1 },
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

async function lerClima(pairing: Pairing | null): Promise<ClimaWidget> {
  if (!pairing) return { online: false, quando: agora() };
  try {
    const cl = await callRpc(pairing, 'weather.now', {}, { timeoutMs: 8000 });
    if (!cl || typeof (cl as { temperatura?: unknown }).temperatura !== 'number') return { online: false, quando: agora() };
    return { online: true, cidade: cl.cidade, temperatura: cl.temperatura, descricao: cl.descricao, icone: cl.icone, max: cl.max, min: cl.min, horas: cl.horas, quando: agora() };
  } catch {
    return { online: false, quando: agora() };
  }
}

/** 01/12: o que toca no celular (modules/notificacoes → Midia.kt; precisa do acesso às notificações). */
type MidiaDoCelular = { titulo: string; artista: string; app: string; tocando: boolean; arte?: string | null; cor?: string | null };
const notifNativo = requireOptionalNativeModule<{ tocandoAgora(): MidiaDoCelular | null; controlarMidia(op: string): boolean }>('Notificacoes');

async function lerMusica(pairing: Pairing | null, aviso?: string): Promise<MusicaWidget> {
  // O celular primeiro (sem rede nenhuma, na hora); nada nele, o PC.
  const cel = (() => { try { return notifNativo?.tocandoAgora() ?? null; } catch { return null; } })();
  if (cel?.titulo) return { online: true, aviso, fonte: 'celular', tocando: cel.tocando, faixa: cel.titulo, artista: cel.artista, app: cel.app, arte: cel.arte ?? undefined, cor: cel.cor ?? undefined };
  if (!pairing) return { online: false, aviso, fonte: 'pc' };
  try {
    const { nowPlaying } = await callRpc(pairing, 'spotify.nowPlaying', {}, { timeoutMs: 8000 });
    const capa = nowPlaying?.albumArt && /^https:/.test(nowPlaying.albumArt) ? nowPlaying.albumArt : undefined;
    return { online: true, aviso, fonte: 'pc', tocando: !!nowPlaying?.isPlaying, faixa: nowPlaying?.track, artista: nowPlaying?.artist, ...(capa ? { arte: capa } : {}) };
  } catch { return { online: false, aviso, fonte: 'pc' }; }
}

async function lerHoje(pairing: Pairing | null, aviso?: string): Promise<HojeWidget> {
  const vazio: HojeWidget = { online: false, quando: agora(), tarefas: [], totalTarefas: 0, habitos: [], aviso };
  if (!pairing) return vazio;
  try {
    const p = await callRpc(pairing, 'hoje.painel', {}, { timeoutMs: 12000 });
    // PC antigo não manda as tarefas no painel: pede à parte.
    const tarefas = p.tarefas ?? (await callRpc(pairing, 'tarefas.list', { filtro: 'abertas' }, { timeoutMs: 10000 }).catch(() => ({ tarefas: [] }))).tarefas;
    const abertas = tarefas.filter((x) => !x.feita);
    const prox = p.lembretes[0] ? `${horaCurta(p.lembretes[0].em)} ${p.lembretes[0].texto}` : p.proximaRotina ? `${horaCurta(p.proximaRotina.em)} rotina ${p.proximaRotina.nome}` : undefined;
    // 01/12: o próximo item do plano (o primeiro com lembrete, senão o mais recente).
    const planos = (await callRpc(pairing, 'planos.listar', {}, { timeoutMs: 8000 }).catch(() => ({ planos: [] }))).planos;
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
      case 'MIDIA':
        // 01/12: a música do celular se controla aqui mesmo, sem o PC.
        if (d.fonte === 'celular') { try { notifNativo?.controlarMidia(String(d.op ?? 'play')); } catch { /* */ } await new Promise((r) => setTimeout(r, 600)); return undefined; }
        await callRpc(pairing, 'media.control', { operation: String(d.op ?? 'play') }, { timeoutMs: 8000 });
        // O Spotify leva um instante para trocar de faixa: lê depois de um respiro.
        await new Promise((r) => setTimeout(r, 900));
        return undefined;
      case 'HABITO': {
        const r = await callRpc(pairing, 'habitos.marcar', { id: String(d.id ?? ''), feito: !d.feito }, { timeoutMs: 8000 });
        return r.habito.feitoHoje ? `${r.habito.nome}: ${r.habito.sequencia} 🔥` : `${r.habito.nome} desmarcado`;
      }
      case 'TAREFA': await callRpc(pairing, 'tarefas.concluir', { id: String(d.id ?? '') }, { timeoutMs: 8000 }); return 'Concluída ✓';
      default: return undefined;
    }
  } catch (err) {
    return avisoDeErro(err);
  }
}

/** O widget pronto para desenhar (nome + tamanho + dados frescos do PC). null = nome desconhecido. */
/**
 * 01/12 (o dono: "às vezes o widget fica transparente"): erro ou demora na leitura desenhava um
 * widget VAZIO. Agora: cada leitura tem prazo; se falhar, vale a última que deu certo (guardada); e
 * nunca sai um widget vazio — no pior caso, o cartão "toque para abrir".
 */
const PRAZO_WIDGET_MS = 14_000;
const ultimos = new Map<string, React.JSX.Element>();
async function montarSeguro(info: Pick<WidgetInfo, 'widgetName' | 'width' | 'height'>, aviso?: string): Promise<React.JSX.Element> {
  const chaveCache = `${info.widgetName}:${info.width}x${info.height}`;
  try {
    const el = await Promise.race([montar(info, aviso), new Promise<null>((r) => setTimeout(() => r(null), PRAZO_WIDGET_MS))]);
    if (el) { ultimos.set(chaveCache, el); return el; }
  } catch { /* cai no último */ }
  const ultimo = ultimos.get(chaveCache);
  if (ultimo) return ultimo;
  const p = await paletaDosWidgets();
  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', backgroundColor: corComAlfa(p.surface, 0.96) as ColorProp, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
      clickAction="OPEN_URI" clickActionData={{ uri: 'elysium://hoje' }}>
      <TextWidget text="ELYSIUM · toque para abrir" style={{ fontSize: 12, color: p.textMuted as ColorProp }} />
    </FlexWidget>
  );
}

async function montar(info: Pick<WidgetInfo, 'widgetName' | 'width' | 'height'>, aviso?: string): Promise<React.JSX.Element | null> {
  const nome = info.widgetName;
  if (!PADRAO[nome]) return null;
  const t = tamanhoDoWidget(info.width, info.height, PADRAO[nome]);
  const [p, chave] = await Promise.all([paletaDosWidgets(), chaveDoWidget()]);
  if (nome === WIDGET_ELY) return <WidgetEly p={p} t={t} chave={chave} />;
  const pairing = await pcQueResponde();
  switch (nome) {
    case WIDGET_PC: return <WidgetPc p={p} t={t} d={await lerPc(pairing, t, aviso)} chave={chave} />;
    case WIDGET_HOJE: return <WidgetHoje p={p} t={t} h={await lerHoje(pairing, aviso)} chave={chave} />;
    case WIDGET_CLIMA: return <WidgetClima p={p} t={t} cl={await lerClima(pairing)} chave={chave} />;
    case WIDGET_MUSICA: return <WidgetMusica p={p} t={t} m={await lerMusica(pairing, aviso)} chave={chave} />;
    default: return null;
  }
}

// Só no Android (a prévia web do app, usada para comparar as telas com o PC, não tem widget).
if (Platform.OS === 'android') registerWidgetTaskHandler(async (props: WidgetTaskHandlerProps) => {
  const { widgetInfo, widgetAction, renderWidget, clickAction, clickActionData } = props;
  if (widgetAction === 'WIDGET_DELETED') return;
  let aviso: string | undefined;
  if (widgetAction === 'WIDGET_CLICK' && clickAction && clickAction !== 'OPEN_URI') {
    aviso = await executarClique(clickAction, clickActionData as Record<string, unknown> | undefined, await pcQueResponde());
  }
  renderWidget(await montarSeguro(widgetInfo, aviso));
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
  for (const nome of [WIDGET_PC, WIDGET_HOJE, WIDGET_CLIMA, WIDGET_MUSICA]) await atualizar(nome);
}

/** A cor do tema mudou no app: os widgets acompanham (a Ely não lê nada do PC). */
export async function atualizarWidgetsEstaticos(): Promise<void> {
  await atualizar(WIDGET_ELY);
}
