import { chavePorPc } from './pcAtivo';
import { AppState, Platform } from 'react-native';
import { agendarIlhasDosLembretes, ilhasDosTimers, pularNaIlha } from './ilha';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { loadPairing, Pairing, resolveActiveEndpoint } from './pairing';
import { callRpc, Entrega, Reminder } from './rpc';
import { registrarEncerramentoPc, type MotivoEncerramento } from './estadoPc';
import { abrirUmaVez, alvoDoRef, tratarEntregaDeAbrir } from './abrirNoCelular';
import { abrirTelaMandada, idDaTelaMandada, telasSalvasMudaram } from './telasMandadas';

/**
 * Notificações LOCAIS do celular — o que chega mesmo sem push pela nuvem (bloco 72).
 *
 * O push pela Expo (`pushNotifications.ts`) exige credenciais FCM no projeto EAS e nunca
 * foi validado. O caminho que funciona sem nada na nuvem é este, em três partes:
 *
 * 1. **A fila do PC.** Rotinas executadas e lembretes disparados ficam em
 *    `notify.pending` até este aparelho confirmar (`notify.ack`). `buscarEntregas()` puxa,
 *    mostra como notificação local e confirma. Roda quando o app volta ao primeiro plano,
 *    a cada 60 s enquanto está aberto, e em segundo plano pelo WorkManager (ver
 *    `tarefaSegundoPlano.ts`) — inexato, no mínimo a cada 15 min.
 *
 * 2. **O WebSocket.** Com o Chat aberto há um WS vivo; o PC manda `{type:"notify"}` na
 *    hora e `stream.ts` chama `receberEntrega()` direto. Sem esperar o próximo ciclo.
 *
 * 3. **Os lembretes espelhados.** `espelharLembretes()` agenda cada lembrete pendente do
 *    PC como notificação local COM HORA. É o que toca com o celular longe do PC, sem
 *    rede nenhuma — o lembrete já está no aparelho. Para não tocar duas vezes quando o
 *    PC também está ao alcance, uma entrega de tipo `lembrete` cujo `ref` está espelhado
 *    é confirmada sem ser mostrada.
 *
 * Nada aqui importa `expo-notifications` no topo do arquivo — ver `pushNotifications.ts`:
 * o módulo derruba o Expo Go na importação. Entra por import dinâmico.
 */

const CHAVE_VISTAS = () => chavePorPc('elysium_entregas_vistas_v1');
const CHAVE_ESPELHADOS = () => chavePorPc('elysium_lembretes_espelhados_v1');
const CHAVE_ATIVAS = 'elysium_notificacoes_ativas_v1';
const MAX_VISTAS = 120;
const CANAL = 'elysium-entregas';
export const CATEGORIA_RESPONDER = 'elysium-responder';
export const ACAO_RESPONDER = 'responder';

/**
 * O pedido que vai à Ely quando a pessoa responde pela notificação: a resposta, com o aviso
 * entre aspas como contexto. null = não era resposta. Pura.
 */
export function pedidoDaResposta(acao: string, texto: string | undefined, titulo: string | null | undefined, corpo: string | null | undefined): string | null {
  const t = texto?.trim();
  if (acao !== ACAO_RESPONDER || !t) return null;
  const aviso = [titulo, corpo].filter((x) => x && x.trim()).join(' — ');
  return aviso ? `${t}\n\n(Respondendo ao aviso: "${aviso.slice(0, 300)}")` : t;
}

function isExpoGo(): boolean {
  return Constants.appOwnership === 'expo';
}

type Notifications = typeof import('expo-notifications');
let moduloPromise: Promise<Notifications | null> | null = null;

