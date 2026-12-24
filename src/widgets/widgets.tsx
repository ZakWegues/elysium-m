import React from 'react';
import { FlexWidget, OverlapWidget, SvgWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import { svgDaEsfera } from '../lib/esferaLogica';
import { CORES_DA_CENA, LUZ_DA_CENA, type CenaPalco } from '../lib/palco';
import type { PaletaDoWidget as Palette } from './tema';
import { corComAlfa, pct, type Tamanho } from './medidas';
import { ARTES, ARTES_DO_TEMPO, tempoDaInicio } from '../lib/palcoArte';
import { anelSvg, desenho, type Desenho } from './icones';

/**
 * Os widgets do Android, reformulados (14/11): de 15 para 8, cada um mudando o que mostra com o
 * tamanho que ele tem na tela inicial (2×1, 4×1, 2×2, 4×2…). São árvores de `FlexWidget` /
 * `TextWidget` que a lib desenha num bitmap — sem estado, sem hooks. Cada clique vira um
 * `WIDGET_CLICK` no handler (`handler.tsx`) ou abre o app por deep link (`OPEN_URI`).
 *
 * Visual (23/12): cada um com a cor da sua área e os mesmos desenhos da Início; a Stark segue o
 * tema. Nada cortado: um dado grande e, no máximo, uma linha curta embaixo.
 */

const c = (s: string) => s as ColorProp;
const stark = (p: Palette) => p.familia === 'stark';
/** O véu dos botões: claro sobre a cor da área; no Básico, a cor da letra bem fraca, que lê no claro e no escuro. */
const veu = (p: Palette, a: number) => c(p.liso ? corComAlfa(p.text, a * 0.55) : corComAlfa(stark(p) ? p.primary : '#FFFFFF', a));

/** 23/12: cada widget com a cor da sua área, a mesma do destaque da Início. A Stark segue com o tema dela. */
function pintar(p: Palette, cena: CenaPalco): Palette {
  if (stark(p) || p.liso) return p;
  const [claro, , escuro] = CORES_DA_CENA[cena];
  return { ...p, surface: claro, background: escuro, text: '#FFFFFF', textMuted: '#E3E9F5', primary: LUZ_DA_CENA[cena], onPrimary: '#16181D', success: '#9BF0C0', error: '#FFC2B5' };
}

// ── peças ────────────────────────────────────────────────────────────────────────────────
/** O cartão: degradê da superfície do tema para o fundo, borda fina. */
function cartao(p: Palette) {
  return {
    height: 'match_parent' as const, width: 'match_parent' as const,
    // 07/12 (HyperOS 4): translúcido como os widgets do sistema, com a borda de luz mais clara.
    backgroundGradient: { from: c(corComAlfa(p.surface, stark(p) ? 0.8 : 1)), to: c(corComAlfa(p.liso ? p.surface : p.background, stark(p) ? 0.8 : 1)), orientation: 'TL_BR' as const },
    borderColor: c(stark(p) ? corComAlfa(p.primary, 0.45) : p.liso ? corComAlfa(p.text, 0.1) : '#FFFFFF26'),
    borderWidth: 1,
    borderRadius: stark(p) ? 18 : 26,
  };
}


const uriFalar = (chave: string) => (chave ? `elysium://falar?k=${chave}` : 'elysium://falar');

/** A esfera sobre um disco escuro: aparece em qualquer cor de fundo. */
function Esfera({ cor, lado }: { cor: string; lado: number }) {
  return (
    <FlexWidget style={{ width: lado, height: lado, borderRadius: lado / 2, backgroundGradient: { from: c('#2A2150'), to: c('#0C0920'), orientation: 'TL_BR' }, alignItems: 'center', justifyContent: 'center' }}>
      <SvgWidget svg={svgDaEsfera(cor, lado > 60 ? 200 : 96)} style={{ width: lado, height: lado }} />
    </FlexWidget>
  );
}

/** A esfera da Ely, pequena: abre o app ouvindo. */
function BotaoEly({ p, chave, tam = 26 }: { p: Palette; chave: string; tam?: number }) {
  return (
    <FlexWidget style={{ width: tam, height: tam, alignItems: 'center', justifyContent: 'center' }} clickAction="OPEN_URI" clickActionData={{ uri: uriFalar(chave) }} accessibilityLabel="Falar com a Ely">
      <Esfera cor={p.primary} lado={tam} />
    </FlexWidget>
  );
}

/** Linha de cima: título, um texto à direita e o botão da Ely. */
// ── 1. Ely (ex-Esfera; juntou Falar e Busca) ─────────────────────────────────────────────
export function WidgetEly({ p: tema, t, chave }: { p: Palette; t: Tamanho; chave: string }) {
  const p = pintar(tema, 'estudo');
  const falar = { clickAction: 'OPEN_URI', clickActionData: { uri: uriFalar(chave) } };
  const busca = (
    <FlexWidget style={{ flex: 1, height: 40, borderRadius: 20, backgroundColor: veu(p, 0.14), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, flexGap: 8 }}
      clickAction="OPEN_URI" clickActionData={{ uri: 'elysium://busca' }} accessibilityLabel="Buscar ou comandar">
      <SvgWidget svg={desenho('lupa', p.primary)} style={{ width: 18, height: 18 }} />
      <TextWidget text="Buscar" style={{ fontSize: 14, color: c(p.textMuted) }} maxLines={1} />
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
        <Esfera cor={tema.primary} lado={lado} />
        {t.linhas >= 2 ? <TextWidget text="Ely" style={{ fontSize: 15, fontWeight: 'bold', color: c(p.text) }} /> : null}
      </FlexWidget>
    );
  }
  // 2×1 / 3×1: esfera + "Falar com a Ely".
  if (t.colunas <= 3) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, flexGap: 10 }} {...falar} accessibilityLabel="Falar com a Ely">
        <Esfera cor={tema.primary} lado={46} />
        <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
          <TextWidget text="Falar com a Ely" style={{ fontSize: 15, fontWeight: 'bold', color: c(p.text) }} maxLines={2} />
        </FlexWidget>
      </FlexWidget>
    );
  }
  // 4×1: esfera (falar) + busca + chat.
  if (t.linhas === 1) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, flexGap: 8 }}>
        <BotaoEly p={tema} chave={chave} tam={48} />
        {busca}
        {chat}
      </FlexWidget>
    );
  }
  // 4×2+: esfera grande à esquerda; busca e falar/chat à direita.
  return (
    <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', padding: 14, flexGap: 14 }}>
      <FlexWidget style={{ flexDirection: 'column', alignItems: 'center' }} {...falar} accessibilityLabel="Falar com a Ely">
        <Esfera cor={tema.primary} lado={92} />
      </FlexWidget>
      <FlexWidget style={{ flex: 1, flexDirection: 'column', flexGap: 10 }}>
        <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>{busca}</FlexWidget>
        <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', flexGap: 8 }}>
          <FlexWidget style={{ flex: 1, height: 40, borderRadius: 20, backgroundColor: veu(p, 0.18), alignItems: 'center', justifyContent: 'center' }} {...falar} accessibilityLabel="Falar com a Ely">
            <TextWidget text="Falar" style={{ fontSize: 14, fontWeight: 'bold', color: c(p.text) }} />
          </FlexWidget>
          {chat}
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

// ── 2. PC (ex-Estado; juntou Ações e Saúde) ──────────────────────────────────────────────
export type DadosPc = { online: boolean; cpu?: number; ram?: number; uptime?: string; quando: string; ruins?: number; pior?: string; aviso?: string };

const ACOES_PC: { id: string; icone: Desenho; rotulo: string }[] = [
  { id: 'lock', icone: 'cadeado', rotulo: 'Bloquear' },
  { id: 'print', icone: 'camera', rotulo: 'Print' },
  { id: 'play', icone: 'tocar', rotulo: 'Tocar ou pausar' },
  { id: 'mute', icone: 'mudo', rotulo: 'Mudo' },
];

/** 23/12: o número dentro do anel, como no card do Computador. */
function Anel({ p, valor, nome, lado }: { p: Palette; valor?: number; nome: string; lado: number }) {
  const v = pct(valor);
  return (
    <OverlapWidget style={{ width: lado, height: lado }}>
      <SvgWidget svg={anelSvg(v, corComAlfa(p.textMuted, 0.25), v >= 85 ? ['#FFD0C2', '#FF8A6B'] : [p.liso ? p.primary : '#FFFFFF', p.primary])} style={{ width: lado, height: lado }} />
      <FlexWidget style={{ width: lado, height: lado, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <TextWidget text={valor === undefined ? '—' : `${v}%`} style={{ fontSize: Math.round(lado * 0.23), fontWeight: 'bold', color: c(p.text) }} />
        <TextWidget text={nome} style={{ fontSize: Math.max(9, Math.round(lado * 0.14)), color: c(p.textMuted) }} />
      </FlexWidget>
    </OverlapWidget>
  );
}

export function WidgetPc({ p: tema, t, d }: { p: Palette; t: Tamanho; d: DadosPc; chave: string }) {
  const p = pintar(tema, 'pc');
  const abrir = { clickAction: 'OPEN_URI', clickActionData: { uri: 'elysium://pc' } };
  const deitado = t.linhas === 1, largo = t.colunas >= 4;
  const aneis = (lado: number) => (
    <FlexWidget style={{ flexDirection: 'row', flexGap: deitado ? 8 : 14 }}>
      <Anel p={p} valor={d.cpu} nome="CPU" lado={lado} /><Anel p={p} valor={d.ram} nome="RAM" lado={lado} />
    </FlexWidget>
  );
  const tecla = (a: (typeof ACOES_PC)[number], cheio: boolean) => (
    <FlexWidget key={a.id} style={{ ...(cheio ? { flex: 1 } : { width: 42 }), height: 42, borderRadius: 21, backgroundColor: veu(p, 0.2), alignItems: 'center', justifyContent: 'center' }} clickAction="ACAO" clickActionData={{ acao: a.id }} accessibilityLabel={a.rotulo}>
      <SvgWidget svg={desenho(a.icone, p.text)} style={{ width: 20, height: 20 }} />
    </FlexWidget>
  );
  // Desligado (ou o recado de uma ação): o computador e uma frase curta, em qualquer tamanho.
  if (!d.online || (d.aviso && deitado)) {
    const arte = deitado ? 44 : 76;
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: deitado ? 'row' : 'column', alignItems: 'center', justifyContent: deitado ? 'flex-start' : 'center', paddingHorizontal: 14, flexGap: deitado ? 12 : 8 }} {...abrir} accessibilityLabel="Abrir o PC">
        <SvgWidget svg={ARTES.pc} style={{ width: arte, height: arte }} />
        <FlexWidget style={{ flexDirection: 'column', alignItems: deitado ? 'flex-start' : 'center', ...(deitado ? { flex: 1 } : {}) }}>
          <TextWidget text={d.aviso ?? 'PC desligado'} style={{ fontSize: 14, fontWeight: 'bold', color: c(p.text), textAlign: deitado ? 'left' : 'center' }} maxLines={2} />
          {d.aviso ? null : <TextWidget text={`às ${d.quando}`} style={{ fontSize: 12, color: c(p.textMuted) }} maxLines={1} />}
        </FlexWidget>
      </FlexWidget>
    );
  }
  if (deitado) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', justifyContent: t.colunas >= 3 ? 'space-between' : 'center', paddingHorizontal: 12 }} {...abrir} accessibilityLabel="Abrir o PC">
        {aneis(54)}
        {t.colunas >= 3 ? <FlexWidget style={{ flexDirection: 'row', flexGap: 6 }}>{ACOES_PC.slice(0, largo ? 3 : 1).map((a) => tecla(a, false))}</FlexWidget> : null}
      </FlexWidget>
    );
  }
  // 2×2 e maiores: os anéis, as ações embaixo e, na alta, a saúde do ELYSIUM.
  return (
    <FlexWidget style={{ ...cartao(p), flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: 14 }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', justifyContent: largo ? 'space-between' : 'center', width: 'match_parent' }} {...abrir} accessibilityLabel="Abrir o PC">
        {largo ? <SvgWidget svg={ARTES.pc} style={{ width: 80, height: 80 }} /> : null}
        {aneis(largo ? 76 : 56)}
      </FlexWidget>
      {d.aviso ? <TextWidget text={d.aviso} style={{ fontSize: 13, fontWeight: 'bold', color: c(p.text) }} maxLines={2} />
        : t.linhas >= 3 && d.ruins !== undefined ? <TextWidget text={!d.ruins ? 'Tudo certo' : d.ruins === 1 ? '1 aviso' : `${d.ruins} avisos`} style={{ fontSize: 13, fontWeight: 'bold', color: c(d.ruins ? (p.liso ? p.primary : '#FFD98A') : p.success) }} maxLines={1} /> : null}
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', flexGap: 6 }}>{ACOES_PC.slice(0, largo ? 4 : 3).map((a) => tecla(a, true))}</FlexWidget>
    </FlexWidget>
  );
}

