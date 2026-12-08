import { useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * 07/12 — a Hyper Island da HyperOS. O dono: "mais integração do ELYSIUM com a Hyper Island, parceira
 * dos outros aplicativos". Quem desenha é o nativo (modules/notificacoes → Ilha.kt): uma notificação
 * viva por assunto — a Ely trabalhando, um timer, um lembrete chegando, um arquivo indo/vindo.
 *
 * Modos (Ajustes → Ely → Hyper Island), para testar no aparelho qual a HyperOS aceita:
 *  - "auto": a ilha nativa da Xiaomi (`miui.focus.param`, montado aqui em `montarFoco`) + a Live
 *    Update do Android 16/17. Sem a liberação da Xiaomi, sai a notificação normal;
 *  - "hyperbridge": sem o JSON da Xiaomi — o HyperBridge monta a ilha pelo tradutor do ELYSIUM;
 *  - "simples": só a notificação viva; "desligado": nada.
 */

export type ModoIlha = 'auto' | 'hyperbridge' | 'simples' | 'desligado';
export const MODOS_DA_ILHA: { id: ModoIlha; rotulo: string; dica: string }[] = [
  { id: 'auto', rotulo: 'Automático', dica: 'A ilha da própria HyperOS e a atualização ao vivo do Android.' },
  { id: 'hyperbridge', rotulo: 'HyperBridge', dica: 'Deixa o HyperBridge montar a ilha (importe o tradutor do ELYSIUM nele).' },
  { id: 'simples', rotulo: 'Só notificação', dica: 'Notificação ao vivo comum, sem ilha.' },
  { id: 'desligado', rotulo: 'Desligado', dica: 'Nada disso.' },
];

export type AssuntoIlha = 'ely' | 'timer' | 'lembrete' | 'arquivo';
export type DadosIlha = {
  id: string;
  assunto: AssuntoIlha;
  titulo: string;
  texto: string;
  /** O texto bem curto da ilha fechada ("3 min", "42%", "Ely…"). */
  curto: string;
  /** 0–100 (arquivo); -1 = sem saber quanto falta. */
  progresso?: number | null;
  /** Fim da contagem regressiva (timer, lembrete), em ms. */
  fimEm?: number | null;
  acoes?: { chave: string; rotulo: string }[];
  /** A cor da Ely (do tema); padrão o dourado. */
  cor?: string;
};

type Nativo = {
  ilhaMostrar(d: Record<string, unknown>): boolean;
  ilhaEncerrar(id: string): void;
  ilhaAgendar(d: Record<string, unknown>, quando: number): void;
  ilhaAgendadas(): string[];
  ilhaDiagnostico(): Record<string, unknown>;
  ilhaModo(modo: string): void;
  guardarChaveDosAtalhos(chave: string): void;
  addListener?(evento: 'onIlhaAcao', fn: (e: { id: string; chave: string }) => void): { remove(): void };
};
/** Sob demanda, como em ponte.ts: sem o módulo (APK antigo, prévia web, testes) é null. */
function carregar(): Nativo | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core') as typeof import('expo-modules-core');
    return requireOptionalNativeModule<Nativo>('Notificacoes');
  } catch {
    return null;
  }
}
const nativo = carregar();
/** Este APK sabe fazer ilha? (APK antigo + OTA nova: não.) */
export const TEM_ILHA = !!nativo && typeof nativo.ilhaMostrar === 'function';

const CHAVE_MODO = 'ilha:modo';
let modoAtual: ModoIlha = 'auto';
let corAtual = '#C9A25B';
try { void AsyncStorage.getItem(CHAVE_MODO).then((m) => { if (m && MODOS_DA_ILHA.some((x) => x.id === m)) modoAtual = m as ModoIlha; }).catch(() => {}); } catch { /* sem armazenamento (testes) */ }