async function modulo(): Promise<Notifications | null> {
  if (isExpoGo()) return null;
  if (!moduloPromise) {
    moduloPromise = (async () => {
      const N = await import('expo-notifications');
      N.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
        }),
      });
      if (Platform.OS === 'android') {
        await N.setNotificationChannelAsync(CANAL, {
          name: 'Rotinas e lembretes',
          description: 'O que o ELYSIUM entrega do PC: rotinas executadas e lembretes.',
          importance: N.AndroidImportance.HIGH,
          vibrationPattern: [0, 200, 120, 200],
        });
        // 20/12: os avisos de saúde do PC (disco, memória, conexão) num canal só deles — dá para
        // silenciar no Android sem calar os lembretes.
        await N.setNotificationChannelAsync('saude-pc', {
          name: 'Saúde do PC',
          description: 'Pouco espaço no disco, memória cheia, PC fora do alcance.',
          importance: N.AndroidImportance.DEFAULT,
        });
      }
      // 31/10: "Responder" direto da notificação (padrão do WhatsApp). O texto abre o Chat e
      // vai para a Ely com a notificação como contexto (App.tsx). API em JS, sem APK novo.
      try {
        await N.setNotificationCategoryAsync(CATEGORIA_RESPONDER, [{
          identifier: ACAO_RESPONDER,
          buttonTitle: 'Responder',
          textInput: { submitButtonTitle: 'Enviar', placeholder: 'Fale com a Ely…' },
          options: { opensAppToForeground: true },
        }]);
      } catch { /* sem categorias nesta build: a notificação sai sem o botão */ }
      return N;
    })();
  }
  return moduloPromise;
}

// ── avisos do PC por push (08/10) ────────────────────────────────────────────

function aplicarAvisoDoPc(d: unknown): void {
  const x = d as { category?: string; estadoPc?: string; em?: number } | undefined;
  if (x?.category === 'pc' && typeof x.estadoPc === 'string') registrarEncerramentoPc(x.estadoPc as MotivoEncerramento, Number(x.em) || Date.now());
}

/** O push "ELYSIUM fechado / PC desligando" que já está na gaveta (chegou com o app fechado). */
async function lerAvisosDoPc(): Promise<void> {
  const N = await modulo();
  if (!N) return;
  try { for (const n of await N.getPresentedNotificationsAsync()) aplicarAvisoDoPc(n.request.content.data); } catch { /* sem permissão */ }
}

/** Liga a escuta dos avisos do PC: o que chegar com o app aberto e o que já estiver na gaveta. */
export function ouvirAvisosDoPc(): () => void {
  let sub: { remove(): void } | undefined;
  let parado = false;
  modulo().then(N => {
    if (N && !parado) sub = N.addNotificationReceivedListener(n => {
      aplicarAvisoDoPc(n.request.content.data);
      // 23/11: o push de abrir chegou com o app na frente — abre na hora.
      const ref = (n.request.content.data as { ref?: unknown } | null)?.ref;
      const alvo = alvoDoRef(ref);
      if (alvo && AppState.currentState === 'active') abrirUmaVez(String(ref), alvo);
    });
  }).catch(() => {});
  lerAvisosDoPc();
  const app = AppState.addEventListener('change', s => { if (s === 'active') lerAvisosDoPc(); });
  return () => { parado = true; sub?.remove(); app.remove(); };
}

/** Pede a permissão uma vez. Devolve false no Expo Go ou se o usuário negou. */
export async function pedirPermissao(): Promise<boolean> {
  const N = await modulo();
  if (!N) return false;
  const atual = await N.getPermissionsAsync();
  if (atual.granted) return true;
  return (await N.requestPermissionsAsync()).granted;
}

export async function notificacoesAtivas(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(CHAVE_ATIVAS)) !== '0'; } catch { return true; }
}

export async function definirNotificacoesAtivas(v: boolean): Promise<void> {
  try { await AsyncStorage.setItem(CHAVE_ATIVAS, v ? '1' : '0'); } catch { /* segue */ }
}

async function lerLista(chave: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(chave);
    const lista = raw ? JSON.parse(raw) : [];
    return Array.isArray(lista) ? lista.map(String) : [];
  } catch { return []; }
}

async function gravarLista(chave: string, lista: string[]): Promise<void> {
  try { await AsyncStorage.setItem(chave, JSON.stringify(lista)); } catch { /* segue */ }
}

