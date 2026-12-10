import type { GrupoAjustesPc } from './rpc';

/**
 * 09/12 — o resuminho de cada bloco dos Ajustes (o dono: "um mini exemplo do que tem dentro;
 * em Pareamento aparece o meu IP, não tem lógica"). Cada um diz o que está valendo AGORA, numa
 * linha. Puras.
 */

/** O rótulo da opção escolhida num campo do PC ("cerebro" → "Hermes (com reserva)"). */
export function rotuloDoCampo(grupos: GrupoAjustesPc[] | null, chave: string): string | null {
  for (const g of grupos ?? []) for (const c of g.campos) {
    if (c.chave !== chave) continue;
    if (c.tipo === 'select') return c.opcoes.find(([v]) => v === c.valor)?.[1] ?? null;
    if (c.tipo === 'bool') return c.valor === true ? 'sim' : 'não';
    return typeof c.valor === 'string' && c.valor.trim() ? c.valor.trim() : null;
  }
  return null;
}

const curto = (r: string) => r.replace(/\s*[(—–-].*$/, '').trim();

/** "Hermes · sem censura" / "ELYSIUM". */
export function resumoDoPc(grupos: GrupoAjustesPc[] | null): string {
  const cerebro = rotuloDoCampo(grupos, 'cerebro');
  if (!cerebro) return 'Cérebro, voz e sistema do PC';
  return `${curto(cerebro)}${rotuloDoCampo(grupos, 'semCensura') === 'sim' ? ' · sem censura' : ''}`;
}

/** "Gemini Kore · Equilibrado". */
export function resumoDaEly(grupos: GrupoAjustesPc[] | null, estilo: string | null): string {
  const provedor = rotuloDoCampo(grupos, 'vozProvedor');
  const voz = provedor && /gemini/i.test(provedor)
    ? `Gemini ${rotuloDoCampo(grupos, 'vozGemini') ?? ''}`.trim()
    : provedor ? curto(provedor) : null;
  const jeito = estilo ? estilo.charAt(0).toUpperCase() + estilo.slice(1) : null;
  return [voz, jeito].filter(Boolean).join(' · ') || 'Voz e jeito de responder';
}

/** "Avisos, ilha e flutuante" ligados — ou o que estiver. */
export function resumoDosAvisos(avisos: boolean, ilha: boolean, flutuante: boolean): string {
  const on = [avisos && 'avisos', ilha && 'ilha', flutuante && 'flutuante'].filter(Boolean) as string[];
  if (!on.length) return 'Tudo desligado';
  if (on.length === 1) return { avisos: 'Avisos ligados', ilha: 'Ilha ligada', flutuante: 'Ely flutuante ligada' }[on[0]] ?? 'Ligado';
  const lista = on.length === 1 ? on[0] : `${on.slice(0, -1).join(', ')} e ${on[on.length - 1]}`;
  return `${lista.charAt(0).toUpperCase()}${lista.slice(1)} ligados`;
}

/** Sem endereço nenhum: só se o PC responde e por onde. */
export function resumoDoPareamento(online: boolean | null, pelaPonte: boolean, nPcs: number): string {
  const extra = nPcs > 1 ? ` · ${nPcs} PCs` : '';
  if (online === null) return `Procurando o PC…${extra}`;
  if (!online) return `PC fora do ar${extra}`;
  return `${pelaPonte ? 'Conectado pela ponte' : 'Conectado em casa'}${extra}`;
}

export function resumoDaMemoria(n: number | null): string {
  if (n === null) return 'Ver, corrigir e esquecer';
  return n === 0 ? 'Nada guardado ainda' : `${n} ${n === 1 ? 'lembrança' : 'lembranças'}`;
}
