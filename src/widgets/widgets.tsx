import React from 'react';
import { FlexWidget, ImageWidget, SvgWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import { svgDaEsfera } from '../lib/esferaLogica';
import type { Palette } from '../theme/palettes';
import { corComAlfa, pct, type Tamanho } from './medidas';

/**
 * Os widgets do Android, reformulados (14/11): de 15 para 8, cada um mudando o que mostra com o
 * tamanho que ele tem na tela inicial (2×1, 4×1, 2×2, 4×2…). São árvores de `FlexWidget` /
 * `TextWidget` que a lib desenha num bitmap — sem estado, sem hooks. Cada clique vira um
 * `WIDGET_CLICK` no handler (`handler.tsx`) ou abre o app por deep link (`OPEN_URI`).
 *
 * Visual: vidro escuro na cor do tema (degradê da superfície para o fundo), borda fina (o fio do
 * reator na Stark), e em todos o botão da Ely (a esfera pequena) que abre o app já ouvindo.
 */

const c = (s: string) => s as ColorProp;
const stark = (p: Palette) => p.familia === 'stark';

// ── peças ────────────────────────────────────────────────────────────────────────────────
/** O cartão: degradê da superfície do tema para o fundo, borda fina. */
function cartao(p: Palette) {
  return {
    height: 'match_parent' as const, width: 'match_parent' as const,
    backgroundGradient: { from: c(corComAlfa(p.surface, 0.96)), to: c(corComAlfa(p.background, 0.96)), orientation: 'TL_BR' as const },
    borderColor: c(stark(p) ? corComAlfa(p.primary, 0.45) : '#FFFFFF1A'),
    borderWidth: 1,
    borderRadius: stark(p) ? 18 : 26,
  };
}

/** Título da seção: maiúsculo e espaçado na Stark. */
function Titulo({ p, texto }: { p: Palette; texto: string }) {
  return <TextWidget text={stark(p) ? texto.toUpperCase() : texto} style={{ fontSize: stark(p) ? 10 : 12, fontWeight: 'bold', color: c(stark(p) ? p.primary : p.textMuted), letterSpacing: stark(p) ? 1.5 : 0.3 }} />;
}

const uriFalar = (chave: string) => (chave ? `elysium://falar?k=${chave}` : 'elysium://falar');

/** A esfera da Ely, pequena: abre o app ouvindo. */
function BotaoEly({ p, chave, tam = 26 }: { p: Palette; chave: string; tam?: number }) {
  return (
    <FlexWidget style={{ width: tam, height: tam, alignItems: 'center', justifyContent: 'center' }} clickAction="OPEN_URI" clickActionData={{ uri: uriFalar(chave) }} accessibilityLabel="Falar com a Ely">
      <SvgWidget svg={svgDaEsfera(p.primary, 64)} style={{ width: tam, height: tam }} />
    </FlexWidget>
  );
}

/** Linha de cima: título, um texto à direita e o botão da Ely. */
function Topo({ p, titulo, direita, chave, uri }: { p: Palette; titulo: string; direita?: string; chave: string; uri?: string }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', flexGap: 6 }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1, flexGap: 6 }} {...(uri ? { clickAction: 'OPEN_URI', clickActionData: { uri } } : {})}>
        <Titulo p={p} texto={titulo} />
        {direita ? <TextWidget text={direita} style={{ fontSize: 11, color: c(p.textMuted) }} maxLines={1} truncate="END" /> : null}
      </FlexWidget>
      <BotaoEly p={p} chave={chave} />
    </FlexWidget>
  );
}

/** Barra de progresso fina (0–100). */
function Barra({ p, valor }: { p: Palette; valor: number }) {
  const v = pct(valor);
  return (
    <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', height: 4, borderRadius: 2, backgroundColor: c(p.primarySoft) }}>
      {v > 0 ? <FlexWidget style={{ flex: v, height: 4, borderRadius: 2, backgroundColor: c(v >= 85 ? p.error : p.primary) }} /> : null}
      {v < 100 ? <FlexWidget style={{ flex: 100 - v, height: 4 }} /> : null}
    </FlexWidget>
  );
}

