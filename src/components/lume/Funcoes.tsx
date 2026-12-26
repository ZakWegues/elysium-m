import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Icone, type NomeDeIcone } from '../Icone';
import { LinearGradient } from 'expo-linear-gradient';
import { haptica } from '../../lib/haptica';
import { lerAcesso, mudarOnde } from '../../lib/lumeFlutuante';
import { JOGOS_DO_LUME, pedidoDeJogo, type PeleDoLume } from '../../lib/lumeRegras';
import type { Pairing } from '../../lib/pairing';
import { callRpc } from '../../lib/rpc';
import { Text } from '../ui';
import { lerEstadoDoLume } from '../../lib/lume';
import { BotoesDoPc } from './BotoesDoPc';
import { IconeDoJogo } from './IconeDoJogo';

type Icone = NomeDeIcone;
/** O que mais se espera na frente do PC: um toque e pode sair de perto. */
const COISAS_PARA_VIGIAR = [['Download terminar', 'o download terminar'], ['Achar partida', 'a partida for encontrada'], ['Instalação acabar', 'a instalação terminar'], ['Vídeo acabar', 'o vídeo acabar'], ['Chegar a 100%', 'a porcentagem chegar a 100%']] as const;
type Props = { pairing: Pairing; pele: PeleDoLume; pedir: (texto: string) => void; onVerPc: () => void; onMostrar: () => void; onEscrever: (inicio: string) => void; vigias?: { id: string; condicao: string }[]; onJogos: () => void };

