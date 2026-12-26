/**
 * A Início mais simples (fase 22). Pura — testada em tests/layoutInicio.test.ts.
 *
 * Eram onze cards ligados de fábrica. Agora são cinco: sugestões, hoje, computador, música e
 * atalhos; os outros continuam em "Personalizar", só nascem desligados. Quem já tinha layout
 * salvo ganha o novo padrão UMA vez (a flag impede de resetar de novo).
 */

export const CARDS_PADRAO_V2 = ['sugestoes', 'hoje', 'computador', 'musica', 'atalhos'] as const;

/**
 * 22/12 — a Início dos "Widgets coloridos": o palco no topo e estes cards vivos embaixo. "Para agora" virou o palco e o
 * "Hoje" em texto virou "Seu dia"; os dois continuam em Personalizar, desligados.
 */
export const CARDS_PADRAO_V3 = ['clima', 'musica', 'dia', 'academia', 'rapida', 'computador', 'jogos'] as const;
const TROCADOS: readonly string[] = ['sugestoes', 'hoje'];
export type LayoutInicio = { ordem: string[]; ocultos: string[]; fixos?: string[]; tamanhos?: Record<string, { col?: number; alt?: number }>; versao?: number };

/** O arranjo gravado passa para a Início nova: os vivos entram na frente e o que ele tinha ligado segue, na ordem dele. Pura.
 *  O PC usa a mesma regra com os cards dele. */
export function layoutV3(salvo: LayoutInicio, padrao: readonly string[] = CARDS_PADRAO_V3, trocados: readonly string[] = TROCADOS): LayoutInicio {
  if (salvo.versao === 3) return salvo;
  const novos = [...padrao];
  const { clima: _c, musica: _m, ...tamanhos } = salvo.tamanhos ?? {};
  return {
    ordem: [...novos, ...salvo.ordem.filter((id) => !novos.includes(id))],
    ocultos: [...new Set([...salvo.ocultos.filter((id) => !novos.includes(id)), ...trocados])],
    fixos: (salvo.fixos ?? []).filter((id) => !novos.includes(id) && !trocados.includes(id)),
    tamanhos, versao: 3,
  };
}

/** Flag da migração única do layout (AsyncStorage). */
export const CHAVE_LAYOUT_V2 = 'inicio.layoutV2Aplicado';

/**
 * Decide o que fazer com o layout salvo ao abrir a Início.
 * - flag ausente: descarta o salvo (vale o padrão novo) e grava a flag;
 * - flag presente: usa o salvo como sempre.
 */
export function migrarLayout(flag: string | null, salvo: string | null): { usar: string | null; gravarFlag: boolean; apagarSalvo: boolean } {
  if (flag) return { usar: salvo, gravarFlag: false, apagarSalvo: false };
  return { usar: null, gravarFlag: true, apagarSalvo: salvo !== null };
}

/** A linha de estado única da Início: lembretes e clima juntos (o PC vem na frente, do EstadoPcLinha). */
export function resumoDaInicio(lembretes: number, temperatura: number | null): string {
  const partes: string[] = [];
  if (lembretes > 0) partes.push(`${lembretes} lembrete${lembretes > 1 ? 's' : ''}`);
  if (temperatura !== null && Number.isFinite(temperatura)) partes.push(`${Math.round(temperatura)}° lá fora`);
  return partes.length ? ` · ${partes.join(' · ')}` : '';
}
