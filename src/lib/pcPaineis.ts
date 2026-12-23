import type { AppInstalado, ProcessEntry, RunningApp } from './rpc';

/**
 * 09/12 — as contas dos painéis da aba PC (Processos, Programas, Monitor). Puras.
 */

/** "MsMpEng#2" → "MsMpEng". */
export const semSufixo = (n: string) => n.replace(/#\d+$/, '').replace(/\.exe$/i, '');

/** O nome de gente (PC 2.75.0+) ou, num PC antigo, o executável limpo. */
export const nomeDoProcesso = (p: ProcessEntry) => p.app?.trim() || semSufixo(p.name);

export type GrupoDeProcessos = {
  app: string;
  cpu: number;
  ramMB: number;
  sistema: boolean;
  partes: ProcessEntry[];
};

/** Junta as partes do mesmo programa (o Chrome são dezenas) e ordena pela CPU, depois pela RAM. */
export function agruparProcessos(procs: ProcessEntry[]): GrupoDeProcessos[] {
  const m = new Map<string, GrupoDeProcessos>();
  for (const p of procs) {
    const app = nomeDoProcesso(p);
    const g = m.get(app) ?? { app, cpu: 0, ramMB: 0, sistema: true, partes: [] };
    g.cpu += p.cpu ?? 0;
    g.ramMB += p.ramMB ?? 0;
    g.sistema = g.sistema && !!p.isSystem;
    g.partes.push(p);
    m.set(app, g);
  }
  return [...m.values()].sort((a, b) => b.cpu - a.cpu || b.ramMB - a.ramMB);
}

/** "640 MB" / "1,8 GB". */
export function tamanhoMB(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(1).replace('.', ',')} GB` : `${Math.round(mb)} MB`;
}

/** KB/s → "85 KB/s" / "1,2 MB/s". */
export function velocidade(kbps: number): string {
  return kbps >= 1024 ? `${(kbps / 1024).toFixed(1).replace('.', ',')} MB/s` : `${Math.round(kbps)} KB/s`;
}

/** Segundos → "3 h 12 min" / "2 dias e 4 h" / "12 min". */
export function tempoLigado(seg: number): string {
  const min = Math.floor(seg / 60), h = Math.floor(min / 60), d = Math.floor(h / 24);
  if (d >= 1) return `${d} ${d === 1 ? 'dia' : 'dias'}${h % 24 ? ` e ${h % 24} h` : ''}`;
  if (h >= 1) return `${h} h${min % 60 ? ` ${min % 60} min` : ''}`;
  return `${Math.max(1, min)} min`;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

/**
 * Quais instalados estão abertos: pelo executável quando o appId diz qual é; senão pelo nome
 * (o "Google Chrome" do Menu Iniciar contra o "chrome" que está rodando, ou o título da janela).
 * Devolve o processo que fecha cada um.
 */
export function abertosDosInstalados(instalados: AppInstalado[], rodando: RunningApp[]): { app: AppInstalado; processo: string }[] {
  const out: { app: AppInstalado; processo: string }[] = [];
  for (const a of instalados) {
    const exe = a.exe ? norm(a.exe) : null;
    const nome = norm(a.nome);
    const r = rodando.find((p) => {
      const n = norm(p.name);
      if (exe) return n === exe;
      return n.length >= 3 && (nome === n || nome.endsWith(n) || nome.startsWith(n));
    });
    if (r) out.push({ app: a, processo: r.name });
  }
  return out;
}

/** Guarda os últimos `max` pontos (o gráfico do Monitor). */
export function empurrar(lista: number[], v: number, max = 24): number[] {
  const n = [...lista, v];
  return n.length > max ? n.slice(n.length - max) : n;
}

/** Pontos 0–100 → o `d` de um caminho SVG de largura `w` e altura `h`. */
export function caminhoDoGrafico(pontos: number[], w: number, h: number, max = 24): string {
  if (pontos.length < 2) return '';
  const passo = w / (max - 1);
  const x0 = w - (pontos.length - 1) * passo;
  return pontos.map((v, i) => {
    const y = h - (Math.max(0, Math.min(100, v)) / 100) * h;
    return `${i ? 'L' : 'M'}${(x0 + i * passo).toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
}

/** O que cada azulejo da aba PC mostra, do que o PC respondeu (o que não veio fica com o texto fixo). */
export type DadosDosPaineis = {
  lembretes?: number; fatos?: number; cpu?: number | null; ram?: number | null;
  abertos?: number; janelas?: number; discoC?: { livreGB: number } | null; ligadoSeg?: number | null;
};

/** 23/12: os números grandes dos blocos coloridos da aba PC. Pura. */
export function numerosDosBlocos(d: DadosDosPaineis): { disco?: string; ligado?: string } {
  const gb = d.discoC?.livreGB;
  return {
    disco: gb === undefined ? undefined : `${gb >= 10 ? Math.round(gb) : gb.toFixed(1).replace('.', ',')} GB`,
    ligado: typeof d.ligadoSeg === 'number' && d.ligadoSeg > 0 ? tempoLigado(d.ligadoSeg) : undefined,
  };
}

/** 09/12: o resuminho real de cada painel (o dono: "um mini exemplo do que tem dentro"). Pura. */
export function resumosDosPaineis(d: DadosDosPaineis): Partial<Record<string, string>> {
  const r: Partial<Record<string, string>> = {};
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  if (d.lembretes !== undefined) r.lembretes = d.lembretes ? plural(d.lembretes, 'ativo', 'ativos') : 'Nenhum marcado';
  if (d.fatos !== undefined) r.memoria = plural(d.fatos, 'lembrança', 'lembranças');
  if (typeof d.cpu === 'number' && typeof d.ram === 'number') r.monitor = `CPU ${Math.round(d.cpu)}% · RAM ${Math.round(d.ram)}%`;
  if (d.abertos !== undefined) r.programas = d.abertos ? plural(d.abertos, 'aberto', 'abertos') : 'Nada aberto';
  if (d.janelas !== undefined) r.janelas = plural(d.janelas, 'janela', 'janelas');
  if (d.discoC) r.armazenamento = `C: ${d.discoC.livreGB >= 100 ? Math.round(d.discoC.livreGB) : d.discoC.livreGB.toFixed(1)} GB livres`;
  if (typeof d.ligadoSeg === 'number' && d.ligadoSeg > 0) r.energia = `Ligado há ${tempoLigado(d.ligadoSeg)}`;
  return r;
}
