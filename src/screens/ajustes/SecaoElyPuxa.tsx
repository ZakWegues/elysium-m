import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { GostoDaFala } from '../../components/chat/GostoDaFala';
import { ListGroup, ListRow, SectionHeader, SegmentedControl, Text, TextField, Toque } from '../../components/ui';
import { avisar } from '../../lib/aviso';
import { errMessage } from '../../lib/errors';
import type { ControleDosAvisos } from '../../lib/iniciativas';
import type { Pairing } from '../../lib/pairing';
import { callRpc } from '../../lib/rpc';
import { erroDe } from '../../lib/textos';
import { useTheme } from '../../theme';

const VEZES = ['0', '1', '2', '3', '4', '5', '6'].map((id) => ({ id, rotulo: id === '0' ? 'Nunca' : id }));

/**
 * 21/12 — "Ely puxa conversa": quantas vezes por dia, sobre o quê, assuntos bloqueados e o que ela
 * falou por último. Vale no PC e no celular (quem decide é o PC). PC antigo ou desligado: não aparece.
 */
export function SecaoElyPuxa({ pairing }: { pairing: Pairing }) {
  const { palette, tokens } = useTheme();
  const [c, setC] = useState<ControleDosAvisos | null>(null);
  const [novo, setNovo] = useState('');
  useEffect(() => {
    let vivo = true;
    callRpc(pairing, 'iniciativas.get', {}, { timeoutMs: 8000 }).then((r) => { if (vivo) setC(r.controle); }).catch(() => {});
    return () => { vivo = false; };
  }, [pairing]);
  if (!c) return null;

  async function salvar(agora: Partial<ControleDosAvisos>, mudanca: Record<string, unknown>) {
    const antes = c!;
    setC({ ...antes, ...agora });
    try { setC((await callRpc(pairing, 'iniciativas.salvar', mudanca)).controle); }
    catch (e) { setC(antes); avisar(erroDe('salvar', errMessage(e))); }
  }
  const assuntos = (lista: string[]) => void salvar({ semAssuntos: lista }, { semAssuntos: lista });

  return (
    <View style={{ gap: tokens.spacing.sm }}>
      <SectionHeader titulo="Ely puxa conversa" />
      <SegmentedControl opcoes={VEZES} valor={String(c.porDia)} rotulo="Quantas vezes por dia" onChange={(v) => void salvar({ porDia: Number(v) }, { porDia: Number(v) })} />
      <Text variant="caption">
        {c.porDia ? `Por dia, no máximo. Hoje ela já falou ${c.hoje === 1 ? '1 vez' : `${c.hoje} vezes`}. Nunca de noite, em jogo ou no foco.` : 'Ela só responde quando você chama.'}
      </Text>
      {c.porDia ? (
        <>
          <ListGroup>
            {c.tipos.map((t, i) => (
              <ListRow key={t.tipo} titulo={t.rotulo} acessorio="switch" ligado={t.ligado} divisor={i > 0}
                onToggle={(v) => void salvar({ tipos: c.tipos.map((x) => (x.tipo === t.tipo ? { ...x, ligado: v } : x)) }, { tipo: t.tipo, ligado: v })} />
            ))}
          </ListGroup>
          <TextField rotulo="Assuntos que não quero" value={novo} onChangeText={setNovo} maxLength={40} placeholder="Ex.: futebol" returnKeyType="done" submitBehavior="submit"
            onSubmitEditing={() => { const a = novo.trim(); if (a) { setNovo(''); assuntos([...c.semAssuntos, a]); } }} />
          {c.semAssuntos.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {c.semAssuntos.map((a) => (
                <Toque key={a} onPress={() => assuntos(c.semAssuntos.filter((x) => x !== a))} haptico="tique" accessibilityRole="button" accessibilityLabel={`Liberar ${a}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingLeft: 14, paddingRight: 12, borderRadius: 20, backgroundColor: palette.selecao }}>
                  <Text variant="label" color={palette.text}>{a}</Text>
                  <Feather name="x" size={14} color={palette.textMuted} />
                </Toque>
              ))}
            </View>
          ) : null}
          {c.recentes.length ? (
            <>
              <SectionHeader titulo="O que ela falou" />
              <ListGroup>
                {c.recentes.map((r, i) => (
                  <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: palette.divisor }}>
                    <Text variant="body" style={{ flex: 1 }} numberOfLines={3}>{r.texto}</Text>
                    <GostoDaFala pairing={pairing} id={r.id} op={r.op} assunto={r.assunto} aoMudar={setC} />
                  </View>
                ))}
              </ListGroup>
            </>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
