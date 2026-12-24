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
 *
 * 08/12 (o dono: "gerar tela, a Ely falar e tudo mais… até notificação normal"): a Ely falando,
 * montando tela, ouvindo, o PC ligando, a Ely trabalhando NO PC e o pulo rápido dos avisos.
 */

export type ModoIlha = 'auto' | 'hyperbridge' | 'simples' | 'desligado';
export const MODOS_DA_ILHA: { id: ModoIlha; rotulo: string; dica: string }[] = [
  { id: 'auto', rotulo: 'Automático', dica: 'A ilha da própria HyperOS e a atualização ao vivo do Android.' },
  { id: 'hyperbridge', rotulo: 'HyperBridge', dica: 'Deixa o HyperBridge montar a ilha (importe o tradutor do ELYSIUM nele).' },
  { id: 'simples', rotulo: 'Só notificação', dica: 'Notificação ao vivo comum, sem ilha.' },
  { id: 'desligado', rotulo: 'Desligado', dica: 'Nada disso.' },
];

export type AssuntoIlha = 'ely' | 'timer' | 'lembrete' | 'arquivo' | 'fala' | 'tela' | 'ouvindo' | 'pc' | 'aviso';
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
  /** 08/12: o toque abre aqui (`elysium://…`); sem ele, o padrão do assunto. */
  link?: string | null;
  /** Some sozinha depois disto (o pulo do aviso, o "pronto"). */
  duracaoMs?: number | null;
  /** O tempo correndo para cima desde aqui (ouvindo, o PC ligando). */
  inicioEm?: number | null;
};

type Nativo = {
  ilhaMostrar(d: Record<string, unknown>): boolean;
  ilhaEncerrar(id: string): void;
  ilhaAgendar(d: Record<string, unknown>, quando: number): void;
  ilhaAgendadas(): string[];
  ilhaDiagnostico(): Record<string, unknown>;
  ilhaModo(modo: string): void;
  guardarChaveDosAtalhos(chave: string): void;
  vestirMusica(cores: string[]): void;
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
  } else if (d.inicioEm) {
    // timerType 1 = contando para cima (o HyperIsland-ToolKit usa `TimerInfo(1, inicio, inicio, inicio)`).
    grande.sameWidthDigitInfo = { timerInfo: { timerType: 1, timerWhen: d.inicioEm, timerTotal: d.inicioEm, timerSystemCurrent: agora } };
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
    // O lembrete chegando e o aviso "pulam" (a ilha abre sozinha por um instante).
    enableFloat: d.assunto === 'lembrete' || d.assunto === 'aviso',
    islandFirstFloat: d.assunto === 'lembrete' || d.assunto === 'aviso',
    timeout: d.assunto === 'aviso' ? 1 : d.assunto === 'ely' || d.assunto === 'fala' || d.assunto === 'ouvindo' || d.assunto === 'pc' ? 10 : 720,
    param_island: { islandProperty: 1, bigIslandArea: grande, smallIslandArea: { picInfo: { type: 1, pic: PIC } } },
    baseInfo: { type: 2, title: d.titulo, content: d.texto },
  };
  if (typeof d.progresso === 'number' && d.progresso >= 0) param.progressInfo = { progress: Math.round(d.progresso), colorProgress: d.cor ?? corAtual };
  if (d.acoes?.length) {
    param.actions = d.acoes.slice(0, 2).map((a) => ({ type: 2, action: `miui.focus.action_${a.chave}`, actionTitle: a.rotulo, actionIntentType: 2 }));
  }
  return JSON.stringify({ param_v2: param });
}

/**
 * 13/12 noite (o dono: "quando está pensando, aparecem 2 ilhas do ELYSIUM"): a Ely pensando, montando
 * tela e falando eram três notificações (ids 'ely', 'tela', 'fala') e apareciam juntas. Agora as três
 * são FONTES de uma ilha só (id 'ely'): mostra a mais importante — falando > tela > pensando — e some
 * quando nenhuma resta. Os botões voltam com a fonte na chave ("fala__pausar") e `useAcaoDaIlha`
 * devolve o id original, então quem trata o botão não muda.
 */
const FONTES_DA_ELY = ['fala', 'tela', 'ely'] as const;
const fontesDaEly = new Map<string, DadosIlha>();
const prazoDaFonte = new Map<string, ReturnType<typeof setTimeout>>();
const SEP = '__';

/** Qual fonte vale agora. Pura. */
export function fonteDaEly(ativas: Iterable<string>): string | null {
  const s = new Set(ativas);
  return FONTES_DA_ELY.find((f) => s.has(f)) ?? null;
}

