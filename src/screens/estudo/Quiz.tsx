import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Markdown } from '../../components/Markdown';
import { Button, Card, ConfirmDialog, IconButton, ListGroup, ProgressBar, SectionHeader, StatTile, Text, Toque } from '../../components/ui';
import { definirSessao, type SessaoAtiva } from '../../lib/estudoLocal';
import { corrigir, MATERIAS, pct, temaDe } from '../../lib/estudoSessao';
import { haptica } from '../../lib/haptica';
import { useTheme } from '../../theme';
import { raioDe } from '../../theme/tokens';
import type { Nav } from './nav';

const LETRAS = 'ABCDE';

/**
 * As questões. Treino: escolhe, responde, vê a explicação na hora. Simulado: um relógio só para a prova
 * inteira, dá para pular e voltar, e a correção vem no fim, como no dia.
 */
export function Quiz({ nav, sessao: s, aoMudar, aoCorrigir }: { nav: Nav; sessao: SessaoAtiva; aoMudar: () => void; aoCorrigir: () => void }) {
  const { palette } = useTheme();
  const q = s.questoes[s.i]!;
  const respondida = q.id in s.resp;
  const corrige = s.fimEm === null;
  const [sel, setSel] = useState<number | null>(s.resp[q.id] ?? null);
  const [entregar, setEntregar] = useState(false);
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => { setSel(s.resp[q.id] ?? null); }, [q.id]);
  useEffect(() => { if (s.fimEm === null) return; const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, [s.fimEm]);

  const emBranco = s.questoes.filter((x) => s.resp[x.id] == null).length;
  /** No simulado, o que ficou em branco conta como erro. */
  const fechar = () => { if (!corrige) definirSessao({ ...s, resp: Object.fromEntries(s.questoes.map((x) => [x.id, s.resp[x.id] ?? null])) }); nav.terminar(); };
  const resta = s.fimEm === null ? 0 : Math.max(0, Math.ceil((s.fimEm - agora) / 1000));
  useEffect(() => { if (s.fimEm !== null && resta === 0) { nav.avisar('O tempo acabou.'); fechar(); } }, [resta === 0]);

  const ultima = s.i + 1 >= s.questoes.length;
  const mover = (i: number) => { definirSessao({ ...s, i }); aoMudar(); };
  const marcar = (j: number) => {
    if (corrige) { void haptica.tique(); setSel(j); return; }
    void haptica.tique(); setSel(j);
    definirSessao({ ...s, resp: { ...s.resp, [q.id]: j } });
  };
  const mostrou = corrige && respondida;

  return (
    <>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text variant="caption" style={{ flex: 1 }} numberOfLines={1}>{temaDe(q.tema)?.nomeMateria} · {s.i + 1} de {s.questoes.length}</Text>
          {!corrige && <Text variant="numero" color={resta <= 300 ? palette.error : palette.text} style={{ fontSize: 17 }} accessibilityLabel={`Faltam ${Math.ceil(resta / 60)} minutos`}>{resta >= 3600 ? `${Math.floor(resta / 3600)}:` : ''}{String(Math.floor((resta % 3600) / 60)).padStart(2, '0')}:{String(resta % 60).padStart(2, '0')}</Text>}
        </View>
        <ProgressBar area="estudo" valor={(s.i + (mostrou ? 1 : 0)) / s.questoes.length} rotulo="Progresso" />
      </View>

      <Markdown texto={q.e} cor={palette.text} />

      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {q.a.map((a, j) => {
          const certa = mostrou && j === q.c;
          const errada = mostrou && j === s.resp[q.id] && j !== q.c;
          const on = !mostrou && j === sel;
          return (
            <Toque key={j} disabled={mostrou} escala={0.99} onPress={() => marcar(j)} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: mostrou }} accessibilityLabel={`${LETRAS[j]}: ${a}${certa ? '. Certa' : errada ? '. Sua resposta, errada' : ''}`}
              style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 52, paddingVertical: 10, paddingHorizontal: 14, borderRadius: raioDe.campo, borderWidth: certa || errada || on ? 1.5 : 1, borderColor: certa ? palette.success : errada ? palette.error : on ? palette.primary : palette.border, backgroundColor: certa ? palette.successSoft : errada ? palette.errorSoft : palette.surface, opacity: mostrou && !certa && !errada ? 0.55 : 1 }}>
              <Text variant="label" color={certa ? palette.success : errada ? palette.error : on ? palette.primary : palette.textMuted}>{LETRAS[j]}</Text>
              <View style={{ flex: 1 }}><Markdown texto={a} cor={palette.text} /></View>
              {(certa || errada) && <Feather name={certa ? 'check' : 'x'} size={18} color={certa ? palette.success : palette.error} />}
            </Toque>
          );
        })}
      </View>

      {mostrou && (
        <Card style={{ gap: 6 }} accessibilityLiveRegion="polite">
          <Text variant="bodyStrong" color={s.resp[q.id] === q.c ? palette.success : palette.error}>{s.resp[q.id] === q.c ? 'Certa' : `Era a ${LETRAS[q.c]}`}</Text>
          <Markdown texto={q.x} cor={palette.text} />
        </Card>
      )}

      {corrige ? (
        mostrou
          ? <Button size="g" largo title={ultima ? 'Ver o resultado' : 'Próxima'} onPress={() => (ultima ? fechar() : mover(s.i + 1))} />
          : <Button size="g" largo title="Responder" disabled={sel === null} onPress={() => { void (sel === q.c ? haptica.sucesso() : haptica.erro()); definirSessao({ ...s, resp: { ...s.resp, [q.id]: sel } }); aoCorrigir(); }} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <IconButton icone="chevron-left" rotulo="Questão anterior" fundo desligado={s.i === 0} onPress={() => mover(s.i - 1)} />
          <View style={{ flex: 1 }}><Button size="g" largo title={ultima ? 'Entregar' : respondida ? 'Próxima' : 'Pular'} variant={ultima || respondida ? 'primary' : 'secondary'} onPress={() => (ultima ? setEntregar(true) : mover(s.i + 1))} /></View>
          {!ultima && <Button title="Entregar" variant="ghost" size="p" onPress={() => setEntregar(true)} />}
        </View>
      )}
      <ConfirmDialog visivel={entregar} perigo={false} titulo="Entregar o simulado?" confirmar="Entregar" cancelar="Continuar respondendo" onCancelar={() => setEntregar(false)} onConfirmar={fechar}
        texto={emBranco ? `${emBranco === 1 ? 'Falta 1 questão' : `Faltam ${emBranco} questões`}. Em branco conta como erro.` : 'Você respondeu todas.'} />
    </>
  );
}