// ── 3. Clima ─────────────────────────────────────────────────────────────────────────────
/** Ícone do clima (os nomes do Feather que o PC manda) → emoji: o widget não tem fonte de ícones. */
export function emojiDoClima(icone: string): string {
  return icone === 'sun' ? '☀️' : icone === 'droplet' ? '🌧️' : icone === 'zap' ? '⛈️' : icone === 'cloud' ? '☁️' : '🌤️';
}

export type ClimaWidget = { online: boolean; cidade?: string; temperatura?: number; descricao?: string; icone?: string; max?: number; min?: number; horas?: { hora: number; temp: number; icone: string; chuva?: boolean }[]; nascer?: string; porDoSol?: string; quando: string };

/**
 * O tempo desenhado, na cor da hora, igual ao card da Início (23/12). Cresce para os lados e para
 * baixo: 1 linha = desenho, temperatura e as horas que couberem; 2 ou mais = o desenho grande.
 */
export function WidgetClima({ p, t, cl }: { p: Palette; t: Tamanho; cl: ClimaWidget; chave: string }) {
  // 02/12: abre a página de clima do app.
  const abrir = { clickAction: 'OPEN_URI', clickActionData: { uri: 'elysium://clima' } };
  const agora = new Date(), min = agora.getHours() * 60 + agora.getMinutes(), falta = cl.temperatura === undefined;
  const tempo = falta ? { arte: 'nuvem' as const, cores: ['#7FA6D2', '#5079AB', '#30527F'] as const } : tempoDaInicio(cl.icone ?? '', cl.descricao ?? '', min, cl.nascer, cl.porDoSol);
  const cheio = { height: 'match_parent' as const, width: 'match_parent' as const, borderRadius: 26 };
  const B = c(p.liso ? p.text : '#FFFFFF'), F = c(p.liso ? p.textMuted : '#FFFFFFDB');
  const baixa = t.linhas === 1, estreita = t.colunas <= 2;
  const graus = `${Math.round(cl.temperatura ?? 0)}°`, faixa = `${Math.round(cl.max ?? cl.temperatura ?? 0)}° · ${Math.round(cl.min ?? cl.temperatura ?? 0)}°`;
  const descricao = (cl.descricao ?? '').replace(/^./, (x) => x.toUpperCase());
  const desenhoDoTempo = (lado: number) => <SvgWidget svg={ARTES_DO_TEMPO[tempo.arte]} style={{ width: lado, height: lado }} />;
  const horas = (n: number, lado: number) => (cl.horas ?? []).slice(0, n).map((h) => (
    <FlexWidget key={String(h.hora)} style={{ flexDirection: 'column', alignItems: 'center', flexGap: 1 }}>
      <TextWidget text={`${h.hora}h`} style={{ fontSize: 11, color: F }} />
      <SvgWidget svg={ARTES_DO_TEMPO[tempoDaInicio(h.icone, h.chuva ? 'chuva' : '', h.hora * 60, cl.nascer, cl.porDoSol).arte]} style={{ width: lado, height: lado }} />
      <TextWidget text={`${Math.round(h.temp)}°`} style={{ fontSize: 13, fontWeight: 'bold', color: B }} />
    </FlexWidget>
  ));
  const numero = (fonte: number, comDescricao: boolean) => (
    <FlexWidget style={{ flexDirection: 'column' }}>
      <TextWidget text={graus} style={{ fontSize: fonte, fontWeight: 'bold', color: B }} />
      {comDescricao && descricao ? <TextWidget text={descricao} style={{ fontSize: 13, fontWeight: 'bold', color: B }} maxLines={2} /> : null}
      <TextWidget text={faixa} style={{ fontSize: 12, color: F }} maxLines={1} />
    </FlexWidget>
  );
  const dentro = falta ? (
    <FlexWidget style={{ ...cheio, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, flexGap: 10 }}>
      {desenhoDoTempo(46)}<TextWidget text="Ver o tempo" style={{ fontSize: 14, fontWeight: 'bold', color: B }} maxLines={2} />
    </FlexWidget>
  ) : baixa ? (
    <FlexWidget style={{ ...cheio, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: estreita ? 12 : 16 }}>
      {estreita ? <>{numero(26, false)}{desenhoDoTempo(46)}</> : <>{desenhoDoTempo(50)}{numero(28, false)}{horas(t.colunas >= 4 ? 3 : 2, 24)}</>}
    </FlexWidget>
  ) : (
    <FlexWidget style={{ ...cheio, flexDirection: 'column', justifyContent: 'space-between', padding: 16 }}>
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', justifyContent: 'space-between' }}>
        {numero(t.linhas >= 3 ? 52 : t.colunas >= 4 ? 40 : 34, t.colunas >= 4 || t.linhas >= 3)}{desenhoDoTempo(t.colunas >= 4 ? (t.linhas >= 3 ? 118 : 84) : 62)}
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', justifyContent: 'space-between' }}>{horas(t.colunas >= 4 ? 5 : 3, t.linhas >= 3 ? 30 : 22)}</FlexWidget>
    </FlexWidget>
  );
  return (
    <OverlapWidget style={cheio} {...abrir} accessibilityLabel={falta ? 'Ver o tempo' : `${graus}, ${descricao}. Abrir a previsão`}>
      {p.liso ? <FlexWidget style={cartao(p)} /> : <FlexWidget style={{ ...cheio, backgroundGradient: { from: c(tempo.cores[0]), to: c(tempo.cores[2]), orientation: 'TL_BR' } }} />}
      {p.liso ? null : <FlexWidget style={{ ...cheio, backgroundGradient: { from: c('#FFFFFF2E'), to: c('#FFFFFF00'), orientation: 'TR_BL' }, borderWidth: 1, borderColor: c('#FFFFFF33') }} />}
      {dentro}
    </OverlapWidget>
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

export function WidgetHoje({ p: tema, t, h, chave }: { p: Palette; t: Tamanho; h: HojeWidget; chave: string }) {
  const p = pintar(tema, 'dia');
  const abrir = { clickAction: 'OPEN_URI', clickActionData: { uri: 'elysium://hoje' } };
  const d = new Date(), semana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][d.getDay()]!, estreita = t.colunas <= 2;
  const dia = (fonte: number) => (
    <FlexWidget style={{ flexDirection: 'column', alignItems: 'center' }} {...abrir}>
      <TextWidget text={semana} style={{ fontSize: 12, fontWeight: 'bold', color: c(p.primary) }} />
      <TextWidget text={String(d.getDate())} style={{ fontSize: fonte, fontWeight: 'bold', color: c(p.text) }} />
    </FlexWidget>
  );
  const vazio = h.online ? 'Dia livre' : 'Ver o dia', primeira = h.tarefas[0];
  // 1 linha: o dia e o que vem agora; tocar no círculo conclui.
  if (t.linhas === 1) {
    return (
      <FlexWidget style={{ ...cartao(p), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, flexGap: 12 }}>
        {dia(24)}
        <FlexWidget style={{ flex: 1, flexDirection: 'column' }} {...abrir}>
          <TextWidget text={h.aviso ?? h.proximo ?? primeira?.texto ?? vazio} style={{ fontSize: estreita ? 12 : 14, fontWeight: 'bold', color: c(p.text) }} maxLines={2} />
        </FlexWidget>
        {t.colunas >= 4 ? <BotaoEly p={tema} chave={chave} tam={40} /> : null}
      </FlexWidget>
    );
  }
  const tarefas = h.tarefas.slice(0, t.linhas >= 3 ? 4 : 2), habitos = t.colunas >= 3 && t.linhas >= 3 ? h.habitos.slice(0, 3) : [];
  return (
    <FlexWidget style={{ ...cartao(p), flexDirection: 'row', padding: estreita ? 12 : 16, flexGap: 14 }}>
      {estreita ? null : (
        <FlexWidget style={{ height: 'match_parent', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' }}>{dia(34)}<BotaoEly p={tema} chave={chave} tam={44} /></FlexWidget>
      )}
      <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'center', flexGap: 8 }}>
        {h.aviso ? <TextWidget text={h.aviso} style={{ fontSize: 13, fontWeight: 'bold', color: c(p.primary) }} maxLines={2} /> : null}
        {tarefas.map((x) => (
          <FlexWidget key={x.id} style={{ flexDirection: 'row', alignItems: 'center', flexGap: 10, width: 'match_parent' }}>
            <FlexWidget style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: c(p.primary) }} clickAction="TAREFA" clickActionData={{ id: x.id }} accessibilityLabel={`Concluir ${x.texto}`} />
            <FlexWidget style={{ flex: 1, flexDirection: 'column' }} {...abrir}>
              <TextWidget text={x.texto} style={{ fontSize: estreita ? 12.5 : 14, color: c(p.text) }} maxLines={estreita ? 3 : 2} />
              {x.quando ? <TextWidget text={x.quando} style={{ fontSize: 11, fontWeight: 'bold', color: c(x.atrasada ? p.error : p.textMuted) }} maxLines={1} /> : null}
            </FlexWidget>
          </FlexWidget>
        ))}
        {!tarefas.length && !h.aviso ? (
          <FlexWidget style={{ flexDirection: 'column', flexGap: 4 }} {...abrir}>
            {estreita ? null : <SvgWidget svg={h.proximo ? ARTES.calendario : ARTES.sol} style={{ width: 54, height: 54 }} />}
            <TextWidget text={h.proximo ?? h.plano ?? vazio} style={{ fontSize: 15, fontWeight: 'bold', color: c(p.text) }} maxLines={3} />
          </FlexWidget>
        ) : null}
        {habitos.length ? (
          <FlexWidget style={{ flexDirection: 'column', flexGap: 6, width: 'match_parent' }}>
            {habitos.map((x) => (
              <FlexWidget key={x.id} style={{ height: 34, width: 'match_parent', borderRadius: 17, backgroundColor: c(x.feito ? p.primary : veu(p, 0.2)), flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, flexGap: 8 }}
                clickAction="HABITO" clickActionData={{ id: x.id, feito: x.feito ? '1' : '' }} accessibilityLabel={`${x.nome}${x.feito ? ', feito' : ''}`}>
                {x.feito ? <SvgWidget svg={desenho('feito', p.onPrimary)} style={{ width: 16, height: 16 }} /> : null}
                <TextWidget text={x.nome} style={{ fontSize: 13, fontWeight: 'bold', color: c(x.feito ? p.onPrimary : p.primary) }} maxLines={1} />
              </FlexWidget>
            ))}
          </FlexWidget>
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}