/** Botão em pílula (ação no handler). `forte` = cor cheia; `perigo` = vermelho. */
function Pilula({ p, texto, acao, dados, forte = false, perigo = false, rotulo }: { p: Palette; texto: string; acao: string; dados: Record<string, string>; forte?: boolean; perigo?: boolean; rotulo?: string }) {
  const fundo = perigo ? p.errorSoft : forte ? p.primary : p.primarySoft;
  const cor = perigo ? p.error : forte ? p.onPrimary : p.primary;
  return (
    <FlexWidget style={{ height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: c(fundo), alignItems: 'center', justifyContent: 'center' }} clickAction={acao} clickActionData={dados} accessibilityLabel={rotulo ?? texto}>
      <TextWidget text={texto} style={{ fontSize: 13, fontWeight: '600', color: c(cor) }} />
    </FlexWidget>
  );
}

/** "PC desligado · visto 14:32": a bolinha apagada e quando foi a última leitura. */
function ForaDoAr({ p, quando, curto = false }: { p: Palette; quando?: string; curto?: boolean }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 6 }}>
      <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c(p.textFaint) }} />
      <TextWidget text={curto || !quando ? 'PC desligado' : `PC desligado · visto ${quando}`} style={{ fontSize: 12, color: c(p.textMuted) }} maxLines={1} truncate="END" />
    </FlexWidget>
  );
}

function Aviso({ p, texto }: { p: Palette; texto?: string }) {
  return texto ? <TextWidget text={texto} style={{ fontSize: 10, color: c(p.textMuted) }} maxLines={1} truncate="END" /> : null;
}

const pad = (t: Tamanho) => (t.linhas === 1 ? 10 : 14);

