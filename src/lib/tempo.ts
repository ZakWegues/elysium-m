/**
 * 22/12: a leitura da Open-Meteo, uma vez só para o celular e o PC (o PC recebe cópia por
 * `scripts/copiar-do-celular.mjs`). O dono abriu o clima com o ELYSIUM do PC fechado e a tela não
 * tinha o que mostrar; agora o celular também sabe consultar. Só conta e texto: nada de rede aqui.
 */

export type Clima = {
  cidade: string;
  temperatura: number;
  max: number;
  min: number;
  descricao: string;
  /** Nome de ícone (Feather no celular, sprite no PC). */
  icone: string;
  chuvaHoje: boolean;
  /** Sensação térmica, umidade e vento; opcionais para um PC antigo. */
  sensacao?: number;
  umidade?: number;
  ventoKmh?: number;
  /** 09/12 (PC 2.75.0+): índice UV de agora e de onde vem o vento (graus, 0 = norte). */
  uv?: number;
  ventoDir?: number;
  /** As próximas 6 horas cheias: hora local (0–23), temperatura e ícone. */
  horas?: { hora: number; temp: number; icone: string; chuva: boolean }[];
  /** Amanhã, só o resumo: máxima, mínima e ícone do dia. */
  amanha?: { max: number; min: number; icone: string };
  /** Os próximos dias depois de hoje (até 6): data local "AAAA-MM-DD". */
  dias?: { data: string; max: number; min: number; icone: string; chuvaProb?: number }[];
  /** 02/12 (PC 2.72.0+): as próximas 24 horas com a chance de chuva (%). */
  dia24?: { hora: number; temp: number; icone: string; chuva: boolean; chuvaProb?: number }[];
  /** Nascer e pôr do sol de hoje, "HH:MM" na hora local da cidade. */
  nascer?: string;
  porDoSol?: string;
  /** 22/12 (PC 2.99.3+): a posição da cidade escolhida e a hora desta leitura (ms). */
  lat?: number;
  lon?: number;
  em?: number;
};

/** 22/12: um lugar escolhido (bairro ou cidade). O dono quer deixar outros salvos e trocar com um toque. */
export type Lugar = { cidade: string; regiao?: string; lat: number; lon: number };
export const MAX_LUGARES = 8;

export const mesmoLugar = (a: Lugar, b: Lugar) => Math.abs(a.lat - b.lat) < 0.005 && Math.abs(a.lon - b.lon) < 0.005;

