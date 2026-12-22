import { useState } from 'react';
import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { avisar } from '../../lib/aviso';
import { errMessage } from '../../lib/errors';
import type { ControleDosAvisos } from '../../lib/iniciativas';
import type { Pairing } from '../../lib/pairing';
import { callRpc } from '../../lib/rpc';
import { erroDe } from '../../lib/textos';
import { useTheme } from '../../theme';
import { Button, Toque } from '../ui';

/**
 * 21/12 — Gostei / Não gostei de uma vez em que a Ely falou primeiro. Não gostou de uma novidade:
 * aparece o botão que bloqueia só aquele assunto.
 */
export function GostoDaFala({ pairing, id, op, assunto, aoMudar }: {
  pairing: Pairing; id: string; op?: 'gostou' | 'nao'; assunto?: string; aoMudar?: (c: ControleDosAvisos) => void;
}) {
  const { palette } = useTheme();
  const [marcado, setMarcado] = useState(op);
  const [bloquear, setBloquear] = useState<{ assunto: string; atuais: string[] } | null>(null);

  async function opinar(gostou: boolean) {
    const antes = marcado;
    setMarcado(gostou ? 'gostou' : 'nao');
    try {
      const r = await callRpc(pairing, 'iniciativas.opinar', { id, gostou });
      const tema = assunto ?? r.controle.recentes.find((x) => x.id === id)?.assunto;
      setBloquear(!gostou && tema && !r.controle.semAssuntos.includes(tema) ? { assunto: tema, atuais: r.controle.semAssuntos } : null);
      avisar(r.fala);
      aoMudar?.(r.controle);
    } catch (e) { setMarcado(antes); avisar(erroDe('anotar', errMessage(e))); }
  }

  async function bloquearAssunto() {
    if (!bloquear) return;
    try {
      const r = await callRpc(pairing, 'iniciativas.salvar', { semAssuntos: [...bloquear.atuais, bloquear.assunto] });
      setBloquear(null);
      avisar(`Certo, nada mais sobre ${bloquear.assunto}.`);
      aoMudar?.(r.controle);
    } catch (e) { avisar(erroDe('bloquear', errMessage(e))); }
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
      {([['gostou', 'thumbs-up', 'Gostei, pode falar mais disso'], ['nao', 'thumbs-down', 'Não gostei, falar menos disso']] as const).map(([v, icone, rotulo]) => {
        const on = marcado === v;
        return (
          <Toque key={v} onPress={() => void opinar(v === 'gostou')} haptico="tique" accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={rotulo}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name={icone} size={17} color={on ? (v === 'gostou' ? palette.success : palette.error) : palette.textMuted} />
          </Toque>
        );
      })}
      {bloquear ? <Button title={`Nunca sobre ${bloquear.assunto}`} variant="secondary" size="p" onPress={() => void bloquearAssunto()} /> : null}
    </View>
  );
}