// ── 1. Ely (ex-Esfera; juntou Falar e Busca) ─────────────────────────────────────────────
export function WidgetEly({ p, t, chave }: { p: Palette; t: Tamanho; chave: string }) {
  const falar = { clickAction: 'OPEN_URI', clickActionData: { uri: uriFalar(chave) } };
  const busca = (
    <FlexWidget style={{ flex: 1, height: 40, borderRadius: 20, backgroundColor: c('#FFFFFF0F'), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, flexGap: 8 }}
      clickAction="OPEN_URI" clickActionData={{ uri: 'elysium://busca' }} accessibilityLabel="Buscar ou comandar">
      <TextWidget text="⌕" style={{ fontSize: 16, color: c(p.primary) }} />
      <TextWidget text="Buscar ou comandar…" style={{ fontSize: 13, color: c(p.textMuted) }} maxLines={1} truncate="END" />
    </FlexWidget>
  );
  const chat = (
    <FlexWidget style={{ height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: c(p.primary), alignItems: 'center', justifyContent: 'center' }} clickAction="OPEN_URI" clickActionData={{ uri: 'elysium://chat' }} accessibilityLabel="Abrir o chat">
      <TextWidget text="Chat" style={{ fontSize: 13, fontWeight: 'bold', color: c(p.onPrimary) }} />
    </FlexWidget>
  );
  // 1×1 / 2×2: só a esfera (toque = falar).
  if (t.colunas === 1 || (t.colunas <= 3 && t.linhas >= 2)) {
    const lado = t.colunas === 1 ? 48 : 104;
    return (
      <FlexWidget style={{ ...cartao(p), alignItems: 'center', justifyContent: 'center', flexDirection: 'column', flexGap: 2 }} {...falar} accessibilityLabel="Falar com a Ely">
        <SvgWidget svg={svgDaEsfera(p.primary, 200)} style={{ width: lado, height: lado }} />
        {t.linhas >= 2 ? <TextWidget text="Ely" style={{ fontSize: 12, fontWeight: 'bold', color: c(p.primary), letterSpacing: 2 }} /> : null}
      </FlexWidget>
    );
  }
  // 2×1 / 3×1: esfera + "Falar com a Ely".
  if (t.colunas <= 3) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, flexGap: 10 }} {...falar} accessibilityLabel="Falar com a Ely">
        <SvgWidget svg={svgDaEsfera(p.primary, 96)} style={{ width: 34, height: 34 }} />
        <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
          <TextWidget text="Falar com a Ely" style={{ fontSize: 13, fontWeight: 'bold', color: c(p.text) }} maxLines={1} truncate="END" />
          <TextWidget text="toque e fale" style={{ fontSize: 11, color: c(p.textMuted) }} maxLines={1} />
        </FlexWidget>
      </FlexWidget>
    );
  }
  // 4×1: esfera (falar) + busca + chat.
  if (t.linhas === 1) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, flexGap: 8 }}>
        <BotaoEly p={p} chave={chave} tam={40} />
        {busca}
        {chat}
      </FlexWidget>
    );
  }
  // 4×2+: esfera grande à esquerda; busca e falar/chat à direita.
  return (
    <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', padding: 14, flexGap: 14 }}>
      <FlexWidget style={{ flexDirection: 'column', alignItems: 'center' }} {...falar} accessibilityLabel="Falar com a Ely">
        <SvgWidget svg={svgDaEsfera(p.primary, 200)} style={{ width: 92, height: 92 }} />
      </FlexWidget>
      <FlexWidget style={{ flex: 1, flexDirection: 'column', flexGap: 10 }}>
        <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>{busca}</FlexWidget>
        <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', flexGap: 8 }}>
          <FlexWidget style={{ flex: 1, height: 40, borderRadius: 20, backgroundColor: c(p.primarySoft), alignItems: 'center', justifyContent: 'center' }} {...falar} accessibilityLabel="Falar com a Ely">
            <TextWidget text="🎙  Falar" style={{ fontSize: 13, fontWeight: 'bold', color: c(p.primary) }} />
          </FlexWidget>
          {chat}
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

// ── 2. PC (ex-Estado; juntou Ações e Saúde) ──────────────────────────────────────────────
export type DadosPc = { online: boolean; cpu?: number; ram?: number; uptime?: string; quando: string; ruins?: number; pior?: string; aviso?: string };

const ACOES_PC: { id: string; icone: string; rotulo: string }[] = [
  { id: 'lock', icone: '🔒', rotulo: 'Bloquear' },
  { id: 'print', icone: '📷', rotulo: 'Print' },
  { id: 'play', icone: '⏯', rotulo: 'Play/pause' },
  { id: 'mute', icone: '🔇', rotulo: 'Mudo' },
];

export function WidgetPc({ p, t, d, chave }: { p: Palette; t: Tamanho; d: DadosPc; chave: string }) {
  const cor = c(d.online ? p.success : p.textFaint);
  const status = (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 6 }} clickAction="OPEN_URI" clickActionData={{ uri: 'elysium://pc' }}>
      <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cor }} />
      <TextWidget text={d.online ? 'PC ligado' : 'PC desligado'} style={{ fontSize: 12, fontWeight: '600', color: c(p.text) }} />
    </FlexWidget>
  );
  const numeros = (grande: boolean) => (
    <FlexWidget style={{ flexDirection: 'row', flexGap: 14, width: 'match_parent' }}>
      {([['CPU', d.cpu], ['RAM', d.ram]] as const).map(([n, v]) => (
        <FlexWidget key={n} style={{ flex: 1, flexDirection: 'column', flexGap: 3 }}>
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end', flexGap: 4 }}>
            <TextWidget text={typeof v === 'number' ? `${v}%` : '—'} style={{ fontSize: grande ? 22 : 15, fontWeight: 'bold', color: c(p.text) }} />
            <TextWidget text={n} style={{ fontSize: 10, color: c(p.textMuted) }} />
          </FlexWidget>
          <Barra p={p} valor={typeof v === 'number' ? v : 0} />
        </FlexWidget>
      ))}
    </FlexWidget>
  );
  const acoes = (
    <FlexWidget style={{ flexDirection: 'row', flexGap: 6 }}>
      {ACOES_PC.map((a) => (
        <FlexWidget key={a.id} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c(p.primarySoft), alignItems: 'center', justifyContent: 'center' }} clickAction="ACAO" clickActionData={{ acao: a.id }} accessibilityLabel={a.rotulo}>
          <TextWidget text={a.icone} style={{ fontSize: 15 }} />
        </FlexWidget>
      ))}
    </FlexWidget>
  );
  // 2×1: status e os números em uma linha.
  if (t.colunas <= 3 && t.linhas === 1) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'column', justifyContent: 'center', paddingHorizontal: 12, flexGap: 2 }} clickAction="OPEN_URI" clickActionData={{ uri: 'elysium://pc' }} accessibilityLabel="Estado do PC">
        {d.online ? status : <ForaDoAr p={p} curto />}
        <TextWidget text={d.online ? `CPU ${d.cpu ?? '—'}% · RAM ${d.ram ?? '—'}%` : `visto ${d.quando}`} style={{ fontSize: 11, color: c(p.textMuted) }} maxLines={1} />
      </FlexWidget>
    );
  }
  // 4×1: status + números à esquerda, ações à direita.
  if (t.linhas === 1) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, flexGap: 10 }}>
        <FlexWidget style={{ flex: 1, flexDirection: 'column', flexGap: 2 }} clickAction="OPEN_URI" clickActionData={{ uri: 'elysium://pc' }}>
          {d.online ? status : <ForaDoAr p={p} curto />}
          <TextWidget text={d.aviso ?? (d.online ? `CPU ${d.cpu ?? '—'}% · RAM ${d.ram ?? '—'}%` : `visto ${d.quando}`)} style={{ fontSize: 11, color: c(p.textMuted) }} maxLines={1} truncate="END" />
        </FlexWidget>
        {d.online ? acoes : null}
      </FlexWidget>
    );
  }
  // 2×2 e maiores: topo, números com barra, ligado há, saúde; ações se couber.
  return (
    <FlexWidget style={{ ...cartao(p), flexDirection: 'column', padding: pad(t), flexGap: 8 }}>
      <Topo p={p} titulo="PC" chave={chave} uri="elysium://pc" direita={d.online && d.uptime && t.colunas >= 4 ? `ligado há ${d.uptime}` : undefined} />
      {d.online ? (
        <>
          {numeros(true)}
          {t.colunas >= 4 ? acoes : <TextWidget text={d.uptime ? `ligado há ${d.uptime}` : ''} style={{ fontSize: 10, color: c(p.textMuted) }} maxLines={1} />}
          {t.colunas >= 4 && d.ruins !== undefined ? (
            <TextWidget text={!d.ruins ? 'ELYSIUM: tudo certo' : `${d.ruins} ponto${d.ruins === 1 ? '' : 's'} de atenção${d.pior ? ` · ${d.pior}` : ''}`} style={{ fontSize: 11, color: c(d.ruins ? '#E0A84A' : p.textMuted) }} maxLines={1} truncate="END" />
          ) : null}
        </>
      ) : <ForaDoAr p={p} quando={d.quando} />}
      <Aviso p={p} texto={d.aviso} />
    </FlexWidget>
  );
}