function mostrarDaEly(): boolean {
  const f = fonteDaEly(fontesDaEly.keys());
  if (!f) { try { nativo?.ilhaEncerrar('ely'); } catch { /* sem ilha */ } return false; }
  const d = fontesDaEly.get(f)!;
  return mostrarNativa({ ...d, id: 'ely', acoes: d.acoes?.map((a) => ({ ...a, chave: `${f}${SEP}${a.chave}` })) });
}

export function mostrarIlha(d: DadosIlha): boolean {
  if ((FONTES_DA_ELY as readonly string[]).includes(d.id)) {
    fontesDaEly.set(d.id, d);
    clearTimeout(prazoDaFonte.get(d.id));
    // "Tela pronta" por 8 s: a fonte sai sozinha e a ilha volta para a próxima (ou some).
    if (d.duracaoMs) prazoDaFonte.set(d.id, setTimeout(() => { fontesDaEly.delete(d.id); mostrarDaEly(); }, d.duracaoMs));
    return mostrarDaEly();
  }
  return mostrarNativa(d);
}

function mostrarNativa(d: DadosIlha): boolean {
  if (!TEM_ILHA || modoAtual === 'desligado') return false;
  try {
    return nativo!.ilhaMostrar({
      ...d, progresso: d.progresso ?? null, fimEm: d.fimEm ?? null, acoes: d.acoes ?? [], cor: d.cor ?? corAtual,
      link: d.link ?? null, duracaoMs: d.duracaoMs ?? null, inicioEm: d.inicioEm ?? null,
      modo: modoAtual, foco: modoAtual === 'auto' ? montarFoco(d) : null,
    });
  } catch { return false; }
}

export function encerrarIlha(id: string): void {
  if (id === 'ely') elyNaIlhaAgora = false;
  if ((FONTES_DA_ELY as readonly string[]).includes(id)) {
    fontesDaEly.delete(id);
    clearTimeout(prazoDaFonte.get(id));
    mostrarDaEly();
    return;
  }
  try { nativo?.ilhaEncerrar(id); } catch { /* sem ilha */ }
}

/** Mostra a ilha em `quando` (o lembrete: 10 min antes), pelo AlarmManager — mesmo com o app fechado. */
export function agendarIlha(d: DadosIlha, quando: number): void {
  if (!TEM_ILHA || modoAtual === 'desligado') return;
  try {
    nativo!.ilhaAgendar({ ...d, progresso: null, fimEm: d.fimEm ?? null, acoes: d.acoes ?? [], cor: d.cor ?? corAtual, link: d.link ?? null, duracaoMs: d.duracaoMs ?? null, inicioEm: null, modo: modoAtual, foco: modoAtual === 'auto' ? montarFoco(d) : null }, quando);
  } catch { /* sem ilha */ }
}

export function ilhasAgendadas(): string[] {
  try { return nativo?.ilhaAgendadas() ?? []; } catch { return []; }
}

export function diagnosticoDaIlha(): Record<string, unknown> {
  try { return { modo: modoAtual, ...(nativo?.ilhaDiagnostico() ?? {}) }; } catch (e) { return { modo: modoAtual, erro: String(e) }; }
}

/** 24/12: o widget de música no design dos widgets. Vazio = Colorido. */
export function vestirMusica(cores: string[]): void {
  try { nativo?.vestirMusica(cores); } catch { /* sem a parte nativa */ }
}
export function guardarChaveDosAtalhos(chave: string): void {
  try { nativo?.guardarChaveDosAtalhos(chave); } catch { /* APK antigo */ }
}

/** Os botões da ilha que o JS trata ("parar" a resposta da Ely). */
export function useAcaoDaIlha(fn: (id: string, chave: string) => void): void {
  const atual = useRef(fn);
  atual.current = fn;
  useEffect(() => {
    const sub = nativo?.addListener?.('onIlhaAcao', (e) => {
      // A ilha única da Ely: a chave traz a fonte ("fala__pausar" → id 'fala', chave 'pausar').
      const i = e.id === 'ely' ? e.chave.indexOf(SEP) : -1;
      if (i > 0) atual.current(e.chave.slice(0, i), e.chave.slice(i + SEP.length));
      else atual.current(e.id, e.chave);
    });
    return () => sub?.remove();
  }, []);
}

// ── a Ely trabalhando: aparece depois de 3 s, some com a resposta ─────────────────────────────

/** O que vira ilha da Ely: só pedido que já passou de 3 s. Pura. */
export function elyNaIlha(inicioMs: number | null, agora: number): boolean {
  return inicioMs !== null && agora - inicioMs >= 3000;
}

