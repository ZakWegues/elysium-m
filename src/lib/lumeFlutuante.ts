import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import type { Pairing } from './pairing';
import { enderecosDe } from './notificacoesLidas';
import type { PeleDoLume } from './lumeRegras';

/**
 * O Lume por cima dos outros apps (24/12; antes, a Ely flutuante de 01/12). Quem desenha e conversa
 * com o PC é o nativo (modules/lume). Aqui: ligar/desligar, a permissão "exibir sobre outros apps" e
 * a configuração (endereços do PC, o token deste aparelho e as cores do design).
 */
type Nativo = {
  temPermissao(): boolean;
  pedirPermissao(): boolean;
  configurar(enderecos: string[], token: string, cores: Record<string, string>): void;
  ligar(): boolean;
  desligar(): boolean;
  estado(): { ligada: boolean; ativa: boolean; permissao: boolean };
  // A partir do APK 2.37.0: nos apps do celular.
  temAcesso?(): boolean;
  pedirAcesso?(): boolean;
  abrirInfoDoApp?(): boolean;
  onde?(): boolean;
  mudarOnde?(celular: boolean): void;
  noCelular?(pedido: string): Promise<string>;
  // A partir do 3.0.2: o olho da conversa ao vivo e as chaves na hora.
  olhar?(fechar: boolean, bloqueados: string[]): Promise<string>;
  shizuku?(): string;
  pedirShizuku?(): void;
  // A partir do 3.1.0: bateria, calor e permissões pelo Shizuku.
  painel?(): Promise<string>;
  gastos?(): Promise<string>;
  arrumar?(): Promise<string>;
  cuidar?(pedido: string): Promise<string>;
  desfazerCuidado?(id: string): Promise<string>;
  appsDoPainel?(): Promise<string>;
  mudarApp?(pacote: string, oque: string, sim: boolean): Promise<string>;
  iconeDoApp?(pacote: string): Promise<string>;
  instalarSozinho?(caminho: string): Promise<boolean>;
  poder?(qual: string, sim: boolean): void;
  limparCuidado?(): void;
  // A partir do 3.1.1.
  ehCuidado?(pedido: string): boolean;
  mutar?(sim: boolean): void;
  // A partir do 3.2.0: testar o Shizuku e virar as chaves daqui, sem PC.
  testarShizuku?(): Promise<string>;
  reabrir?(): void;
  ehChave?(pedido: string): boolean;
  virarChaves?(pedido: string): Promise<string>;
  // A partir do APK 2.38.0: a bolota do canto pede e o app faz; abrir app pelo nome do ícone.
  tomarPedido?(): string;
  aoVivo?(estado: string, quem: string, texto: string): void;
  abrirApp?(nome: string, pacotes: string[]): Promise<string>;
  addListener?(ev: 'pedido', f: (e: { tipo: string; texto: string }) => void): { remove(): void };
};
const nativo = requireOptionalNativeModule<Nativo>('Lume');
/** Este aparelho tem a parte nativa? (Na prévia web, não.) */
export const TEM_LUME_FORA = !!nativo;

/** O Lume nos apps do celular: `existe` = este APK tem a parte nativa; `ligado` = o dono deu a permissão. */
export type AcessoDoLume = { existe: boolean; ligado: boolean; noCelular: boolean };
export function lerAcesso(): AcessoDoLume {
  try { return { existe: !!nativo?.noCelular, ligado: !!nativo?.temAcesso?.(), noCelular: !!nativo?.onde?.() }; } catch { return { existe: false, ligado: false, noCelular: false }; }
}
export const pedirAcesso = (): void => { try { nativo?.pedirAcesso?.(); } catch { /* sem a tela */ } };
export const abrirInfoDoApp = (): void => { try { nativo?.abrirInfoDoApp?.(); } catch { /* sem a tela */ } };
export const mudarOnde = (celular: boolean): void => { try { nativo?.mudarOnde?.(celular); } catch { /* sem a parte nativa */ } };
/** Começa uma tarefa nos apps daqui: "ok", "conversa" (não é coisa de tela) ou o que deu errado. */
export const pedirNoCelular = (pedido: string): Promise<string> => nativo?.noCelular?.(pedido) ?? Promise.resolve('Este app precisa ser atualizado para mexer nos apps do celular.');

