import { describe, expect, it } from 'vitest';
import { deveCapturar, PARADA_MS, QUALIDADES, qualidadeValida } from '../src/lib/previa';
import {
  abertosDosInstalados, agruparProcessos, caminhoDoGrafico, empurrar, nomeDoProcesso, tempoLigado, velocidade,
} from '../src/lib/pcPaineis';

const proc = (name: string, cpu: number, ramMB: number, extra: Record<string, unknown> = {}) =>
  ({ name, pid: Math.round(cpu * 100 + ramMB), cpu, ramMB, isSystem: false, ...extra });

describe('prévia do PC (09/12)', () => {
  it('três qualidades, a de hoje é a Normal, e lixo vira Normal', () => {
    expect(QUALIDADES.normal).toMatchObject({ maxWidth: 1100, quality: 60, cadaMs: 1200 });
    expect(QUALIDADES.economia.cadaMs).toBeGreaterThan(QUALIDADES.normal.cadaMs);
    expect(QUALIDADES.nitida.maxWidth).toBeGreaterThan(QUALIDADES.normal.maxWidth);
    expect(qualidadeValida('nitida')).toBe('nitida');
    expect(qualidadeValida('xyz')).toBe('normal');
  });
  it('pausa sozinha depois de 3 min sem toque; fora da vista ou pausada não captura', () => {
    const agora = 1_000_000;
    expect(deveCapturar({ pausada: false, aVista: true, ultimoToque: agora - 1000, agora })).toBe(true);
    expect(deveCapturar({ pausada: false, aVista: true, ultimoToque: agora - PARADA_MS, agora })).toBe(false);
    expect(deveCapturar({ pausada: true, aVista: true, ultimoToque: agora, agora })).toBe(false);
    expect(deveCapturar({ pausada: false, aVista: false, ultimoToque: agora, agora })).toBe(false);
  });
});

describe('painéis da aba PC (09/12)', () => {
  it('processos: nome de gente quando o PC manda; senão o executável sem o #2', () => {
    expect(nomeDoProcesso(proc('WmiPrvSE', 1, 1, { app: 'Instrumentação do Windows (WMI)' }))).toBe('Instrumentação do Windows (WMI)');
    expect(nomeDoProcesso(proc('WmiPrvSE#2', 1, 1))).toBe('WmiPrvSE');
  });
  it('agrupa as partes do mesmo programa e ordena pela CPU', () => {
    const g = agruparProcessos([
      proc('chrome', 5, 300, { app: 'Google Chrome' }), proc('chrome#2', 3, 200, { app: 'Google Chrome' }),
      proc('MsMpEng', 12, 150, { app: 'Antivírus do Windows (Defender)', isSystem: true }),
    ]);
    expect(g.map((x) => [x.app, x.cpu, x.ramMB, x.partes.length, x.sistema])).toEqual([
      ['Antivírus do Windows (Defender)', 12, 150, 1, true],
      ['Google Chrome', 8, 500, 2, false],
    ]);
  });
  it('abertos: pelo executável quando há; senão pelo nome', () => {
    const l = abertosDosInstalados(
      [{ nome: 'Steam', appId: 'a', exe: 'steam' }, { nome: 'Spotify', appId: 'b' }, { nome: 'Discord', appId: 'c', exe: 'Update' }],
      [{ name: 'steam', pid: 1, title: 'Steam' }, { name: 'Spotify', pid: 2, title: 'x' }, { name: 'Discord', pid: 3, title: 'y' }],
    );
    expect(l.map((x) => [x.app.nome, x.processo])).toEqual([['Steam', 'steam'], ['Spotify', 'Spotify']]);
  });
  it('monitor: velocidade, tempo ligado e o gráfico', () => {
    expect(velocidade(85)).toBe('85 KB/s');
    expect(velocidade(1536)).toBe('1,5 MB/s');
    expect(tempoLigado(3 * 3600 + 12 * 60)).toBe('3 h 12 min');
    expect(tempoLigado(2 * 86400 + 4 * 3600)).toBe('2 dias e 4 h');
    expect(tempoLigado(30)).toBe('1 min');
    expect(empurrar([1, 2, 3], 4, 3)).toEqual([2, 3, 4]);
    expect(caminhoDoGrafico([0, 100], 100, 50, 2)).toBe('M0.0 50.0 L100.0 0.0');
    expect(caminhoDoGrafico([5], 100, 50)).toBe('');
  });
});

describe('resumos dos azulejos da aba PC (09/12)', async () => {
  const { numerosDosBlocos, resumosDosPaineis } = await import('../src/lib/pcPaineis');
  it('mostra o dado real e deixa o resto com o texto fixo', () => {
    const r = resumosDosPaineis({ lembretes: 3, fatos: 1, cpu: 23.4, ram: 61, abertos: 0, janelas: 7, discoC: { livreGB: 120.4 }, ligadoSeg: 3 * 3600 + 120 });
    expect(r).toEqual({
      lembretes: '3 ativos', memoria: '1 lembrança', monitor: 'CPU 23% · RAM 61%', programas: 'Nada aberto',
      janelas: '7 janelas', armazenamento: 'C: 120 GB livres', energia: 'Ligado há 3 h 2 min',
    });
    expect(resumosDosPaineis({ cpu: null, ram: 50, discoC: null })).toEqual({});
  });
  it('os números grandes dos blocos (23/12)', () => {
    expect(numerosDosBlocos({ discoC: { livreGB: 120.4 }, ligadoSeg: 3 * 3600 + 120 })).toEqual({ disco: '120 GB', ligado: '3 h 2 min' });
    expect(numerosDosBlocos({ discoC: { livreGB: 4.25 } }).disco).toBe('4,3 GB');
    expect(numerosDosBlocos({ discoC: null, ligadoSeg: 0 })).toEqual({ disco: undefined, ligado: undefined });
  });
});
