import { createContext, ReactNode, useContext, useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

/**
 * Uma aba que continua montada quando escondida (08/10 — ver `lib/abas.ts`).
 *
 * Escondida = `display: 'none'`: não desenha, não recebe toque, mas guarda estado, rolagem e
 * o que estava digitado. Quem dentro dela tem trabalho contínuo (telemetria, espelho, polls)
 * lê `useAbaAtiva()` e pausa enquanto ninguém olha.
 */
const AbaAtivaContext = createContext(true);

/** `true` fora de uma aba (gavetas, testes) — nada para sem motivo. */
export function useAbaAtiva(): boolean {
  return useContext(AbaAtivaContext);
}

function assinarApp(f: () => void) {
  const s = AppState.addEventListener('change', f);
  return () => s.remove();
}
/** A aba está à vista E o app na frente (25/11): conexão e consulta contínua param fora disso. */
export function useAVista(): boolean {
  const naFrente = useSyncExternalStore(assinarApp, () => AppState.currentState === 'active');
  return useAbaAtiva() && naFrente;
}

export function AbaViva({ ativa, children }: { ativa: boolean; children: ReactNode }) {
  // 23/11: aba dentro de aba (IA e PC no Chat): só está à vista se a de fora também estiver.
  const pai = useContext(AbaAtivaContext);
  // 01/12 (o dono: "trocar de aba engasga"): cada troca redesenha o App, e as props das abas são
  // funções novas a cada vez — então TODAS as abas montadas se redesenhavam, inclusive as
  // escondidas. Escondida, a aba fica com o último conteúdo (o mesmo objeto): o React pula a
  // árvore inteira dela. Ao voltar, recebe as props atuais.
  const guardado = useRef(children);
  if (ativa) guardado.current = children;
  return (
    <View style={[StyleSheet.absoluteFill, !ativa && styles.escondida]} pointerEvents={ativa ? 'auto' : 'none'}>
      <AbaAtivaContext.Provider value={ativa && pai}>{ativa ? children : guardado.current}</AbaAtivaContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({ escondida: { display: 'none' } });

/**
 * Roda `fn` quando a aba VOLTA a ficar visível (não na montagem — essa cada tela já carrega).
 * É o "atualizar por trás": a tela aparece na hora com o que tinha, e os dados novos chegam
 * sem spinner nem tela vazia.
 */
export function useAoReativar(fn: () => void): void {
  const ativa = useAbaAtiva();
  const antes = useRef(ativa);
  const atual = useRef(fn);
  atual.current = fn;
  useEffect(() => {
    const voltou = ativa && !antes.current;
    antes.current = ativa;
    if (!voltou) return;
    // 31/10: depois da transição de 180 ms da troca de aba — RPC, setState e AsyncStorage no meio
    // dela eram o engasgo que o dono sentia ao trocar de aba.
    const t = setTimeout(() => atual.current(), 220);
    return () => clearTimeout(t);
  }, [ativa]);
}
