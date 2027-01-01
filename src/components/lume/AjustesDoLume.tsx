import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icone } from '../Icone';
import { errMessage } from '../../lib/errors';
import { erroDe } from '../../lib/textos';
import { haptica } from '../../lib/haptica';
import { CORES_DO_CURSOR, nomeDaVelocidade, type PeleDoLume } from '../../lib/lumeRegras';
import type { Pairing } from '../../lib/pairing';
import { callRpc, type AjustesDoLume as Ajustes, type CaminhoDoLume, type DadosDoLume, type FichaDoLume } from '../../lib/rpc';
import SliderVolume from '../SliderVolume';
import { Text } from '../ui';
import { VidroSwitch } from '../ui/VidroSwitch';

const SIM = { confirmed: true, timeoutMs: 8000 } as const;

/**
 * Os ajustes do Lume, os mesmos do PC: velocidade, cor do cursor, programas bloqueados e "Meus dados".
 * Moram no PC. As senhas ficam só lá, e o visual fica em Aparência.
 */
export function AjustesDoLume({ pairing, pele }: { pairing: Pairing; pele: PeleDoLume }) {
  const [a, setA] = useState<Ajustes | null>(null);
  const [erro, setErro] = useState('');
  const [novo, setNovo] = useState('');
  useEffect(() => { callRpc(pairing, 'lume.ajustes', {}, SIM).then(setA).catch((e) => setErro(erroDe('ler os ajustes do Lume', errMessage(e)))); }, [pairing]);
  const gravar = (patch: Partial<Ajustes>) => {
    setA((x) => (x ? { ...x, ...patch } : x));
    setErro('');
    callRpc(pairing, 'lume.ajustes', patch, SIM).then(setA).catch((e) => setErro(erroDe('salvar', errMessage(e))));
  };
  if (!a) return erro ? <Text color={pele.texto}>{erro}</Text> : <ActivityIndicator color={pele.destaque} />;
  const juntar = () => { const n = novo.trim(); setNovo(''); if (n.length >= 3 && !a.lumeBloqueados.includes(n)) gravar({ lumeBloqueados: [...a.lumeBloqueados, n] }); };
  return (
    <View style={{ gap: 26 }}>
      <View style={{ gap: 8 }}>
        <View style={styles.linha}><Titulo pele={pele}>Velocidade do cursor</Titulo><Text color={pele.fraco}>{nomeDaVelocidade(a.lumeVelocidade)}</Text></View>
        <View style={{ height: 40, flexDirection: 'row' }}>
          <SliderVolume nivel={a.lumeVelocidade} mudo={false} rotulo="Velocidade do cursor" aoMudar={(v, final) => { if (final) gravar({ lumeVelocidade: v }); else setA((x) => (x ? { ...x, lumeVelocidade: v } : x)); }} />
        </View>
      </View>
      <View style={{ gap: 12 }}>
        <Titulo pele={pele}>Cor do cursor</Titulo>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessibilityRole="radiogroup">
          {CORES_DO_CURSOR.map(([cor, nome]) => (
            <Pressable key={cor} onPress={() => { void haptica.tique(); gravar({ lumeCor: cor }); }} accessibilityRole="radio" accessibilityLabel={nome} accessibilityState={{ selected: a.lumeCor === cor }}
              style={[styles.cor, { borderColor: a.lumeCor === cor ? pele.texto : 'transparent' }]}>
              <View style={{ flex: 1, borderRadius: 20, backgroundColor: cor, borderWidth: 1, borderColor: pele.borda }} />
            </Pressable>
          ))}
        </View>
      </View>
      <View style={styles.linha}>
        <View style={{ flex: 1, gap: 2 }}><Titulo pele={pele}>Explicar os jogos em voz alta</Titulo><Text variant="caption" color={pele.fraco}>Por escrito ele sempre explica.</Text></View>
        <VidroSwitch value={a.lumeFalaNoJogo !== false} onValueChange={(v) => gravar({ lumeFalaNoJogo: v })} accessibilityLabel="Explicar os jogos em voz alta" cor={pele.destaque} polegar={pele.destaque === '#FFFFFF' ? pele.sobreDestaque : undefined} />
      </View>
      {a.lumeAprende === undefined ? null : ([
        ['lumePesquisa', 'Pesquisar quando não souber', 'Vai à internet só com o nome do app. Nada da sua tela sai daqui.'],
        ['lumeResgata', 'Pegar o jogo grátis da semana', 'Na Epic, com o PC parado e só se custar R$ 0,00.'],
        ['lumeAprende', 'Aprender com o uso', 'Guarda só os botões que deram certo, no seu PC.'],
      ] as const).map(([chave, nome, nota]) => (
        <View key={chave} style={styles.linha}>
          <View style={{ flex: 1, gap: 2 }}><Titulo pele={pele}>{nome}</Titulo><Text variant="caption" color={pele.fraco}>{nota}</Text></View>
          <VidroSwitch value={a[chave] !== false} onValueChange={(v) => gravar({ [chave]: v })} accessibilityLabel={nome} cor={pele.destaque} polegar={pele.destaque === '#FFFFFF' ? pele.sobreDestaque : undefined} />
        </View>
      ))}
      {a.lumeAprende === undefined ? null : <Aprendidos pairing={pairing} pele={pele} />}
      <View style={{ gap: 12 }}>
        <Titulo pele={pele}>Programas que ele não vê nem toca</Titulo>
        {a.lumeBloqueados.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {a.lumeBloqueados.map((n) => (
              <Pressable key={n} onPress={() => gravar({ lumeBloqueados: a.lumeBloqueados.filter((x) => x !== n) })} accessibilityRole="button" accessibilityLabel={`Liberar ${n}`} style={[styles.chip, { backgroundColor: pele.campo }]}>
                <Text color={pele.texto}>{n}</Text><Icone name="x" size={15} color={pele.fraco} />
              </Pressable>
            ))}
          </View>
        ) : null}
        <Campo pele={pele} valor={novo} aoMudar={setNovo} aoSair={juntar} dica="Nome do programa ou do site" />
        <Text variant="caption" color={pele.fraco}>Banco e gerenciador de senhas já ficam de fora sempre.</Text>
      </View>
      <MeusDados pairing={pairing} pele={pele} />
      {erro ? <Text color={pele.texto}>{erro}</Text> : null}
    </View>
  );
}