/** O que dá para pedir ao Lume com um toque: ver o PC, jogar, repetir uma tarefa ensinada e só mostrar. */
export function Funcoes({ pairing, pele, pedir, onVerPc, onMostrar, onEscrever, vigias, onJogos }: Props) {
  const [lista, setLista] = useState<'' | 'jogos' | 'tarefas' | 'botoes' | 'vigiar'>('');
  const [ensina, setEnsina] = useState(false);
  const [tarefas, setTarefas] = useState<{ id: string; nome: string }[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [acesso, setAcesso] = useState(lerAcesso);
  useEffect(() => {
    if (lista !== 'tarefas') return;
    let vivo = true; setFalhou(false);
    callRpc(pairing, 'lume.tarefas', {}, { confirmed: true, timeoutMs: 8000 }).then((r) => { if (vivo) setTarefas(r); }).catch(() => { if (vivo) setFalhou(true); });
    return () => { vivo = false; };
  }, [lista, pairing]);

  if (!lista) {
    return (
      <View style={{ gap: 10 }}>
        <View style={styles.par}>
          <Tecla icone="monitor" nome="Ver o PC" cores={['#7FD0FF', '#2F6FE0']} pele={pele} onPress={onVerPc} />
          <Tecla icone="play" nome="Jogar" cores={['#FFC46B', '#F0683A']} pele={pele} onPress={() => setLista('jogos')} />
        </View>
        <View style={styles.par}>
          <Tecla icone="repeat" nome="Repetir tarefa" cores={['#8FE8B4', '#1F9E68']} pele={pele} onPress={() => setLista('tarefas')} />
          <Tecla icone="eye" nome="Mostrar como" cores={['#D9B3FF', '#7B45D6']} pele={pele} onPress={onMostrar} />
        </View>
        <View style={styles.par}>
          <Tecla icone="mouse-pointer" nome="Botões da tela" cores={['#8CEBE6', '#1793A8']} pele={pele} onPress={() => setLista('botoes')} />
          <Tecla icone="bell" nome={vigias?.length ? `De olho: ${vigias.length}` : 'Me avisa quando'} cores={['#FFB3C8', '#D9396B']} pele={pele} onPress={() => setLista('vigiar')} />
        </View>
        {acesso.ligado ? <Troca pele={pele} rotulo="Onde o Lume mexe" opcoes={['No PC', 'No celular']} segunda={acesso.noCelular} onMudar={(v) => { mudarOnde(v); setAcesso(lerAcesso()); }} /> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.titulo}>
        <Pressable onPress={() => setLista('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Voltar" style={[styles.volta, { backgroundColor: pele.campo }]}><Icone name="chevron-left" size={20} color={pele.texto} /></Pressable>
        <Text color={pele.texto} style={{ flex: 1, fontWeight: '700', fontSize: 16 }}>{{ jogos: 'Jogar no PC', tarefas: 'Repetir tarefa', botoes: 'Botões da tela', vigiar: 'Me avisa quando' }[lista]}</Text>
        {lista === 'jogos' ? <Pressable onPress={onJogos} hitSlop={8} accessibilityRole="button" style={[styles.todos, { backgroundColor: pele.campo }]}><Text color={pele.texto} style={{ fontWeight: '700', fontSize: 14 }}>Abrir Jogos</Text></Pressable> : null}
      </View>
      {lista === 'botoes' ? <BotoesDoPc pairing={pairing} pele={pele} altura={260} onCampo={() => onEscrever('Escreve ')} /> : lista === 'vigiar' ? (
        <View style={{ gap: 10 }}>
          {vigias?.map((v) => (
            <View key={v.id} style={[styles.tarefa, { backgroundColor: pele.campo, paddingRight: 6 }]}>
              <Icone name="eye" size={18} color={pele.destaque} />
              <Text color={pele.texto} style={{ flex: 1, fontWeight: '600' }} numberOfLines={2}>{v.condicao}</Text>
              <Pressable onPress={() => { void haptica.leve(); callRpc(pairing, 'lume.vigia', { parar: v.id }, { timeoutMs: 8000 }).catch(() => {}).finally(() => { void lerEstadoDoLume(pairing); }); }} accessibilityRole="button" accessibilityLabel={`Parar de vigiar: ${v.condicao}`} style={styles.volta}><Icone name="x" size={18} color={pele.texto} /></Pressable>
            </View>
          ))}
          <View style={styles.jogos}>
            {COISAS_PARA_VIGIAR.map(([nome, condicao]) => (
              <Pressable key={nome} onPress={() => { void haptica.leve(); pedir(`Me avisa quando ${condicao}`); }} accessibilityRole="button" accessibilityLabel={`Me avisa quando ${condicao}`}
                style={({ pressed }) => [styles.vigia, { backgroundColor: pele.campo, opacity: pressed ? 0.75 : 1 }]}><Text color={pele.texto} style={{ fontWeight: '600', fontSize: 14 }} numberOfLines={1}>{nome}</Text></Pressable>
            ))}
            <Pressable onPress={() => { void haptica.leve(); onEscrever('Me avisa quando '); }} accessibilityRole="button" style={({ pressed }) => [styles.vigia, { backgroundColor: pele.destaque, opacity: pressed ? 0.75 : 1 }]}><Text color={pele.sobreDestaque} style={{ fontWeight: '700', fontSize: 14 }}>Outra coisa</Text></Pressable>
          </View>
        </View>
      ) : lista === 'jogos' ? (
        <>
          <Troca pele={pele} rotulo="Quem joga" opcoes={['Ele joga', 'Me ensina']} segunda={ensina} onMudar={setEnsina} />
          <View style={styles.jogos}>
            {JOGOS_DO_LUME.map((nome) => (
              <Pressable key={nome} onPress={() => { void haptica.leve(); pedir(pedidoDeJogo(nome, ensina)); }} accessibilityRole="button" accessibilityLabel={pedidoDeJogo(nome, ensina)}
                style={({ pressed }) => [styles.jogo, { backgroundColor: pele.campo, opacity: pressed ? 0.75 : 1 }]}>
                <IconeDoJogo jogo={nome} />
                <Text variant="caption" color={pele.texto} numberOfLines={1}>{nome}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
          {falhou ? <Text color={pele.fraco}>Não consegui falar com o PC agora.</Text>
            : !tarefas ? <Text color={pele.fraco}>Procurando…</Text>
              : !tarefas.length ? <Text color={pele.fraco}>Nenhuma ainda. No PC, abra o Lume e toque em Ensinar: ele olha você fazer uma vez e guarda.</Text>
                : tarefas.map((t) => (
                  <Pressable key={t.id} onPress={() => { void haptica.leve(); pedir(t.nome); }} accessibilityRole="button" style={({ pressed }) => [styles.tarefa, { backgroundColor: pele.campo, opacity: pressed ? 0.75 : 1 }]}>
                    <Text color={pele.texto} style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>{t.nome}</Text>
                    <Icone name="play" size={18} color={pele.texto} />
                  </Pressable>
                ))}
        </ScrollView>
      )}
    </View>
  );
}

function Tecla({ icone, nome, cores, pele, onPress }: { icone: Icone; nome: string; cores: readonly [string, string]; pele: PeleDoLume; onPress: () => void }) {
  return (
    <Pressable onPress={() => { void haptica.leve(); onPress(); }} accessibilityRole="button" style={({ pressed }) => [styles.tecla, { backgroundColor: pele.campo, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <LinearGradient colors={cores} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.icone}>
        <View style={styles.brilho} />
        <Icone name={icone} size={19} color="#FFFFFF" />
      </LinearGradient>
      <Text color={pele.texto} style={{ flex: 1, fontWeight: '600', fontSize: 14 }} numberOfLines={2}>{nome}</Text>
    </Pressable>
  );
}

function Troca({ pele, rotulo, opcoes, segunda, onMudar }: { pele: PeleDoLume; rotulo: string; opcoes: readonly [string, string]; segunda: boolean; onMudar: (v: boolean) => void }) {
  return (
    <View style={[styles.troca, { backgroundColor: pele.campo }]} accessibilityRole="radiogroup" accessibilityLabel={rotulo}>
      {opcoes.map((nome, i) => {
        const este = segunda === !!i;
        return (
          <Pressable key={nome} onPress={() => { void haptica.tique(); onMudar(!!i); }} accessibilityRole="radio" accessibilityState={{ selected: este }} style={[styles.lado, este && { backgroundColor: pele.destaque }]}>
            <Text color={este ? pele.sobreDestaque : pele.texto} style={{ fontWeight: '700', fontSize: 14 }}>{nome}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  par: { flexDirection: 'row', gap: 10 },
  tecla: { flex: 1, minHeight: 60, borderRadius: 20, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  icone: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  brilho: { position: 'absolute', top: 0, left: 0, right: 0, height: 17, backgroundColor: '#FFFFFF38' },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  volta: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  todos: { minHeight: 36, borderRadius: 18, paddingHorizontal: 14, justifyContent: 'center' },
  jogos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  jogo: { flexBasis: '31%', flexGrow: 1, height: 74, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 4 },
  vigia: { flexBasis: '47%', flexGrow: 1, minHeight: 50, borderRadius: 18, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  tarefa: { minHeight: 52, borderRadius: 18, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  troca: { flexDirection: 'row', borderRadius: 24, padding: 4 },
  lado: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