export function modoDaIlha(): ModoIlha { return modoAtual; }
export async function definirModoDaIlha(m: ModoIlha): Promise<void> {
  modoAtual = m;
  try { nativo?.ilhaModo(m); } catch { /* APK antigo */ }
  await AsyncStorage.setItem(CHAVE_MODO, m).catch(() => {});
}
/** A cor da esfera na ilha acompanha o tema. */
export function corDaIlha(cor: string): void { if (/^#[0-9a-f]{6}$/i.test(cor)) corAtual = cor; }

const PIC = 'miui.focus.pic_ely';

/**
 * O JSON da ilha nativa da Xiaomi (`miui.focus.param`, protocolo `param_v2`). Os nomes dos campos são
 * os da HyperOS (conferidos no HyperIsland-ToolKit): ilha grande = ícone + título à esquerda e, à
 * direita, a contagem (`sameWidthDigitInfo.timerInfo`, timerType -1 = regressiva), o progresso
 * (`progressTextInfo`) ou um texto curto; ilha pequena = a esfera. Pura.
 */
export function montarFoco(d: DadosIlha, agora = Date.now()): string {
  const esquerda = { type: 1, picInfo: { type: 1, pic: PIC }, textInfo: { title: d.titulo.slice(0, 24) } };
  const grande: Record<string, unknown> = { imageTextInfoLeft: esquerda };
  if (d.fimEm) {
    grande.sameWidthDigitInfo = { timerInfo: { timerType: -1, timerWhen: d.fimEm, timerTotal: agora, timerSystemCurrent: agora }, showHighlightColor: true };
  } else if (typeof d.progresso === 'number' && d.progresso >= 0) {
    grande.progressTextInfo = { progressInfo: { progress: Math.round(d.progresso), colorReach: d.cor ?? corAtual, colorUnReach: '#33FFFFFF' } };
  } else {
    grande.imageTextInfoRight = { type: 2, textInfo: { title: d.curto.slice(0, 12) } };
  }
  const param: Record<string, unknown> = {
    protocol: 1,
    business: d.assunto,
    updatable: true,
    ticker: `${d.titulo}${d.curto ? ` · ${d.curto}` : ''}`.slice(0, 40),
    enableFloat: d.assunto === 'lembrete',
    islandFirstFloat: d.assunto === 'lembrete',
    timeout: d.assunto === 'ely' ? 10 : 720,
    param_island: { islandProperty: 1, bigIslandArea: grande, smallIslandArea: { picInfo: { type: 1, pic: PIC } } },
    baseInfo: { type: 2, title: d.titulo, content: d.texto },
  };
  if (typeof d.progresso === 'number' && d.progresso >= 0) param.progressInfo = { progress: Math.round(d.progresso), colorProgress: d.cor ?? corAtual };
  if (d.acoes?.length) {
    param.actions = d.acoes.slice(0, 2).map((a) => ({ type: 2, action: `miui.focus.action_${a.chave}`, actionTitle: a.rotulo, actionIntentType: 2 }));
  }
  return JSON.stringify({ param_v2: param });
}

export function mostrarIlha(d: DadosIlha): boolean {
  if (!TEM_ILHA || modoAtual === 'desligado') return false;
  try {
    return nativo!.ilhaMostrar({
      ...d, progresso: d.progresso ?? null, fimEm: d.fimEm ?? null, acoes: d.acoes ?? [], cor: d.cor ?? corAtual,
      modo: modoAtual, foco: modoAtual === 'auto' ? montarFoco(d) : null,
    });
  } catch { return false; }
}

export function encerrarIlha(id: string): void {
  try { nativo?.ilhaEncerrar(id); } catch { /* sem ilha */ }
}

/** Mostra a ilha em `quando` (o lembrete: 10 min antes), pelo AlarmManager — mesmo com o app fechado. */
export function agendarIlha(d: DadosIlha, quando: number): void {
  if (!TEM_ILHA || modoAtual === 'desligado') return;
  try {
    nativo!.ilhaAgendar({ ...d, progresso: null, fimEm: d.fimEm ?? null, acoes: d.acoes ?? [], cor: d.cor ?? corAtual, modo: modoAtual, foco: modoAtual === 'auto' ? montarFoco(d) : null }, quando);
  } catch { /* sem ilha */ }
}

export function ilhasAgendadas(): string[] {
  try { return nativo?.ilhaAgendadas() ?? []; } catch { return []; }
}

export function diagnosticoDaIlha(): Record<string, unknown> {
  try { return { modo: modoAtual, ...(nativo?.ilhaDiagnostico() ?? {}) }; } catch (e) { return { modo: modoAtual, erro: String(e) }; }
}

export function guardarChaveDosAtalhos(chave: string): void {
  try { nativo?.guardarChaveDosAtalhos(chave); } catch { /* APK antigo */ }
}

/** Os botões da ilha que o JS trata ("parar" a resposta da Ely). */
export function useAcaoDaIlha(fn: (id: string, chave: string) => void): void {
  const atual = useRef(fn);
  atual.current = fn;
  useEffect(() => {
    const sub = nativo?.addListener?.('onIlhaAcao', (e) => atual.current(e.id, e.chave));
    return () => sub?.remove();
  }, []);
}

// ── a Ely trabalhando: aparece depois de 3 s, some com a resposta ─────────────────────────────

/** O que vira ilha da Ely: só pedido que já passou de 3 s. Pura. */
export function elyNaIlha(inicioMs: number | null, agora: number): boolean {
  return inicioMs !== null && agora - inicioMs >= 3000;
}

/** O texto da ilha da Ely pela etapa do pedido. Pura. */
export function textoDaEly(etapa: { fase: string; texto?: string } | null): { texto: string; curto: string } {
  if (etapa?.fase === 'trabalhando' && etapa.texto) return { texto: etapa.texto, curto: etapa.texto.split(/\s+/)[0].slice(0, 10) };
  if (etapa?.fase === 'reconectando') return { texto: 'Reconectando ao PC…', curto: 'PC…' };
  return { texto: 'Pensando na sua pergunta…', curto: 'Ely…' };
}

export function ilhaDaEly(etapa: { fase: string; texto?: string } | null): void {
  const t = textoDaEly(etapa);
  mostrarIlha({ id: 'ely', assunto: 'ely', titulo: 'Ely', texto: t.texto, curto: t.curto, acoes: [{ chave: 'parar', rotulo: 'Parar' }] });
}

// ── timers e lembretes ─────────────────────────────────────────────────────────────────────

/** Os timers vivos do PC viram ilhas (contagem regressiva); os que acabaram somem. */
const timersNaIlha = new Set<string>();
export function ilhasDosTimers(timers: { id: string; nome?: string; fimEm: number }[], diferenca = 0, agora = Date.now()): void {
  const vivos = timers.filter((t) => t.fimEm - diferenca > agora);
  // Cancelado no PC (ou acabou): sai da ilha na próxima leitura.
  const ids = new Set(vivos.map((t) => `timer:${t.id}`));
  for (const id of [...timersNaIlha]) if (!ids.has(id)) { encerrarIlha(id); timersNaIlha.delete(id); }
  ids.forEach((id) => timersNaIlha.add(id));
  for (const t of vivos) {
    const fim = t.fimEm - diferenca;
    mostrarIlha({
      id: `timer:${t.id}`, assunto: 'timer', titulo: t.nome?.trim() || 'Timer', texto: `Termina às ${new Date(fim).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
      curto: `${Math.max(1, Math.round((fim - agora) / 60_000))} min`, fimEm: fim, acoes: [{ chave: 'cancelar', rotulo: 'Cancelar' }],
    });
  }
}

/** Os lembretes das próximas 24 h: a ilha aparece 10 min antes, contando. */
export function agendarIlhasDosLembretes(lembretes: { id: string; text: string; dueAt: number }[], agora = Date.now()): void {
  const alvo = lembretes.filter((r) => r.dueAt > agora && r.dueAt - agora < 24 * 3600_000);
  const querendo = new Set(alvo.map((r) => `lembrete:${r.id}`));
  for (const id of ilhasAgendadas()) if (id.startsWith('lembrete:') && !querendo.has(id)) encerrarIlha(id);
  for (const r of alvo) {
    agendarIlha({
      id: `lembrete:${r.id}`, assunto: 'lembrete', titulo: 'Lembrete', texto: r.text.slice(0, 120), curto: '10 min', fimEm: r.dueAt,
      acoes: [{ chave: 'pronto', rotulo: 'Pronto' }, { chave: 'adiar', rotulo: 'Adiar 10 min' }],
    }, r.dueAt - 10 * 60_000);
  }
}

// ── arquivos ───────────────────────────────────────────────────────────────────────────────

/** Um envio/recebimento com progresso: a ilha anda de 1 em 1 s no máximo e some 4 s depois de pronto. */
export function ilhaDeArquivo(nome: string, sentido: 'baixando' | 'enviando'): { progresso(f: number): void; fim(ok: boolean): void } {
  const id = `arquivo:${Date.now()}`;
  let ultimo = 0;
  const titulo = sentido === 'baixando' ? 'Recebendo do PC' : 'Mandando para o PC';
  return {
    progresso(f) {
      const agora = Date.now();
      if (agora - ultimo < 1000 && f < 1) return;
      ultimo = agora;
      const p = Math.round(Math.max(0, Math.min(1, f)) * 100);
      mostrarIlha({ id, assunto: 'arquivo', titulo, texto: nome, curto: `${p}%`, progresso: p });
    },
    fim(ok) {
      mostrarIlha({ id, assunto: 'arquivo', titulo: ok ? 'Pronto' : 'Não deu', texto: nome, curto: ok ? '100%' : '!', progresso: ok ? 100 : -1 });
      setTimeout(() => encerrarIlha(id), 4000);
    },
  };
}

// ── o teste (Ajustes) ──────────────────────────────────────────────────────────────────────

/** Dispara as três de exemplo: a Ely 8 s, um timer de 1 min e um arquivo de 10 s. */
export function testarIlha(): void {
  mostrarIlha({ id: 'teste:ely', assunto: 'ely', titulo: 'Ely', texto: 'Teste: pesquisando…', curto: 'Ely…', acoes: [{ chave: 'parar', rotulo: 'Parar' }] });
  setTimeout(() => encerrarIlha('teste:ely'), 8000);
  ilhasDosTimers([{ id: 'teste', nome: 'Timer de teste', fimEm: Date.now() + 60_000 }]);
  const a = ilhaDeArquivo('teste.pdf', 'baixando');
  let f = 0;
  const t = setInterval(() => { f += 0.1; if (f >= 1) { clearInterval(t); a.fim(true); } else a.progresso(f); }, 1000);
}

// ── o tradutor do HyperBridge ──────────────────────────────────────────────────────────────

/**
 * Os tradutores do ELYSIUM para importar no HyperBridge (Design → Tradutores → Importar), um por
 * assunto, pelo canal da notificação. Formato da especificação de hyper-bridge.app (CustomTranslator).
 */
export function tradutoresHyperBridge(pacote = 'com.zak.elysium.m'): { nome: string; json: string }[] {
  const base = (id: string, nome: string, prioridade: number, condicoes: Record<string, unknown>, apresentacao: Record<string, unknown>) => ({
    id: `${pacote}.${id}`,
    meta: { name: `ELYSIUM — ${nome}`, author: 'ELYSIUM', version: 1, description: `Ilha do ELYSIUM: ${nome.toLowerCase()}.` },
    target_scope: 'SPECIFIC_APPS', target_packages: [pacote], priority: prioridade, is_enabled: true,
    conditions: condicoes, presentation: apresentacao,
  });
  const texto = { title_template: '{notif.title}', subtitle_template: '{notif.text}' };
  const botao = (i: number) => ({ slot_position: i, is_visible: true, source: 'NOTIFICATION_ACTION', action_matcher: { match_by: 'INDEX', action_index: i }, display_mode: 'TEXT_ONLY' });
  const lista = [
    base('arquivo', 'Arquivos', 300, { channel_id: 'elysium_ilha_arquivo', has_progress: true },
      { mode: 'TEMPLATE', template_id: 'tpl_file_transfer', text_slot: texto, progress_slot: { type: 'PROGRESS_BAR', progress_source: 'AUTO_DETECT', show_percentage: true } }),
    base('timer', 'Timers', 250, { channel_id: 'elysium_ilha_timer' },
      { mode: 'STANDARD', text_slot: texto, progress_slot: { type: 'TIMER', timer_start_mode: 'NOTIFICATION_TIMESTAMP', timer_direction: 'COUNT_DOWN' }, action_slots: [botao(0)] }),
    base('lembrete', 'Lembretes', 240, { channel_id: 'elysium_ilha_lembrete' },
      { mode: 'STANDARD', text_slot: texto, progress_slot: { type: 'TIMER', timer_start_mode: 'NOTIFICATION_TIMESTAMP', timer_direction: 'COUNT_DOWN' }, action_slots: [botao(0), botao(1)] }),
    base('ely', 'Ely trabalhando', 200, { channel_id: 'elysium_ilha_ely' },
      { mode: 'STANDARD', text_slot: texto, action_slots: [botao(0)] }),
  ];
  return lista.map((t) => ({ nome: `elysium-${t.id.split('.').pop()}.json`, json: JSON.stringify(t, null, 2) }));
}
