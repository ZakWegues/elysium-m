import { Directory, File, Paths } from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { coresDaCapa } from '../../lib/jogosTexto';
import type { Pairing } from '../../lib/pairing';
import { callRpc, type CapaDoJogo } from '../../lib/rpc';
import { comAlfa } from '../../theme';
import { Icone } from '../Icone';
import { Text } from '../ui';

/**
 * 25/12 — as capas vêm do PC (`jogos.capa`) e ficam no aparelho, para a lista abrir sem ele.
 * Memória, depois arquivo, depois PC, quatro por vez. Sem capa, as cores do ícone, só na memória:
 * a oficial pode chegar no PC depois.
 */
const memoria = new Map<string, CapaDoJogo>(), pedindo = new Map<string, Promise<void>>(), espera: (() => void)[] = [];
let andando = 0;

function arquivo(id: string): File | null {
  try {
    const dir = new Directory(Paths.document, 'jogos');
    if (!dir.exists) dir.create({ idempotent: true });
    // Dois nomes diferentes podem virar o mesmo texto limpo: a soma no fim separa.
    let soma = 0; for (const c of id) soma = (soma * 31 + c.charCodeAt(0)) >>> 0;
    return new File(dir, `${id.replace(/[^a-z0-9-]/gi, '').slice(0, 60)}-${soma}.json`);
  } catch { return null; }
}
async function pedir(pairing: Pairing, id: string, ligado: boolean): Promise<void> {
  const f = arquivo(id);
  try { if (f?.exists) { memoria.set(id, JSON.parse(f.textSync()) as CapaDoJogo); return; } } catch { /* pede de novo */ }
  if (!ligado) return;
  if (andando >= 4) await new Promise<void>((ok) => espera.push(ok));
  andando++;
  try {
    const c = await callRpc(pairing, 'jogos.capa', { id }, { timeoutMs: 20_000 });
    if (!c) return;
    memoria.set(id, c);
    if (c.base64) try { f?.write(JSON.stringify(c)); } catch { /* fica só na memória */ }
  } catch { /* sem o PC: tenta na próxima vez que aparecer */ } finally { andando--; espera.shift()?.(); }
}

export function useCapa(pairing: Pairing, id: string | undefined, ligado: boolean): CapaDoJogo | undefined {
  const [, setV] = useState(0);
  useEffect(() => {
    if (!id || memoria.has(id)) return;
    let vivo = true, p = pedindo.get(id);
    if (!p) { p = pedir(pairing, id, ligado).finally(() => pedindo.delete(id)); pedindo.set(id, p); }
    void p.then(() => { if (vivo) setV((v) => v + 1); });
    return () => { vivo = false; };
  }, [pairing, id, ligado]);
  return id ? memoria.get(id) : undefined;
}

/** A capa em pé (2 por 3). Sem imagem: as cores do jogo, o controle e o nome. */
export function Capa({ pairing, id, nome, ligado, semNome = false, style }: { pairing: Pairing; id: string; nome: string; ligado: boolean; semNome?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useCapa(pairing, id, ligado), { fundo } = coresDaCapa(c?.cores);
  return (
    <View style={[styles.capa, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient colors={fundo} start={{ x: 0.1, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      {c?.base64 ? <Image source={{ uri: `data:${c.mime};base64,${c.base64}` }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={120} /> : (
        <>
          <Icone name="gamepad" size={34} color="#fff" aceso={false} />
          {semNome ? null : <Text variant="caption" color="#fff" numberOfLines={4} maxFontSizeMultiplier={1.15} style={styles.nome}>{nome}</Text>}
        </>
      )}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.borda]} />
    </View>
  );
}

const styles = StyleSheet.create({
  capa: { aspectRatio: 2 / 3, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 8 },
  nome: { fontWeight: '700', textAlign: 'center' },
  borda: { borderRadius: 14, borderWidth: 1, borderColor: comAlfa('#ffffff', 0.12), borderTopColor: comAlfa('#ffffff', 0.4), borderBottomColor: comAlfa('#000000', 0.3) },
});