// ── 3. Clima ─────────────────────────────────────────────────────────────────────────────
/** Ícone do clima (os nomes do Feather que o PC manda) → emoji: o widget não tem fonte de ícones. */
export function emojiDoClima(icone: string): string {
  return ({ sun: '☀️', cloud: '☁️', droplet: '🌧️', zap: '⛈️', moon: '🌙' } as Record<string, string>)[icone] ?? '🌤️';
}

export type ClimaWidget = { online: boolean; cidade?: string; temperatura?: number; descricao?: string; icone?: string; max?: number; min?: number; horas?: { hora: number; temp: number; icone: string }[]; quando: string };

export function WidgetClima({ p, t, cl, chave }: { p: Palette; t: Tamanho; cl: ClimaWidget; chave: string }) {
  const abrir = { clickAction: 'OPEN_URI', clickActionData: { uri: 'elysium://inicio' } };
  const temp = cl.online && typeof cl.temperatura === 'number' ? `${Math.round(cl.temperatura)}°` : '—';
  const horas = (n: number) => (cl.online && (cl.horas?.length ?? 0) > 0 ? (
    <FlexWidget style={{ flexDirection: 'row', flexGap: 12 }}>
      {(cl.horas ?? []).slice(0, n).map((h) => (
        <FlexWidget key={String(h.hora)} style={{ flexDirection: 'column', alignItems: 'center' }}>
          <TextWidget text={`${h.hora}h`} style={{ fontSize: 10, color: c(p.textMuted) }} />
          <TextWidget text={emojiDoClima(h.icone)} style={{ fontSize: 15 }} />
          <TextWidget text={`${Math.round(h.temp)}°`} style={{ fontSize: 12, fontWeight: '600', color: c(p.primary) }} />
        </FlexWidget>
      ))}
    </FlexWidget>
  ) : null);
  // 2×1: ícone, temperatura e cidade.
  if (t.colunas <= 3 && t.linhas === 1) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, flexGap: 10 }} {...abrir} accessibilityLabel="Clima">
        <TextWidget text={cl.online ? emojiDoClima(cl.icone ?? '') : '🌤️'} style={{ fontSize: 24 }} />
        <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
          <TextWidget text={temp} style={{ fontSize: 20, fontWeight: 'bold', color: c(p.text) }} />
          <TextWidget text={cl.online ? (cl.cidade ?? cl.descricao ?? '') : 'PC desligado'} style={{ fontSize: 10, color: c(p.textMuted) }} maxLines={1} truncate="END" />
        </FlexWidget>
      </FlexWidget>
    );
  }
  const agora = (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 10, flex: 1 }} {...abrir}>
      <TextWidget text={cl.online ? emojiDoClima(cl.icone ?? '') : '🌤️'} style={{ fontSize: t.linhas === 1 ? 28 : 34 }} />
      <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
        <TextWidget text={temp} style={{ fontSize: t.linhas === 1 ? 24 : 30, fontWeight: 'bold', color: c(p.text) }} />
        <TextWidget text={cl.online ? `${cl.descricao ?? ''} · ${Math.round(cl.max ?? 0)}°/${Math.round(cl.min ?? 0)}°` : `PC desligado · visto ${cl.quando}`} style={{ fontSize: 11, color: c(p.textMuted) }} maxLines={1} truncate="END" />
      </FlexWidget>
    </FlexWidget>
  );
  // 4×1: agora à esquerda, 3 horas à direita.
  if (t.linhas === 1) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, flexGap: 10 }} accessibilityLabel="Clima">
        {agora}
        {horas(3)}
      </FlexWidget>
    );
  }
  // 2×2 / 4×2: topo com a cidade, agora, horas embaixo.
  return (
    <FlexWidget style={{ ...cartao(p), flexDirection: 'column', padding: pad(t), flexGap: 8 }} accessibilityLabel="Clima">
      <Topo p={p} titulo={cl.online && cl.cidade ? cl.cidade : 'Clima'} chave={chave} uri="elysium://inicio" />
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>{agora}</FlexWidget>
      {horas(t.colunas >= 4 ? 5 : 3)}
    </FlexWidget>
  );
}