/** O texto da ilha da Ely pela etapa do pedido. Pura. 08/12: com a tela sendo montada, diz isso. */
export function textoDaEly(etapa: { fase: string; texto?: string } | null, montandoTela = false): { texto: string; curto: string } {
  if (montandoTela) return { texto: 'Montando a tela…', curto: 'Tela…' };
  if (etapa?.fase === 'trabalhando' && etapa.texto) return { texto: etapa.texto, curto: etapa.texto.split(/\s+/)[0].slice(0, 10) };
  if (etapa?.fase === 'reconectando') return { texto: 'Reconectando ao PC…', curto: 'PC…' };
  return { texto: 'Pensando na sua pergunta…', curto: 'Ely…' };
}

/** A ilha da Ely do próprio pedido está de pé (o PC trabalhando não duplica). */
let elyNaIlhaAgora = false;
export function ilhaDaEly(etapa: { fase: string; texto?: string } | null): void {
  const t = textoDaEly(etapa, telaMontando);
  elyNaIlhaAgora = true;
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

// ── 08/12: a Ely falando ─────────────────────────────────────────────────────────────────────

export type EstadoDaFala = { falando: boolean; pausada: boolean; trecho: string; parte: number; total: number };

/** A ilha da fala pelo estado da voz (`falar.ts`); null = calou. Pura. */
export function dadosDaFala(e: EstadoDaFala): DadosIlha | null {
  if (!e.falando) return null;
  const parte = e.total > 1 ? ` · ${e.parte} de ${e.total}` : '';
  return {
    id: 'fala', assunto: 'fala', titulo: e.pausada ? 'Ely (pausada)' : 'Ely falando', texto: `${e.trecho || '…'}${parte}`.slice(0, 160),
    curto: e.pausada ? 'Pausa' : 'Falando',
    acoes: [e.pausada ? { chave: 'retomar', rotulo: 'Continuar' } : { chave: 'pausar', rotulo: 'Pausar' }, { chave: 'parar', rotulo: 'Parar' }],
  };
}
export function ilhaDaFala(e: EstadoDaFala): void {
  const d = dadosDaFala(e);
  if (d) mostrarIlha(d); else encerrarIlha('fala');
}

// ── a Ely montando tela ─────────────────────────────────────────────────────────────────────

let telaMontando = false;
/** Um frame `ui` do PC: gerando → "Montando a tela…"; pronta → "Tela pronta" por 8 s; falhou → some. */
export function dadosDaTela(f: { gerando?: boolean; programa?: string | null; falhou?: boolean; cancelada?: boolean }): DadosIlha | null {
  if (f.gerando) return { id: 'tela', assunto: 'tela', titulo: 'Ely', texto: 'Montando a tela…', curto: 'Tela…', progresso: -1 };
  if (f.programa) return { id: 'tela', assunto: 'tela', titulo: 'Tela pronta', texto: 'Toque para ver no chat.', curto: 'Pronta', duracaoMs: 8000 };
  return null;
}
export function ilhaDaTela(f: { gerando?: boolean; programa?: string | null; falhou?: boolean; cancelada?: boolean }): void {
  telaMontando = !!f.gerando;
  const d = dadosDaTela(f);
  if (d) mostrarIlha(d); else encerrarIlha('tela');
}

// ── a Ely ouvindo (modo live, pedido por voz) ───────────────────────────────────────────────

export function ilhaDeEscuta(ouvindo: boolean, inicio = Date.now()): void {
  if (!ouvindo) { encerrarIlha('ouvindo'); return; }
  mostrarIlha({ id: 'ouvindo', assunto: 'ouvindo', titulo: 'Ely ouvindo', texto: 'Pode falar…', curto: 'Ouvindo', inicioEm: inicio, acoes: [{ chave: 'cancelar_escuta', rotulo: 'Cancelar' }] });
}

// ── o PC ligando (o "Abrir no PC") ──────────────────────────────────────────────────────────

/**
 * Depois do "acordar": "Ligando o PC…" com o tempo correndo, sondando a cada `cada` ms até `ate`.
 * Respondeu → "PC pronto" por 5 s; não → "O PC não respondeu" por 6 s. Devolve se ligou.
 */
export async function ilhaDoAcordar(sondar: () => Promise<boolean>, cada = 5000, ate = 180_000): Promise<boolean> {
  const inicio = Date.now();
  mostrarIlha({ id: 'acordar', assunto: 'pc', titulo: 'Ligando o PC…', texto: 'O ELYSIUM está abrindo no PC.', curto: 'PC…', inicioEm: inicio, link: 'elysium://pc' });
  while (Date.now() - inicio < ate) {
    await new Promise((r) => setTimeout(r, cada));
    if (await sondar().catch(() => false)) {
      mostrarIlha({ id: 'acordar', assunto: 'pc', titulo: 'PC pronto', texto: 'O ELYSIUM do PC respondeu.', curto: 'Pronto', duracaoMs: 5000, link: 'elysium://pc' });
      return true;
    }
  }
  mostrarIlha({ id: 'acordar', assunto: 'pc', titulo: 'O PC não respondeu', texto: 'Confira se ele está ligado e com internet.', curto: '!', duracaoMs: 6000, link: 'elysium://pc' });
  return false;
}

// ── a Ely trabalhando NO PC (frame `pc.trabalhando`) ───────────────────────────────────────

let inicioDoPc: number | null = null;
/** O que a Ely faz no PC. Com a ilha do próprio pedido de pé, não duplica. null = terminou. */
export function ilhaDoPc(texto: string | null, agora = Date.now()): boolean {
  if (!texto) { if (inicioDoPc !== null) encerrarIlha('pc'); inicioDoPc = null; return false; }
  if (elyNaIlhaAgora) return false;
  inicioDoPc ??= agora;
  return mostrarIlha({ id: 'pc', assunto: 'pc', titulo: 'Ely no PC', texto: texto.slice(0, 80), curto: texto.split(/\s+/)[0].slice(0, 10), inicioEm: inicioDoPc, link: 'elysium://pc' });
}

// ── o pulo rápido dos avisos (a notificação normal fica na gaveta) ─────────────────────────

export function pularNaIlha(e: { id: string; titulo: string; corpo: string; link?: string | null }): void {
  const titulo = e.titulo.trim().slice(0, 40) || 'ELYSIUM';
  mostrarIlha({ id: `aviso:${e.id}`, assunto: 'aviso', titulo, texto: e.corpo.trim().slice(0, 160), curto: titulo.slice(0, 12), duracaoMs: 6500, link: e.link ?? 'elysium://inicio' });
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
  // 08/12: as novas, uma depois da outra (a ilha mostra uma por vez).
  setTimeout(() => pularNaIlha({ id: 'teste', titulo: 'Aviso de teste', corpo: 'Assim chega um aviso do PC.' }), 1500);
  setTimeout(() => mostrarIlha({ ...dadosDaFala({ falando: true, pausada: false, trecho: 'Teste: assim aparece a Ely falando.', parte: 1, total: 1 })!, id: 'teste:fala' }), 3000);
  setTimeout(() => encerrarIlha('teste:fala'), 9000);
  setTimeout(() => mostrarIlha({ ...dadosDaTela({ gerando: true })!, id: 'teste:tela' }), 4500);
  setTimeout(() => mostrarIlha({ ...dadosDaTela({ programa: 'x' })!, id: 'teste:tela' }), 10_000);
  setTimeout(() => mostrarIlha({ id: 'teste:pc', assunto: 'pc', titulo: 'Ligando o PC…', texto: 'Teste: o PC ligando.', curto: 'PC…', inicioEm: Date.now() }), 6000);
  setTimeout(() => encerrarIlha('teste:pc'), 16_000);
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
    // 08/12: as novas.
    base('fala', 'Ely falando', 210, { channel_id: 'elysium_ilha_fala' },
      { mode: 'STANDARD', text_slot: texto, action_slots: [botao(0), botao(1)] }),
    base('tela', 'Telas da Ely', 205, { channel_id: 'elysium_ilha_tela' },
      { mode: 'STANDARD', text_slot: texto }),
    base('ouvindo', 'Ely ouvindo', 260, { channel_id: 'elysium_ilha_ouvindo' },
      { mode: 'STANDARD', text_slot: texto, progress_slot: { type: 'TIMER', timer_start_mode: 'NOTIFICATION_TIMESTAMP', timer_direction: 'COUNT_UP' }, action_slots: [botao(0)] }),
    base('pc', 'PC', 190, { channel_id: 'elysium_ilha_pc' },
      { mode: 'STANDARD', text_slot: texto, progress_slot: { type: 'TIMER', timer_start_mode: 'NOTIFICATION_TIMESTAMP', timer_direction: 'COUNT_UP' } }),
    base('aviso', 'Avisos rápidos', 180, { channel_id: 'elysium_ilha_aviso' },
      { mode: 'STANDARD', text_slot: texto }),
  ];
  return lista.map((t) => ({ nome: `elysium-${t.id.split('.').pop()}.json`, json: JSON.stringify(t, null, 2) }));
}