/** O que ele aprendeu em cada app, com um toque para esquecer. */
function Aprendidos({ pairing, pele }: { pairing: Pairing; pele: PeleDoLume }) {
  const [aberta, setAberta] = useState(false);
  const [l, setL] = useState<CaminhoDoLume[] | null>(null);
  const pedir = (apagar?: string) => { callRpc(pairing, 'lume.caminhos', apagar ? { apagar } : {}, SIM).then(setL).catch(() => setL((x) => x ?? [])); };
  return (
    <View style={{ gap: 12 }}>
      <Pressable onPress={() => { setAberta(!aberta); if (!aberta) pedir(); }} accessibilityRole="button" accessibilityState={{ expanded: aberta }} style={[styles.linha, { minHeight: 44 }]}>
        <Titulo pele={pele}>O que ele aprendeu</Titulo><Icone name={aberta ? 'chevron-up' : 'chevron-down'} size={20} color={pele.fraco} />
      </Pressable>
      {aberta && !l ? <ActivityIndicator color={pele.destaque} /> : null}
      {aberta && l && !l.length ? <Text color={pele.fraco}>Nada ainda. Ele guarda depois que uma tarefa dá certo.</Text> : null}
      {aberta && l ? l.map((c) => (
        <View key={`${c.app}|${c.pedido}`} style={styles.linha}>
          <View style={{ flex: 1 }}><Text color={pele.texto}>{c.pedido}</Text><Text variant="caption" color={pele.fraco}>{c.app}</Text></View>
          <Pressable onPress={() => { void haptica.leve(); pedir(`${c.app}|${c.pedido}`); }} accessibilityRole="button" accessibilityLabel={`Esquecer ${c.pedido}`} hitSlop={8}><Text color={pele.destaque} style={{ fontWeight: '700' }}>Esquecer</Text></Pressable>
        </View>
      )) : null}
    </View>
  );
}