/** Mostra uma entrega agora. Não lança: falha de notificação nunca derruba quem chamou. */
export async function mostrarEntrega(e: Entrega): Promise<void> {
  const N = await modulo();
  if (!N) return;
  try {
    await N.scheduleNotificationAsync({
      content: {
        title: e.tipo === 'lembrete' ? `Lembrete: ${e.titulo}` : e.titulo,
        body: e.corpo,
        data: { tipo: e.tipo, ref: e.ref ?? null, entregaId: e.id },
        sound: 'default',
        categoryIdentifier: CATEGORIA_RESPONDER,
        ...(Platform.OS === 'android' ? { channelId: CANAL } : {}),
      },
      trigger: null,
    });
  } catch (err) {
    console.warn('[notificacoes] falha ao mostrar', err);
  }
  // 08/12: o pulo rápido na Hyper Island (some em ~6 s; a notificação de cima fica na gaveta).
  // O "toque para abrir" de um pedido de abrir já é a própria resposta: não pula.
  if (!e.id.startsWith('abrir-')) {
    const tela = idDaTelaMandada(e.ref);
    pularNaIlha({ id: e.id, titulo: e.tipo === 'lembrete' ? `Lembrete: ${e.titulo}` : e.titulo, corpo: e.corpo, link: tela ? `elysium://tela?id=${encodeURIComponent(tela)}` : null });
  }
}

/**
 * Uma entrega que chegou (pelo WS ou pela fila). Mostra se ainda não foi vista, e devolve
 * se deve ser confirmada ao PC. Lembrete já espelhado no aparelho: confirma sem mostrar.
 */
export async function receberEntrega(e: Entrega, pairing?: Pairing | null): Promise<void> {
  avisarTelaMandada(e);
  const deAbrir = tratarEntregaDeAbrir(e.ref, e.em);
  if (!deAbrir && !(await notificacoesAtivas())) return;
  const vistas = await lerLista(CHAVE_VISTAS());
  if (!vistas.includes(e.id)) {
    const espelhados = e.tipo === 'lembrete' && e.ref ? await lerLista(CHAVE_ESPELHADOS()) : [];
    // 16/12: o lembrete do plano já tocou pelo agendamento do próprio celular — não toca de novo.
    const doPlano = e.ref?.startsWith('plano:') ? await import('./lembretePlano').then(async (m) => m.jaTocouAqui(await m.lembretesAgendados(), e.ref, e.em ?? Date.now())).catch(() => false) : false;
    if (!(e.ref && espelhados.includes(e.ref)) && !doPlano && deAbrir !== 'aberta' && deAbrir !== 'velha') await mostrarEntrega(e);
    vistas.push(e.id);
    await gravarLista(CHAVE_VISTAS(), vistas.slice(-MAX_VISTAS));
  }
  if (pairing) {
    try { await callRpc(pairing, 'notify.ack', { ids: [e.id] }, { timeoutMs: 6000 }); } catch { /* o próximo ciclo confirma */ }
  }
}

/**
 * 12/11: "Mandar pro celular" no PC (ref `tela:<id>`): a lista das Telas salvas relê e, com o app
 * na frente, a tela já abre (quem mandou quer ver). Sem o app na frente, o toque no aviso abre.
 */
function avisarTelaMandada(e: Entrega): void {
  const id = idDaTelaMandada(e.ref);
  if (!id) return;
  telasSalvasMudaram();
  if (AppState.currentState === 'active') abrirTelaMandada(id);
}

/** 23/11: o pedido de abrir respondeu com o app no fundo — vira notificação, e o toque abre. */
export function avisarAbrir(titulo: string, ref: string): void {
  void mostrarEntrega({ id: `abrir-${Date.now()}`, tipo: 'aviso', titulo, corpo: 'Toque para abrir.', em: Date.now(), ref });
}

/** Puxa a fila do PC. Devolve quantas entregas novas mostrou. */
export async function buscarEntregas(pairing: Pairing): Promise<number> {
  if (!(await notificacoesAtivas())) return 0;
  const { entregas } = await callRpc(pairing, 'notify.pending', {}, { timeoutMs: 8000 });
  if (!entregas.length) return 0;
  const vistas = await lerLista(CHAVE_VISTAS());
  const espelhados = await lerLista(CHAVE_ESPELHADOS());
  let novas = 0;
  for (const e of entregas) {
    if (vistas.includes(e.id)) continue;
    avisarTelaMandada(e);
    const deAbrir = tratarEntregaDeAbrir(e.ref, e.em);
    const jaNoAparelho = (e.tipo === 'lembrete' && e.ref && espelhados.includes(e.ref)) || deAbrir === 'aberta' || deAbrir === 'velha';
    if (!jaNoAparelho) { await mostrarEntrega(e); novas++; }
    vistas.push(e.id);
  }
  await gravarLista(CHAVE_VISTAS(), vistas.slice(-MAX_VISTAS));
  try { await callRpc(pairing, 'notify.ack', { ids: entregas.map(e => e.id) }, { timeoutMs: 6000 }); } catch { /* fica na fila, as vistas seguram a duplicata */ }
  return novas;
}