/** A tela deste celular para a conversa ao vivo. "" = nada novo, "bloqueada", "fechou" ou a imagem. */
export const olharAqui = (fechar: boolean, bloqueados: string[] = []): Promise<string> => nativo?.olhar?.(fechar, bloqueados) ?? Promise.resolve('fechou');
/** O Shizuku vira as chaves do Android na hora: "sem", "parado", "pedir", "pronto"; "" = este APK não sabe. */
export const lerShizuku = (): string => { try { return nativo?.shizuku?.() ?? ''; } catch { return ''; } };
/** O oficial parou em 2025 e falha a partir do Android 17; o Shizuku-Next continua o projeto. */
export const SITE_DO_SHIZUKU = Platform.OS === 'android' && Number(Platform.Version) >= 37 ? 'https://github.com/rushiranpise/Shizuku-Next/releases/latest' : 'https://shizuku.rikka.app/download/';
export const pedirShizuku = (): void => { try { nativo?.pedirShizuku?.(); } catch { /* sem ele */ } };

/** O painel do Shizuku (01/01): o que ele pode, o que fez e cada app com as permissões. */
export type Poder = 'fundo' | 'permissoes' | 'congelar' | 'atualizar' | 'avisar';
export type FeitoNoCelular = { id: string; em: number; texto: string; voltas: string[]; desfeito?: boolean };
export type PainelDoShizuku = {
  estado: string; /** do app Shizuku */ versao?: string; /** o oficial, que falha no Android 17 */ velho?: boolean; poderes: Record<Poder, boolean>; historico: FeitoNoCelular[]; segurados: number; congelados: number; vigia: boolean;
  saude: { nivel: number; graus: number; carregando: boolean; economia: boolean };
};
export type GastoDoApp = { pacote: string; nome: string; bateria: number; processador: number };
export type AppDoPainel = { pacote: string; nome: string; fixo: boolean; nunca: boolean; segurado: boolean; congelado: boolean; permissoes: Record<string, boolean> };
export const TEM_PAINEL_SHIZUKU = !!nativo?.painel;
const lerJson = async <T,>(p: Promise<string> | undefined, senao: T): Promise<T> => { try { const t = await p; return t ? (JSON.parse(t) as T) : senao; } catch { return senao; } };
export const lerPainel = () => lerJson<PainelDoShizuku | null>(nativo?.painel?.(), null);
export const lerGastos = () => lerJson<GastoDoApp[]>(nativo?.gastos?.(), []);
export const lerAppsDoPainel = () => lerJson<AppDoPainel[]>(nativo?.appsDoPainel?.(), []);
export const iconeDoApp = (pacote: string): Promise<string> => nativo?.iconeDoApp?.(pacote).catch(() => '') ?? Promise.resolve('');
export const arrumarCelular = (): Promise<string> => nativo?.arrumar?.() ?? Promise.resolve('Este app precisa ser atualizado para cuidar do celular.');
export const desfazerCuidado = (id: string): Promise<string> => nativo?.desfazerCuidado?.(id) ?? Promise.resolve('');
/** "" = deu certo; senão, o motivo. */
export const mudarAppDoPainel = (pacote: string, oque: string, sim: boolean): Promise<string> => nativo?.mudarApp?.(pacote, oque, sim) ?? Promise.resolve('Este app precisa ser atualizado.');
export const mudarPoder = (qual: Poder, sim: boolean): void => { try { nativo?.poder?.(qual, sim); } catch { /* sem a parte nativa */ } };
export const limparCuidado = (): void => { try { nativo?.limparCuidado?.(); } catch { /* sem a parte nativa */ } };
/** "Minha bateria tá acabando", "tá esquentando": faz aqui mesmo e conta. "" = o pedido é outra coisa. */
export const cuidarDoCelular = async (pedido: string): Promise<string> => { try { return (await nativo?.cuidar?.(pedido)) ?? ''; } catch { return ''; } };
/** O pedido é de arrumar este celular (bateria, calor, som baixo)? Só reconhece, não faz. */
export const ehCuidado = (pedido: string): boolean => { try { return nativo?.ehCuidado?.(pedido) ?? false; } catch { return false; } };
/** "Liga o Wi-Fi do celular", "acende a lanterna": só reconhece. Quem faz é `virarChaves`, aqui mesmo, e conta. */
export const ehChave = (pedido: string): boolean => { try { return nativo?.ehChave?.(pedido) ?? false; } catch { return false; } };
export const virarChaves = async (pedido: string): Promise<string> => { try { return (await nativo?.virarChaves?.(pedido)) ?? ''; } catch { return ''; } };
/** Cada passo do teste do Shizuku. Nada muda no celular. null = este APK não tem. */
export type PassoDoTeste = { nome: string; certo: boolean; texto: string };
export const TEM_TESTE_SHIZUKU = !!nativo?.testarShizuku;
export const testarShizuku = () => lerJson<PassoDoTeste[]>(nativo?.testarShizuku?.(), []);
/** Fecha o app por completo e abre de novo: o Shizuku só fala com quem abriu depois dele. */
export const reabrirApp = (): void => { try { nativo?.reabrir?.(); } catch { /* sem a parte nativa */ } };
/** A Ely no mudo também vale na bolota, que fala por conta própria. */
export const mutarBolota = (sim: boolean): void => { try { nativo?.mutar?.(sim); } catch { /* sem a parte nativa */ } };
/** Instala a versão nova sem a tela do Android. false = não deu, e o caminho é o instalador de sempre. */
export const instalarSozinho = async (caminho: string): Promise<boolean> => { try { return (await nativo?.instalarSozinho?.(caminho)) ?? false; } catch { return false; } };

