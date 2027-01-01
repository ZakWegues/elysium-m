import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icone, type NomeDeIcone } from '../Icone';
import { lerAcesso } from '../../lib/lumeFlutuante';
import type { PeleDoLume } from '../../lib/lumeRegras';
import { Text } from '../ui';
import type { ConversaDoLume } from './useConversaDoLume';

/** A parte de baixo, igual na cápsula e na tela cheia: Sim/Não quando ele pergunta, campo, microfone e Parar. */
export function Controles({ c, pele, focar = false, inicio = '' }: { c: ConversaDoLume; pele: PeleDoLume; focar?: boolean; inicio?: string }) {
  const [texto, setTexto] = useState(inicio);
  const [acesso] = useState(lerAcesso);
  const mandar = () => { const t = texto; setTexto(''); Keyboard.dismiss(); void c.mandar(t); };
  if (c.estado?.confirma) {
    return (
      <View style={styles.linha}>
        <Resposta rotulo="Não" pele={pele} onPress={() => c.responder(false)} />
        <Resposta rotulo="Sim, pode" pele={pele} cheio onPress={() => c.responder(true)} />
      </View>
    );
  }
  const ouvindo = c.fase === 'ouvindo';
  return (
    <View style={styles.linha}>
      <TextInput value={texto} onChangeText={setTexto} autoFocus={focar} onSubmitEditing={mandar} returnKeyType="send"
        placeholder={c.estado?.pergunta ? 'Responda aqui' : c.trabalhando ? 'Corrigir: "não, o outro"' : acesso.ligado && acesso.noCelular ? 'O que eu faço no celular?' : 'O que eu faço no PC?'} placeholderTextColor={pele.fraco}
        accessibilityLabel="Pedido ao Lume" style={[styles.campo, { backgroundColor: pele.campo, color: pele.texto }]} />
      {texto.trim()
        ? <Redondo icone="arrow-up" rotulo="Mandar" pele={pele} cheio onPress={mandar} />
        : c.trabalhando
          ? <Redondo icone="square" rotulo="Parar o Lume" pele={pele} parar onPress={c.parar} />
          : c.aoVivo ? <Redondo icone="square" rotulo="Desligar a conversa ao vivo" pele={pele} parar onPress={c.alternarAoVivo} />
          : <Redondo icone={ouvindo ? 'arrow-up' : 'mic'} rotulo={ouvindo ? 'Mandar o que falei' : 'Falar com o Lume'} pele={pele} cheio ocupado={c.fase === 'pensando'} onPress={c.microfone} />}
    </View>
  );
}

function Resposta({ rotulo, pele, cheio, onPress }: { rotulo: string; pele: PeleDoLume; cheio?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.botao, { backgroundColor: cheio ? pele.destaque : pele.campo, opacity: pressed ? 0.8 : 1 }]}>
      <Text color={cheio ? pele.sobreDestaque : pele.texto} style={{ fontWeight: '700' }}>{rotulo}</Text>
    </Pressable>
  );
}

/** Liga e desliga a conversa ao vivo: ele fala enquanto o Lume faz. */
export function BotaoAoVivo({ c, pele, tamanho }: { c: ConversaDoLume; pele: PeleDoLume; tamanho: number }) {
  return <Redondo icone="radio" rotulo={c.aoVivo ? 'Desligar a conversa ao vivo' : 'Conversar ao vivo'} pele={pele} cheio={c.aoVivo} tamanho={tamanho} onPress={c.alternarAoVivo} />;
}

/** Qual tela ele vê durante a conversa. Só existe com ela aberta, e começa sempre em "Nada". */
export function OlhoDoLume({ c, pele }: { c: ConversaDoLume; pele: PeleDoLume }) {
  const [acesso] = useState(lerAcesso);
  if (!c.aoVivo || (!c.podeOlhar && !c.olho)) return null;
  const lados = ([['', 'Nada'], ['pc', 'PC'], ['celular', 'Celular']] as const).filter(([v]) => v !== 'celular' || acesso.ligado);
  return (
    <View style={styles.linha}>
      <Text color={pele.texto} style={{ fontWeight: '600' }}>Ele vê</Text>
      <View style={[styles.troca, { backgroundColor: pele.campo }]} accessibilityRole="radiogroup" accessibilityLabel="Qual tela o Lume vê">
        {lados.map(([v, nome]) => (
          <Pressable key={nome} onPress={() => c.mostrar(v)} accessibilityRole="radio" accessibilityState={{ selected: c.olho === v }}
            style={[styles.lado, c.olho === v && { backgroundColor: v ? '#1F8F55' : pele.destaque }]}>
            <Text color={c.olho === v ? (v ? '#FFFFFF' : pele.sobreDestaque) : pele.texto} style={{ fontWeight: '700' }}>{nome}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Redondo({ icone, rotulo, pele, cheio, parar, ocupado, tamanho = 50, onPress }: { icone: NomeDeIcone; rotulo: string; pele: PeleDoLume; cheio?: boolean; parar?: boolean; ocupado?: boolean; tamanho?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={ocupado} accessibilityRole="button" accessibilityLabel={rotulo} hitSlop={tamanho < 44 ? 6 : 0}
      style={({ pressed }) => ({ width: tamanho, height: tamanho, borderRadius: tamanho / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: parar ? '#E5484D' : cheio ? pele.destaque : pele.campo, opacity: ocupado ? 0.5 : pressed ? 0.8 : 1 })}>
      <Icone name={icone} size={tamanho * 0.42} color={parar ? '#FFFFFF' : cheio ? pele.sobreDestaque : pele.texto} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  campo: { flex: 1, height: 50, borderRadius: 25, paddingHorizontal: 18, fontSize: 16 },
  troca: { flex: 1, flexDirection: 'row', borderRadius: 25, padding: 3 },
  lado: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  botao: { flex: 1, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
});