/**
 * Espelha os lembretes pendentes do PC como notificações locais com hora. Cancela os que
 * sumiram (cancelados ou já disparados). Só os `once` com hora futura: um `weekly` é
 * reagendado pelo PC a cada disparo e cairia aqui na próxima sincronização.
 */
export async function espelharLembretes(pairing: Pairing): Promise<void> {
  if (!(await notificacoesAtivas())) return;
  const N = await modulo();
  if (!N) return;
  const { reminders } = await callRpc(pairing, 'reminders.list', {}, { timeoutMs: 8000 });
  const agora = Date.now();
  const alvo = (reminders as Reminder[]).filter(r => !r.firedAt && r.dueAt > agora + 15_000);
  // 07/12: o lembrete chegando aparece na Hyper Island 10 min antes, contando.
  agendarIlhasDosLembretes(alvo.map(r => ({ id: r.id, text: r.text, dueAt: r.dueAt })), agora);
  const antes = await lerLista(CHAVE_ESPELHADOS());
  const querendo = new Set(alvo.map(r => r.id));

  for (const id of antes) {
    if (!querendo.has(id)) { try { await N.cancelScheduledNotificationAsync(`lembrete-${id}`); } catch { /* já foi */ } }
  }
  for (const r of alvo) {
    if (antes.includes(r.id)) continue;
    try {
      await N.scheduleNotificationAsync({
        identifier: `lembrete-${r.id}`,
        content: {
          title: 'Lembrete',
          body: r.text,
          data: { tipo: 'lembrete', ref: r.id },
          sound: 'default',
          categoryIdentifier: CATEGORIA_RESPONDER,
          ...(Platform.OS === 'android' ? { channelId: CANAL } : {}),
        },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: new Date(r.dueAt) },
      });
    } catch (err) {
      console.warn('[notificacoes] falha ao espelhar lembrete', err);
    }
  }
  await gravarLista(CHAVE_ESPELHADOS(), alvo.map(r => r.id));
}

/** O ciclo completo, tolerante a falha. Usado pelo primeiro plano e pelo segundo plano. */
export async function sincronizarNotificacoes(pairing?: Pairing | null): Promise<{ novas: number }> {
  const salvo = pairing ?? (await loadPairing());
  if (!salvo) return { novas: 0 };
  // Fora do app ninguém sondou: acha o caminho que responde agora (casa, túnel ou ponte).
  const p = pairing ? salvo : (await resolveActiveEndpoint(salvo).catch(() => null)) ?? salvo;
  let novas = 0;
  try { novas = await buscarEntregas(p); } catch (err) { console.log('[notificacoes] fila indisponível', (err as Error).message); }
  try { await espelharLembretes(p); } catch (err) { console.log('[notificacoes] lembretes indisponíveis', (err as Error).message); }
  // 07/12: os timers vivos do PC na Hyper Island (contagem regressiva, com Cancelar).
  try {
    const { timers, agora: agoraPc } = await callRpc(p, 'timers.list', {}, { timeoutMs: 8000 });
    ilhasDosTimers(timers, typeof agoraPc === 'number' ? agoraPc - Date.now() : 0);
  } catch { /* PC sem timers */ }
  return { novas };
}

/**
 * Primeiro plano: sincroniza ao voltar para o app e a cada 60 s enquanto ele está visível.
 * Devolve a função de desligar.
 */
export function ligarSincronizacaoEmPrimeiroPlano(pairing: Pairing): () => void {
  let timer: ReturnType<typeof setInterval> | null = null;
  const rodar = () => { sincronizarNotificacoes(pairing).catch(() => {}); };
  const ligar = () => { if (!timer) { rodar(); timer = setInterval(rodar, 60_000); } };
  const desligar = () => { if (timer) { clearInterval(timer); timer = null; } };
  const sub = AppState.addEventListener('change', s => { if (s === 'active') ligar(); else desligar(); });
  if (AppState.currentState === 'active') ligar();
  return () => { desligar(); sub.remove(); };
}