// ── 4. Música ────────────────────────────────────────────────────────────────────────────
export type MusicaWidget = {
  online: boolean; tocando?: boolean; faixa?: string; artista?: string; aviso?: string;
  /** 01/12: de onde vem — o celular (primeiro) ou o PC. */
  fonte?: 'celular' | 'pc';
  app?: string;
  /** A capa (data URI) e a cor que manda nela. */
  arte?: string; cor?: string;
};

/** Mistura a cor com o preto (0 = preto, 1 = a cor). Pura. */
export function escurecer(hex: string, quanto: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#14141A';
  const n = parseInt(m[1], 16);
  const canal = (v: number) => Math.round(v * quanto).toString(16).padStart(2, '0');
  return `#${canal((n >> 16) & 255)}${canal((n >> 8) & 255)}${canal(n & 255)}`.toUpperCase();
}

/**
 * 01/12 — o widget de música (2×1 por padrão): capa, faixa e artista, e o play; o fundo é um degradê
 * da cor da capa (muda a cada música). Toca o que está no CELULAR; sem nada nele, o que toca no PC.
 * Mais largo, ganha anterior/próxima; mais alto, a capa cresce.
 */
export function WidgetMusica({ p, t, m }: { p: Palette; t: Tamanho; m: MusicaWidget; chave: string }) {
  const base = m.cor ?? p.primary;
  const fundo = { from: c(escurecer(base, 0.42)), to: c(escurecer(base, 0.16)), orientation: 'TL_BR' as const };
  const borda = c(corComAlfa(/^#[0-9a-f]{6}$/i.test(base) ? base : p.primary, 0.55));
  const fonte = m.fonte ?? 'pc';
  const botao = (op: string, txt: string, rot: string, principal = false) => (
    <FlexWidget key={op} style={{ width: principal ? 38 : 30, height: principal ? 38 : 30, borderRadius: principal ? 19 : 15, backgroundColor: c(principal ? '#FFFFFFEE' : '#FFFFFF22'), alignItems: 'center', justifyContent: 'center' }}
      clickAction="MIDIA" clickActionData={{ op, fonte }} accessibilityLabel={rot}>
      <TextWidget text={txt} style={{ fontSize: principal ? 15 : 12, color: c(principal ? escurecer(base, 0.35) : '#FFFFFF') }} />
    </FlexWidget>
  );
  const grande = t.linhas >= 2;
  const tamArte = grande ? 88 : 46;
  const capa = m.arte
    ? <ImageWidget image={m.arte as `data:image${string}`} imageWidth={tamArte} imageHeight={tamArte} radius={grande ? 18 : 12} />
    : (
      <FlexWidget style={{ width: tamArte, height: tamArte, borderRadius: grande ? 18 : 12, backgroundColor: c('#FFFFFF1F'), alignItems: 'center', justifyContent: 'center' }}>
        <TextWidget text="♪" style={{ fontSize: grande ? 34 : 20, color: c('#FFFFFFCC') }} />
      </FlexWidget>
    );
  const faixa = m.aviso ?? (m.faixa || (m.online ? 'Nada tocando' : 'Nada tocando agora'));
  const sub = m.faixa ? [m.artista, fonte === 'pc' ? 'no PC' : null].filter(Boolean).join(' · ') : (fonte === 'pc' && !m.online ? 'PC desligado' : 'toque play em algum app');
  const texto = (
    <FlexWidget style={{ flex: 1, flexDirection: 'column', justifyContent: 'center' }} {...(fonte === 'pc' ? { clickAction: 'OPEN_URI', clickActionData: { uri: 'elysium://pc' } } : {})}>
      <TextWidget text={faixa} style={{ fontSize: grande ? 15 : 13, fontWeight: 'bold', color: c('#FFFFFF') }} maxLines={grande ? 2 : 1} truncate="END" />
      {sub ? <TextWidget text={sub} style={{ fontSize: 11, color: c('#FFFFFFB3') }} maxLines={1} truncate="END" /> : null}
    </FlexWidget>
  );
  const tem = !!m.faixa || (fonte === 'pc' && m.online);
  const play = tem ? botao('play', m.tocando ? '⏸' : '▶', 'Tocar ou pausar', true) : null;
  const extras = t.colunas >= 3 && tem ? [botao('previous', '⏮', 'Anterior'), play, botao('skip', '⏭', 'Próxima')] : [play];
  const cartaoMusica = { height: 'match_parent' as const, width: 'match_parent' as const, backgroundGradient: fundo, borderColor: borda, borderWidth: 1, borderRadius: 24 };
  if (grande) {
    return (
      <FlexWidget style={{ ...cartaoMusica, flexDirection: 'row', alignItems: 'center', padding: 12, flexGap: 12 }}>
        {capa}
        <FlexWidget style={{ flex: 1, flexDirection: 'column', flexGap: 8 }}>
          {texto}
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 8 }}>{extras}</FlexWidget>
        </FlexWidget>
      </FlexWidget>
    );
  }
  return (
    <FlexWidget style={{ ...cartaoMusica, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, flexGap: 8 }}>
      {capa}{texto}{extras}
    </FlexWidget>
  );
}

