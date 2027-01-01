import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import { haptica } from '../../lib/haptica';
import { irPara } from '../../lib/irPara';
import { abrirAppPeloNome, abrirInfoDoApp, lerAcesso, lerShizuku, mudarOnde, pedirAcesso, pedirShizuku, TEM_LUME_FORA, TEM_PAINEL_SHIZUKU, type AcessoDoLume } from '../../lib/lumeFlutuante';
import type { PeleDoLume } from '../../lib/lumeRegras';
import { Text } from '../ui';

/**
 * O Lume nos apps do celular (24/12). Quem liga a permissão é o dono, na tela do Android; aqui ficam o
 * passo a passo e a escolha de onde ele mexe quando o pedido não diz.
 */
export function LumeNosApps({ pele }: { pele: PeleDoLume }) {
  const [a, setA] = useState<AcessoDoLume>(lerAcesso);
  useEffect(() => {
    // Voltou da tela do Android: confere se ligou (o sistema leva um instante).
    const s = AppState.addEventListener('change', (v) => { if (v === 'active') { setA(lerAcesso()); setTimeout(() => setA(lerAcesso()), 800); } });
    return () => s.remove();
  }, []);
  if (!TEM_LUME_FORA || !a.existe) return null;
  const escolher = (celular: boolean) => { void haptica.tique(); mudarOnde(celular); setA(lerAcesso()); };
  return (
    <View style={{ gap: 12 }}>
      <Text color={pele.texto} style={styles.titulo}>{a.ligado ? 'Onde o Lume mexe' : 'Lume nos apps do celular'}</Text>
      {a.ligado ? (
        <>
          <View style={[styles.troca, { backgroundColor: pele.campo }]} accessibilityRole="radiogroup" accessibilityLabel="Onde o Lume mexe">
            {([[false, 'No PC'], [true, 'No celular']] as const).map(([v, nome]) => (
              <Pressable key={nome} onPress={() => escolher(v)} accessibilityRole="radio" accessibilityState={{ selected: a.noCelular === v }}
                style={[styles.lado, a.noCelular === v && { backgroundColor: pele.destaque }]}>
                <Text color={a.noCelular === v ? pele.sobreDestaque : pele.texto} style={{ fontWeight: '700' }}>{nome}</Text>
              </Pressable>
            ))}
          </View>
          <Text variant="caption" color={pele.fraco}>Dizer "no PC" ou "no celular" no pedido vale mais que a chave. O PC precisa estar ligado, porque é ele que pensa.</Text>
        </>
      ) : (
        <>
          <Text color={pele.fraco}>Ele toca, escreve e rola nos seus apps, com o cursor e o Parar à vista. Nunca em app de banco.</Text>
          {['Toque em Ligar a permissão e procure "Lume nos apps".', 'Ligue a chave e confirme.', 'Se o Android disser "configuração restrita", toque em Liberar, abra os três pontos no alto, escolha "Permitir configurações restritas" e volte ao passo 1.'].map((t, i) => (
            <View key={t} style={styles.passo}>
              <View style={[styles.numero, { backgroundColor: pele.campo }]}><Text color={pele.texto} style={{ fontWeight: '700' }}>{String(i + 1)}</Text></View>
              <Text color={pele.texto} style={{ flex: 1 }}>{t}</Text>
            </View>
          ))}
          <Pressable onPress={pedirAcesso} accessibilityRole="button" style={({ pressed }) => [styles.botao, { backgroundColor: pele.destaque, opacity: pressed ? 0.85 : 1 }]}>
            <Text color={pele.sobreDestaque} style={{ fontWeight: '700' }}>Ligar a permissão</Text>
          </Pressable>
          <Pressable onPress={abrirInfoDoApp} accessibilityRole="button" style={({ pressed }) => [styles.botao, { backgroundColor: pele.campo, opacity: pressed ? 0.85 : 1 }]}>
            <Text color={pele.texto} style={{ fontWeight: '700' }}>Liberar</Text>
          </Pressable>
        </>
      )}
      <Shizuku pele={pele} />
    </View>
  );
}

/**
 * O Shizuku (01/01): com ele, Wi-Fi, brilho, modo escuro e outras chaves viram na hora, sem abrir Configurações.
 * Opcional. Quem instala e liga é o dono; sem ele, o Lume toca na tela como sempre.
 */
function Shizuku({ pele }: { pele: PeleDoLume }) {
  const [s, setS] = useState(lerShizuku);
  useEffect(() => {
    const ler = () => setS(lerShizuku()), a = AppState.addEventListener('change', (v) => { if (v === 'active') { ler(); setTimeout(ler, 800); } });
    return () => a.remove();
  }, []);
  if (!s) return null;
  const passo = ({
    sem: ['Com o app gratuito Shizuku, ele liga e desliga Wi-Fi, Bluetooth, brilho e modo escuro na hora.', 'Ver o Shizuku', () => { void Linking.openURL('https://shizuku.rikka.app/download/'); }],
    parado: ['O Shizuku está instalado e parado. Abra ele e toque em Iniciar. Depois de reiniciar o celular, é preciso iniciar de novo.', 'Abrir o Shizuku', () => { void abrirAppPeloNome('Shizuku', ['moe.shizuku.privileged.api']); }],
    pedir: ['Falta só você permitir.', 'Permitir', () => { pedirShizuku(); setTimeout(() => setS(lerShizuku()), 4000); }],
  } as Record<string, [string, string, () => void]>)[s];
  return (
    <View style={{ gap: 12 }}>
      <Text color={pele.texto} style={styles.titulo}>Chaves na hora</Text>
      <Text color={pele.fraco}>{passo ? passo[0] : 'Ligado. Diga "liga o Wi-Fi" ou "brilho em 40%".'}</Text>
      {passo ? (
        <Pressable onPress={passo[2]} accessibilityRole="button" style={({ pressed }) => [styles.botao, { backgroundColor: pele.campo, opacity: pressed ? 0.85 : 1 }]}>
          <Text color={pele.texto} style={{ fontWeight: '700' }}>{passo[1]}</Text>
        </Pressable>
      ) : null}
      {TEM_PAINEL_SHIZUKU ? (
        <Pressable onPress={() => irPara('ajustes/shizuku')} accessibilityRole="button" style={({ pressed }) => [styles.botao, { backgroundColor: passo ? 'transparent' : pele.campo, opacity: pressed ? 0.85 : 1 }]}>
          <Text color={pele.texto} style={{ fontWeight: '700' }}>Bateria, calor e permissões</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  titulo: { fontWeight: '700', fontSize: 16 },
  troca: { flexDirection: 'row', borderRadius: 26, padding: 4 },
  lado: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  passo: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  numero: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  botao: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
});
