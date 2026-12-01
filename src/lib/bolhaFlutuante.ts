import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import type { Pairing } from './pairing';
import { enderecosDe } from './notificacoesLidas';

/**
 * A Ely flutuante por cima dos outros apps (01/12, APK 2.18.0) — quem desenha e conversa com o PC
 * é o nativo (modules/bolha). Aqui: ligar/desligar, a permissão "exibir sobre outros apps" e a
 * configuração (endereços do PC, o token deste aparelho e as cores do tema).
 */
type Nativo = {
  temPermissao(): boolean;
  pedirPermissao(): boolean;
  configurar(enderecos: string[], token: string, cores: Record<string, string>): void;
  ligar(): boolean;
  desligar(): boolean;
  estado(): { ligada: boolean; ativa: boolean; permissao: boolean };
};
const nativo = requireOptionalNativeModule<Nativo>('Bolha');
/** Este APK tem a bolha? (APK antigo + OTA nova: não.) */
export const TEM_BOLHA = !!nativo;

export type EstadoBolha = { ligada: boolean; ativa: boolean; permissao: boolean };
let atual: EstadoBolha = { ligada: false, ativa: false, permissao: false };
const ouvintes = new Set<() => void>();
export function atualizarBolha(): void {
  try { if (nativo) atual = nativo.estado(); } catch { /* fica o de antes */ }
  ouvintes.forEach((f) => f());
}
export function useBolha(): EstadoBolha {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => atual);
}

/** As cores que o nativo usa, do tema atual. Pura. */
export function coresDaBolha(p: { primary: string; accent?: string; surface: string; text: string; textMuted: string }): Record<string, string> {
  const hex = (c: string) => (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c) ? c.slice(0, 7) : '#8B5CF6');
  return { cor: hex(p.primary), cor2: hex(p.accent ?? p.primary), fundo: hex(p.surface), texto: hex(p.text), fraco: hex(p.textMuted) };
}

export function configurarBolha(pairing: Pairing, cores: Record<string, string>): void {
  try { nativo?.configurar(enderecosDe(pairing), pairing.token, cores); } catch { /* sem bolha */ }
}

/** Liga: sem a permissão, abre a tela dela (e liga quando ele voltar, ver `retomarBolha`). */
export function ligarBolha(v: boolean): 'ok' | 'permissao' {
  if (!nativo) return 'ok';
  if (!v) { nativo.desligar(); atualizarBolha(); return 'ok'; }
  if (!nativo.temPermissao()) { nativo.pedirPermissao(); pedindo = true; return 'permissao'; }
  nativo.ligar();
  setTimeout(atualizarBolha, 400);
  return 'ok';
}

let pedindo = false;
/** Voltou ao app depois de dar a permissão: liga. Também sobe de novo se estava ligada e caiu. */
export function retomarBolha(): void {
  if (!nativo) return;
  const e = nativo.estado();
  if (pedindo && e.permissao) { pedindo = false; nativo.ligar(); }
  else if (e.ligada && e.permissao && !e.ativa) nativo.ligar();
  setTimeout(atualizarBolha, 400);
}