/** O resultado: a nota, por matéria e a correção do que errou. */
export function Resultado({ nav, sessao: s, fim }: { nav: Nav; sessao: SessaoAtiva; fim: number }) {
  const { palette } = useTheme();
  const feita = corrigir(s, s.resp, fim);
  const n = feita.respostas.length; const ok = feita.respostas.filter((r) => r.acertou).length;
  const min = Math.max(1, Math.round((Math.min(fim, s.fimEm ?? fim) - s.inicio) / 60_000));
  const erradas = s.questoes.filter((q) => q.id in s.resp && s.resp[q.id] !== q.c);
  const mats = MATERIAS.map((m) => { const r = feita.respostas.filter((x) => temaDe(x.tema)?.materia === m.id); return { nome: m.nome, n: r.length, ok: r.filter((x) => x.acertou).length }; }).filter((m) => m.n);
  const tema = s.tipo === 'tema' ? temaDe(s.questoes[0]!.tema) : undefined;
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text variant="caption">{s.titulo}</Text>
        <Text variant="display" accessibilityRole="header">{ok} de {n}</Text>
      </View>
      <Card style={{ flexDirection: 'row', gap: 12 }}>
        <StatTile valor={pct(ok, n)} rotulo="Acerto" destaque />
        <StatTile valor={min > 600 ? '–' : `${min} min`} rotulo="Tempo" />
        <StatTile valor={String(erradas.length)} rotulo={erradas.length === 1 ? 'Cartão novo' : 'Cartões'} />
      </Card>

      {mats.length > 1 && (
        <View style={{ gap: 10 }}>
          <SectionHeader titulo="Por matéria" />
          <ListGroup>{mats.map((m, i) => <LinhaDeAcerto key={m.nome} nome={m.nome} ok={m.ok} n={m.n} divisor={i > 0} />)}</ListGroup>
        </View>
      )}

      <Button size="g" largo title="Concluir" onPress={nav.voltar} />
      {s.tipo === 'matematica' && <Button largo variant="secondary" title="Outra série" onPress={() => nav.trocarPor({ nome: 'matematica' })} />}
      {tema && erradas.length > 0 && <Button largo variant="secondary" title="Reler o resumo" onPress={() => nav.trocarPor({ nome: 'tema', id: tema.id })} />}

      {erradas.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionHeader titulo="O que você errou" />
          {erradas.map((q) => (
            <Card key={q.id} style={{ gap: 10 }}>
              <Markdown texto={q.e} cor={palette.text} />
              <View style={{ gap: 4 }}>
                <Text variant="caption" color={palette.error}>{s.resp[q.id] == null ? 'Em branco' : `Você: ${LETRAS[s.resp[q.id]!]}) ${q.a[s.resp[q.id]!]}`}</Text>
                <Text variant="bodyStrong" color={palette.success}>Certa: {LETRAS[q.c]}) {q.a[q.c]!.replace(/\*/g, '')}</Text>
              </View>
              <Markdown texto={q.x} cor={palette.textMuted} />
            </Card>
          ))}
        </View>
      )}
    </>
  );
}

/** Nome, barra e "62% · 21". */
export function LinhaDeAcerto({ nome, ok, n, divisor }: { nome: string; ok: number; n: number; divisor?: boolean }) {
  const { palette } = useTheme();
  return (
    <View style={{ paddingVertical: 12, gap: 8, borderTopWidth: divisor ? 1 : 0, borderTopColor: palette.divisor }} accessible accessibilityLabel={`${nome}: ${ok} de ${n}`}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>{nome}</Text>
        <Text variant="caption" style={{ fontVariant: ['tabular-nums'] }}><Text variant="label">{pct(ok, n)}</Text> · {ok} de {n}</Text>
      </View>
      <ProgressBar area="estudo" valor={ok / Math.max(1, n)} />
    </View>
  );
}
