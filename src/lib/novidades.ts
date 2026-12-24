import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * 13/12 — as notas da versão em tópicos, sem os "##" e "**" crus (o dono: "mostrando em tópicos
 * certinhos o que tem em cada coisa, o que mudou, e sem essas hashtags aleatórias no meio").
 *
 * As notas das releases (celular e PC) vêm em markdown: "## Novidades", "## Para testar", itens
 * "- Título: texto". Aqui viram seções com itens (título + texto + ícone). "Para testar" é para
 * quem testa e não aparece para ele.
 */

export type ItemNovidade = { titulo: string | null; texto: string; icone: string };
export type SecaoNovidade = { titulo: string; itens: ItemNovidade[] };

/** O nome de cada seção na tela. */
function nomeDaSecao(bruto: string): string | null {
  const t = bruto.toLowerCase();
  if (/testar|teste/.test(t)) return null;
  if (/novidade|novo|chegou/.test(t)) return 'O que chegou';
  if (/mud|conserto|corre|ajuste|melhor/.test(t)) return 'O que mudou';
  return bruto.trim();
}

/** Tira a marcação do markdown. Pura. */
export function semMarcacao(s: string): string {
  return s.replace(/\*\*|__|`/g, '').replace(/^#+\s*/, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
}

/** Um ícone (Feather) pelo assunto do item. Pura. */
export function iconeDoItem(t: string): string {
  const s = t.toLowerCase();
  if (/ao vivo|\blive\b|voz|fala|microfone/.test(s)) return 'mic';
  if (/tema|cor|claro|escuro|visual|design|aparência/.test(s)) return 'droplet';
  if (/\blume\b/.test(s)) return 'navigation';
  if (/planeta|bolota|esfera|abertura/.test(s)) return 'globe';
  if (/ilha|notifica/.test(s)) return 'bell';
  if (/lembrete|alarme|timer/.test(s)) return 'clock';
  if (/chave|senha|seguran/.test(s)) return 'key';
  if (/rápid|velocidade|lento|demora/.test(s)) return 'zap';
  if (/sem o pc|celular|só celular/.test(s)) return 'smartphone';
  if (/\bpc\b|computador|desktop/.test(s)) return 'monitor';
  if (/pesquis|busca|google/.test(s)) return 'search';
  if (/memória|lembra/.test(s)) return 'bookmark';
  if (/música|spotify|som/.test(s)) return 'music';
  if (/conserto|corrig|bug|erro|caiu/.test(s)) return 'tool';
  return 'star';
}

/** "Título: texto" → separa (só se o título for curto). Pura. */
function separar(linha: string): { titulo: string | null; texto: string } {
  const m = /^(.{2,48}?)(?::|\s—\s)\s+(.+)$/.exec(linha);
  return m ? { titulo: m[1].trim(), texto: m[2].trim() } : { titulo: null, texto: linha };
}

/** As notas em seções e tópicos. Pura. */
export function lerNotas(md: string): SecaoNovidade[] {
  const secoes: SecaoNovidade[] = [];
  let atual: SecaoNovidade | null = null;
  let pular = false;
  for (const bruta of md.replace(/\r/g, '').split('\n')) {
    const linha = bruta.trimEnd();
    if (!linha.trim() || /^versionCode \d+$/.test(linha.trim())) continue;
    const h = /^#{1,6}\s+(.+)$/.exec(linha.trim());
    if (h) {
      const nome = nomeDaSecao(semMarcacao(h[1]));
      pular = nome === null;
      if (!pular) { atual = { titulo: nome!, itens: [] }; secoes.push(atual); }
      continue;
    }
    if (pular) continue;
    if (!atual) { atual = { titulo: 'O que chegou', itens: [] }; secoes.push(atual); }
    const sub = /^\s{2,}[-*]\s+/.test(bruta);
    const item = /^\s*[-*]\s+(.+)$/.exec(linha);
    const texto = semMarcacao(item ? item[1] : linha);
    if (!texto) continue;
    const ultimo = atual.itens[atual.itens.length - 1];
    if ((sub || !item) && ultimo) { ultimo.texto += ` ${texto}`; continue; }
    const { titulo, texto: corpo } = separar(texto);
    atual.itens.push({ titulo, texto: corpo, icone: iconeDoItem(texto) });
  }
  return secoes.filter((s) => s.itens.length);
}

/** Uma linha por tópico ("• Título" ou o começo do texto), para os cartões pequenos. Pura. */
export function resumoDasNotas(md: string): string {
  return lerNotas(md).flatMap((s) => s.itens).map((i) => `• ${i.titulo ?? (i.texto.length > 70 ? `${i.texto.slice(0, 68)}…` : i.texto)}`).join('\n');
}

// ── o que mostrar ─────────────────────────────────────────────────────────────

export type Novidade = { de: 'celular' | 'pc'; versao: string; notas: string };
const CHAVE_PC = 'elysium_novidades_pc_v1';
type RegistroPc = { versao: string; notas: string; vista?: boolean };

/** O PC baixou uma versão nova: guarda as notas para mostrar quando ele estiver nela. */
export async function guardarNotasDoPc(versao: string, notas: string): Promise<void> {
  try {
    const r = JSON.parse((await AsyncStorage.getItem(CHAVE_PC)) ?? 'null') as RegistroPc | null;
    if (r?.versao === versao) return;
    await AsyncStorage.setItem(CHAVE_PC, JSON.stringify({ versao, notas }));
  } catch { /* só não mostra */ }
}

/** O PC está na versão das notas guardadas e ele ainda não viu? Pura. */
export function pcAtualizou(r: RegistroPc | null, pcAtual: string | null): boolean {
  return !!r && !r.vista && !!pcAtual && r.versao === pcAtual && !!r.notas.trim();
}

export async function novidadeDoPc(pcAtual: string | null): Promise<Novidade | null> {
  try {
    const r = JSON.parse((await AsyncStorage.getItem(CHAVE_PC)) ?? 'null') as RegistroPc | null;
    return pcAtualizou(r, pcAtual) ? { de: 'pc', versao: r!.versao, notas: r!.notas } : null;
  } catch { return null; }
}

export async function marcarNovidadeDoPcVista(): Promise<void> {
  try {
    const r = JSON.parse((await AsyncStorage.getItem(CHAVE_PC)) ?? 'null') as RegistroPc | null;
    if (r) await AsyncStorage.setItem(CHAVE_PC, JSON.stringify({ ...r, vista: true }));
  } catch { /* mostra de novo */ }
}