/** A ficha que ele usa em formulários. Fica cifrada no PC e só vale depois de conferida. */
function MeusDados({ pairing, pele }: { pairing: Pairing; pele: PeleDoLume }) {
  const [d, setD] = useState<DadosDoLume | null>(null);
  const [aberta, setAberta] = useState(false);
  const [aviso, setAviso] = useState('');
  const ficha = useRef<FichaDoLume | null>(null);
  useEffect(() => {
    if (!aberta || d) return;
    callRpc(pairing, 'lume.dados', {}, SIM).then((r) => {
      // O que o ELYSIUM já sabe entra como sugestão; nada vale até ele conferir.
      const campos = r.ficha.conferida ? r.ficha.campos : { ...Object.fromEntries(Object.entries(r.sugestoes).filter(([, v]) => v)), ...r.ficha.campos };
      ficha.current = { ...r.ficha, campos };
      setD({ ...r, ficha: ficha.current });
    }).catch((e) => setAviso(erroDe('ler os seus dados', errMessage(e))));
  }, [aberta, d, pairing]);
  const gravar = (conferida: boolean) => {
    if (!ficha.current) return;
    ficha.current = { ...ficha.current, conferida };
    callRpc(pairing, 'lume.dados', { ficha: ficha.current }, SIM)
      .then((r) => { ficha.current = r.ficha; setD((x) => (x ? { ...x, ficha: r.ficha } : x)); setAviso(r.ficha.conferida ? 'Salvo. O Lume já pode usar.' : 'Salvo, sem uso por enquanto.'); void haptica.leve(); })
      .catch((e) => setAviso(erroDe('salvar', errMessage(e))));
  };
  return (
    <View style={{ gap: 12 }}>
      <Pressable onPress={() => setAberta(!aberta)} accessibilityRole="button" accessibilityState={{ expanded: aberta }} style={[styles.linha, { minHeight: 44 }]}>
        <Titulo pele={pele}>Meus dados</Titulo><Icone name={aberta ? 'chevron-up' : 'chevron-down'} size={20} color={pele.fraco} />
      </Pressable>
      <Text variant="caption" color={pele.fraco}>Para preencher formulários. Ficam cifrados no PC e a IA não vê os valores. As senhas ficam só no PC, em Ajustes › Lume.</Text>
      {aberta && d ? (
        <>
          {d.campos.map(([chave, nome]) => (
            <View key={chave} style={{ gap: 6 }}>
              <Text variant="caption" color={pele.fraco}>{nome}</Text>
              <Campo pele={pele} valor={d.ficha.campos[chave] ?? ''} rotulo={nome}
                aoMudar={(v) => { const f = { ...ficha.current!, campos: { ...ficha.current!.campos, [chave]: v } }; ficha.current = f; setD({ ...d, ficha: f }); }} />
            </View>
          ))}
          <Pressable onPress={() => gravar(true)} accessibilityRole="button" style={({ pressed }) => [styles.salvar, { backgroundColor: pele.destaque, opacity: pressed ? 0.85 : 1 }]}>
            <Text color={pele.sobreDestaque} style={{ fontWeight: '700' }}>Está certo, pode usar</Text>
          </Pressable>
          {d.ficha.conferida ? <Pressable onPress={() => gravar(false)} accessibilityRole="button" hitSlop={8}><Text color={pele.fraco} style={{ textAlign: 'center' }}>Parar de usar</Text></Pressable> : null}
        </>
      ) : aberta && !aviso ? <ActivityIndicator color={pele.destaque} /> : null}
      {aviso ? <Text color={pele.texto}>{aviso}</Text> : null}
    </View>
  );
}

const Titulo = ({ pele, children }: { pele: PeleDoLume; children: string }) => <Text color={pele.texto} style={{ fontWeight: '700', fontSize: 16, flexShrink: 1 }}>{children}</Text>;
function Campo({ pele, valor, aoMudar, aoSair, dica, rotulo }: { pele: PeleDoLume; valor: string; aoMudar: (v: string) => void; aoSair?: () => void; dica?: string; rotulo?: string }) {
  return <TextInput value={valor} onChangeText={aoMudar} onEndEditing={aoSair} placeholder={dica} placeholderTextColor={pele.fraco} accessibilityLabel={rotulo ?? dica} autoCorrect={false}
    style={[styles.campo, { backgroundColor: pele.campo, color: pele.texto }]} />;
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cor: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, padding: 3 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 40, borderRadius: 20 },
  campo: { height: 48, borderRadius: 16, paddingHorizontal: 16, fontSize: 16 },
  salvar: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