/** O pedido que abriu o app pela bolota ("aovivo", "tela") ou "". Lido uma vez só. */
export const tomarPedidoDaBolota = (): string => { try { return nativo?.tomarPedido?.() ?? ''; } catch { return ''; } };
export function ouvirABolota(f: (tipo: string, texto: string) => void): () => void {
  try { const s = nativo?.tomarPedido && nativo.addListener?.('pedido', (e) => f(e.tipo, e.texto)); return () => { if (s) s.remove(); }; } catch { return () => {}; }
}
/** A bolota mostra a mesma conversa ao vivo do app. */
export const espelharAoVivo = (estado: string, quem = '', texto = ''): void => { try { nativo?.aoVivo?.(estado, quem, texto); } catch { /* sem a bolota */ } };
/** Abre um app deste celular pelo nome do ícone (ou pelo código da loja). null = não está instalado. */
export async function abrirAppPeloNome(nome: string, pacotes: string[]): Promise<string | null> {
  try { return (await nativo?.abrirApp?.(nome, pacotes)) || null; } catch { return null; }
}

export type EstadoLumeFora = { ligada: boolean; ativa: boolean; permissao: boolean };
let atual: EstadoLumeFora = { ligada: false, ativa: false, permissao: false };
const ouvintes = new Set<() => void>();
export function atualizarLumeFora(): void {
  try { if (nativo) atual = nativo.estado(); } catch { /* fica o de antes */ }
  ouvintes.forEach((f) => f());
}
export function useLumeFora(): EstadoLumeFora {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => atual);
}

/** "#rrggbb", "#rrggbbaa" ou "rgba(r,g,b,a)" → o "#AARRGGBB" do Android. Pura. */
export function corDoAndroid(c: string): string {
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c);
  const h = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  if (m) return `#${h(Number(m[4] ?? 1) * 255)}${h(Number(m[1]))}${h(Number(m[2]))}${h(Number(m[3]))}`;
  if (/^#[0-9a-f]{8}$/i.test(c)) return `#${c.slice(7)}${c.slice(1, 7)}`;
  return /^#[0-9a-f]{6}$/i.test(c) ? `#ff${c.slice(1)}` : '#00000000';
}
/** A pele do Lume para o nativo desenhar igual fora do app. Pura. */
export function coresParaONativo(p: PeleDoLume): Record<string, string> {
  const cores: Record<string, string> = { ceu0: p.ceu[0], ceu1: p.ceu[1], ceu2: p.ceu[2], selo0: p.selo[0], selo1: p.selo[1], seta: p.seta, texto: p.texto, fraco: p.fraco, borda: p.borda, campo: p.campo, destaque: p.destaque, sobre: p.sobreDestaque, estrelas: p.estrelas };
  return Object.fromEntries(Object.entries(cores).map(([k, v]) => [k, corDoAndroid(v)]));
}

export function configurarLumeFora(pairing: Pairing, cores: Record<string, string>): void {
  try { nativo?.configurar(enderecosDe(pairing), pairing.token, cores); } catch { /* sem a parte nativa */ }
}

/** Liga: sem a permissão, abre a tela dela (e liga quando ele voltar, ver `retomarLumeFora`). */
export function ligarLumeFora(v: boolean): 'ok' | 'permissao' {
  if (!nativo) return 'ok';
  if (!v) { nativo.desligar(); atualizarLumeFora(); return 'ok'; }
  if (!nativo.temPermissao()) { nativo.pedirPermissao(); pedindo = true; return 'permissao'; }
  nativo.ligar();
  setTimeout(atualizarLumeFora, 400);
  return 'ok';
}

let pedindo = false;
/** Voltou ao app depois de dar a permissão: liga. Também sobe de novo se estava ligada e caiu. */
export function retomarLumeFora(): void {
  if (!nativo) return;
  const e = nativo.estado();
  if (pedindo && e.permissao) { pedindo = false; nativo.ligar(); }
  else if (e.ligada && e.permissao && !e.ativa) nativo.ligar();
  setTimeout(atualizarLumeFora, 400);
}