/** O que veio de fora vira lugar, ou `null`. */
export function limparLugar(x: unknown): Lugar | null {
  const o = (x ?? {}) as Record<string, unknown>;
  const lat = Number(o.lat ?? NaN), lon = Number(o.lon ?? NaN), cidade = typeof o.cidade === 'string' ? o.cidade.trim().slice(0, 80) : '';
  if (!cidade || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
  const regiao = typeof o.regiao === 'string' ? o.regiao.trim().slice(0, 120) : '';
  return { cidade, ...(regiao ? { regiao } : {}), lat, lon };
}

/** A lista salva com `l` dentro dela (sem repetir; cheia, sai o mais antigo). */
export function comLugar(salvos: readonly Lugar[], l: Lugar): Lugar[] {
  return salvos.some((x) => mesmoLugar(x, l)) ? [...salvos] : [...salvos, l].slice(-MAX_LUGARES);
}

export function limparLugares(x: unknown): Lugar[] {
  return (Array.isArray(x) ? x : []).map(limparLugar).filter((l): l is Lugar => !!l).reduce<Lugar[]>(comLugar, []);
}

/** Junta a lista daqui com a que chegou do outro aparelho; `tirados` sai das duas. */
export const juntarLugares = (daqui: readonly Lugar[], deLa: readonly Lugar[], tirados: readonly Lugar[]): Lugar[] =>
  [...daqui, ...deLa].filter((l) => !tirados.some((t) => mesmoLugar(t, l))).reduce<Lugar[]>(comLugar, []);

/** O que interessa da resposta da Open-Meteo. */
export type RespostaTempo = {
  current?: { temperature_2m?: number; weather_code?: number; apparent_temperature?: number; relative_humidity_2m?: number; wind_speed_10m?: number; wind_direction_10m?: number; uv_index?: number };
  hourly?: { time?: string[]; temperature_2m?: number[]; weather_code?: number[]; precipitation_probability?: (number | null)[] };
  daily?: { time?: string[]; temperature_2m_max?: number[]; temperature_2m_min?: number[]; weather_code?: number[]; sunrise?: string[]; sunset?: string[]; precipitation_probability_max?: (number | null)[] };
};

export function urlDaPrevisao(lat: number, lon: number): string {
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,weather_code,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,uv_index' +
    '&hourly=temperature_2m,weather_code,precipitation_probability' +
    '&daily=temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset,precipitation_probability_max' +
    '&timezone=auto&forecast_days=7';
}

export function urlDaCidade(nome: string): string {
  return `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(nome)}&count=8&language=pt`;
}

/**
 * Tabela WMO reduzida ao que muda a decisão de quem lê. "Nuvens quebradas" e "nublado"
 * viram a mesma coisa de propósito: ninguém muda de plano por causa dessa diferença.
 */
export function descreverWmo(codigo: number): { descricao: string; icone: string; chuva: boolean } {
  if (codigo === 0) return { descricao: 'céu limpo', icone: 'sun', chuva: false };
  if (codigo <= 3) return { descricao: 'nublado', icone: 'cloud', chuva: false };
  if (codigo <= 48) return { descricao: 'neblina', icone: 'cloud', chuva: false };
  if (codigo <= 57) return { descricao: 'garoa', icone: 'droplet', chuva: true };
  if (codigo <= 67) return { descricao: 'chuva', icone: 'droplet', chuva: true };
  if (codigo <= 77) return { descricao: 'neve', icone: 'cloud', chuva: true };
  if (codigo <= 82) return { descricao: 'pancadas de chuva', icone: 'droplet', chuva: true };
  if (codigo <= 86) return { descricao: 'pancadas de neve', icone: 'cloud', chuva: true };
  return { descricao: 'tempestade', icone: 'zap', chuva: true };
}

const dois = (n: number) => String(n).padStart(2, '0');
const diaDe = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;

/** A resposta crua virando o clima do app. Sem temperatura, lança (quem chama trata como falha). */
export function lerPrevisao(j: RespostaTempo, cidade: string, agora: Date): Clima {
  const temp = j.current?.temperature_2m;
  if (typeof temp !== 'number') throw new Error('resposta sem temperatura');
  const { descricao, icone, chuva } = descreverWmo(j.current?.weather_code ?? 3);
  const dado: Clima = {
    cidade,
    temperatura: temp,
    max: j.daily?.temperature_2m_max?.[0] ?? temp,
    min: j.daily?.temperature_2m_min?.[0] ?? temp,
    descricao,
    icone,
    chuvaHoje: chuva,
    sensacao: j.current?.apparent_temperature,
    umidade: j.current?.relative_humidity_2m,
    ventoKmh: j.current?.wind_speed_10m,
    uv: typeof j.current?.uv_index === 'number' ? Math.round(j.current.uv_index * 10) / 10 : undefined,
    ventoDir: typeof j.current?.wind_direction_10m === 'number' ? Math.round(j.current.wind_direction_10m) : undefined,
    em: agora.getTime(),
  };

  // A partir da hora cheia atual. A API devolve hora local ("2026-09-18T14:00"); a comparação é por
  // string, sem fuso para errar.
  const tempos = j.hourly?.time ?? [];
  const ini = Math.max(0, tempos.indexOf(`${diaDe(agora)}T${dois(agora.getHours())}:00`));
  dado.dia24 = tempos.slice(ini + 1, ini + 25).map((t, k) => {
    const i = ini + 1 + k;
    const w = descreverWmo(j.hourly?.weather_code?.[i] ?? 3);
    return { hora: Number(t.slice(11, 13)), temp: j.hourly?.temperature_2m?.[i] ?? temp, icone: w.icone, chuva: w.chuva, chuvaProb: j.hourly?.precipitation_probability?.[i] ?? undefined };
  });
  dado.horas = dado.dia24.slice(0, 6).map(({ hora, temp: t, icone: i, chuva: c }) => ({ hora, temp: t, icone: i, chuva: c }));
  const d = j.daily;
  if (d?.temperature_2m_max?.[1] !== undefined) {
    dado.amanha = { max: d.temperature_2m_max[1], min: d.temperature_2m_min?.[1] ?? d.temperature_2m_max[1], icone: descreverWmo(d.weather_code?.[1] ?? 3).icone };
  }
  if (d?.time && d.temperature_2m_max) {
    dado.dias = d.time.slice(1).map((data, k) => ({
      data,
      max: d.temperature_2m_max![k + 1],
      min: d.temperature_2m_min?.[k + 1] ?? d.temperature_2m_max![k + 1],
      icone: descreverWmo(d.weather_code?.[k + 1] ?? 3).icone,
      chuvaProb: d.precipitation_probability_max?.[k + 1] ?? undefined,
    })).filter((x) => typeof x.max === 'number');
  }
  if (d?.sunrise?.[0]) dado.nascer = d.sunrise[0].slice(11, 16);
  if (d?.sunset?.[0]) dado.porDoSol = d.sunset[0].slice(11, 16);
  return dado;
}

/**
 * Uma leitura guardada, pronta para mostrar agora: as horas que já passaram saem da lista. Velha
 * demais (mais que `limiteH`) ou de outro dia devolve null, porque a máxima e "amanhã" já seriam outros.
 */
export function climaGuardado(c: Clima | null | undefined, agora: Date, limiteH: number): Clima | null {
  if (!c || typeof c.temperatura !== 'number' || !c.em) return null;
  const antes = new Date(c.em);
  const idade = agora.getTime() - c.em;
  if (idade < 0 || idade > limiteH * 3600_000 || diaDe(antes) !== diaDe(agora)) return null;
  const n = agora.getHours() - antes.getHours();
  return n ? { ...c, horas: (c.dia24 ?? c.horas)?.slice(n, n + 6), dia24: c.dia24?.slice(n) } : c;
}