// ── 6. Hoje (juntou Tarefas e Hábitos) ───────────────────────────────────────────────────
export type HojeWidget = {
  online: boolean; quando: string;
  saudacao?: string; frase?: string; temp?: string; proximo?: string;
  tarefas: { id: string; texto: string; quando?: string; atrasada?: boolean }[]; totalTarefas: number;
  /** 01/12: o próximo item de um plano ("🎬 Filme de hoje: …"). */
  plano?: string;
  habitos: { id: string; nome: string; feito: boolean; sequencia: number }[];
  aviso?: string;
};

export function WidgetHoje({ p, t, h, chave }: { p: Palette; t: Tamanho; h: HojeWidget; chave: string }) {
  const feitos = h.habitos.filter((x) => x.feito).length;
  const resumo = [h.totalTarefas ? `${h.totalTarefas} tarefa${h.totalTarefas === 1 ? '' : 's'}` : 'sem tarefas', h.habitos.length ? `hábitos ${feitos}/${h.habitos.length}` : ''].filter(Boolean).join(' · ');
  const abrir = { clickAction: 'OPEN_URI', clickActionData: { uri: 'elysium://hoje' } };
  if (!h.online) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'column', justifyContent: 'center', padding: pad(t), flexGap: 4 }} {...abrir}>
        {t.linhas >= 2 ? <Topo p={p} titulo="Hoje" chave={chave} /> : null}
        <ForaDoAr p={p} quando={h.quando} curto={t.colunas <= 3} />
      </FlexWidget>
    );
  }
  // 2×1 / 4×1: saudação e o resumo (tarefas, hábitos) ou o próximo compromisso.
  if (t.linhas === 1) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, flexGap: 8 }}>
        <FlexWidget style={{ flex: 1, flexDirection: 'column' }} {...abrir}>
          <TextWidget text={h.saudacao ?? 'Hoje'} style={{ fontSize: 13, fontWeight: 'bold', color: c(p.text) }} maxLines={1} truncate="END" />
          <TextWidget text={t.colunas >= 4 ? (h.proximo ? `${resumo} · ${h.proximo}` : resumo) : resumo} style={{ fontSize: 11, color: c(p.textMuted) }} maxLines={1} truncate="END" />
        </FlexWidget>
        {t.colunas >= 4 ? <BotaoEly p={p} chave={chave} tam={30} /> : null}
      </FlexWidget>
    );
  }
  const maxTarefas = t.linhas >= 3 ? 4 : 2;
  return (
    <FlexWidget style={{ ...cartao(p), flexDirection: 'column', padding: pad(t), flexGap: 5 }}>
      <Topo p={p} titulo="Hoje" direita={h.temp} chave={chave} uri="elysium://hoje" />
      <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }} {...abrir}>
        <TextWidget text={h.saudacao ?? ''} style={{ fontSize: 15, fontWeight: 'bold', color: c(p.text) }} maxLines={1} truncate="END" />
        {t.linhas >= 3 && h.frase ? <TextWidget text={h.frase} style={{ fontSize: 11, color: c(p.textMuted) }} maxLines={2} truncate="END" /> : null}
      </FlexWidget>
      {h.tarefas.slice(0, maxTarefas).map((x) => (
        <FlexWidget key={x.id} style={{ flexDirection: 'row', alignItems: 'center', flexGap: 8, width: 'match_parent', paddingVertical: 2 }}>
          <FlexWidget style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: c(p.primary) }} clickAction="TAREFA" clickActionData={{ id: x.id }} accessibilityLabel={`Concluir ${x.texto}`} />
          <TextWidget text={x.texto} style={{ fontSize: 12, color: c(p.text) }} maxLines={1} truncate="END" />
          <FlexWidget style={{ flex: 1 }} />
          <TextWidget text={x.quando ?? ''} style={{ fontSize: 10, color: c(x.atrasada ? p.error : p.textMuted) }} />
        </FlexWidget>
      ))}
      {!h.tarefas.length && h.proximo ? <TextWidget text={`🔔 ${h.proximo}`} style={{ fontSize: 12, color: c(p.text) }} maxLines={1} truncate="END" /> : null}
      {h.plano ? <TextWidget text={h.plano} style={{ fontSize: 12, color: c(p.primary) }} maxLines={1} truncate="END" /> : null}
      {h.habitos.length && t.colunas >= 3 ? (
        <FlexWidget style={{ flexDirection: 'row', flexGap: 6, width: 'match_parent' }}>
          {h.habitos.slice(0, t.colunas >= 4 ? 4 : 2).map((x) => (
            <FlexWidget key={x.id} style={{ flex: 1, height: 28, borderRadius: 14, backgroundColor: c(x.feito ? p.primary : p.primarySoft), alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}
              clickAction="HABITO" clickActionData={{ id: x.id, feito: x.feito ? '1' : '' }} accessibilityLabel={`${x.nome}${x.feito ? ', feito' : ''}`}>
              <TextWidget text={x.feito ? `✓ ${x.nome}` : x.nome} style={{ fontSize: 11, fontWeight: '600', color: c(x.feito ? p.onPrimary : p.primary) }} maxLines={1} truncate="END" />
            </FlexWidget>
          ))}
        </FlexWidget>
      ) : null}
      <Aviso p={p} texto={h.aviso} />
    </FlexWidget>
  );
}
