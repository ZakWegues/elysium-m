import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { avisar } from '../../lib/aviso';
import { confirmDestructive } from '../../lib/confirm';
import { useDesign } from '../../lib/designs';
import { haptica } from '../../lib/haptica';
import { esperarMare, situacaoDoMare, type FaseDoMare } from '../../lib/mare';
import type { Pairing } from '../../lib/pairing';
import { callRpc, type EstadoDoMare } from '../../lib/rpc';
import { useTheme } from '../../theme';
import { Icone } from '../Icone';
import { Text } from '../ui';
import { BlocoDoPc } from './BlocosDoPc';

/**
 * 30/12 — o Maré pela aba PC: um toque liga ele no PC, espera atender e abre o site no navegador
 * daqui. Só existe com o Maré instalado no PC (PC antigo não conhece o método: some também).
 */
export function BlocoDoMare({ pairing, aVista, pedido, aoErro }: {
  pairing: Pairing; aVista: boolean; /** Cada número novo é um "abre o Maré" dito à Ely. */ pedido: number; aoErro: (e: unknown, contexto: string) => void;
}) {
  const { palette } = useTheme(), basico = useDesign('mesa') === 'basico';
  const [estado, setEstado] = useState<EstadoDoMare | null>(null);
  const [fase, setFase] = useState<FaseDoMare>('parado');
  const ocupado = useRef(false), naTela = useRef(aVista);
  naTela.current = aVista;

  const perguntar = useCallback(async () => {
    const e = await callRpc(pairing, 'mare.estado', {}, { timeoutMs: 8000 });
    setEstado(e);
    return e;
  }, [pairing]);

  useEffect(() => {
    if (!aVista) return;
    const olhar = () => { if (!ocupado.current) perguntar().catch(() => {}); };
    olhar();
    const t = setInterval(olhar, 10_000);
    return () => clearInterval(t);
  }, [aVista, perguntar]);

  const fazer = useCallback(async (qual: 'abrindo' | 'fechando', erro: string, passos: () => Promise<void>) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setFase(qual);
    try { await passos(); } catch (e) { aoErro(e, erro); } finally { ocupado.current = false; setFase('parado'); }
  }, [aoErro]);

  const abrir = useCallback(() => fazer('abrindo', 'Não consegui abrir o Maré', async () => {
    let e: EstadoDoMare | null = await callRpc(pairing, 'mare.abrir', {}, { timeoutMs: 15_000 });
    setEstado(e);
    if (!e.aberto) e = await esperarMare(perguntar, true, { seguir: () => naTela.current });
    // Saiu da aba no meio: o Maré liga no PC, mas nada pula na frente do que está sendo usado.
    if (!naTela.current) return;
    if (!e?.aberto) return avisar('O Maré está demorando para abrir no PC. Tente de novo daqui a pouco.');
    if (!e.url) return avisar('O Maré abriu no PC, mas ainda não tem endereço para o celular.');
    haptica.sucesso();
    await Linking.openURL(e.url);
  }), [fazer, pairing, perguntar]);

  const fechar = async () => {
    haptica.aviso();
    if ((await confirmDestructive('Fechar o Maré no PC?', 'O que estiver rodando nele para.')) !== 'confirmed') return;
    await fazer('fechando', 'Não consegui fechar o Maré', async () => {
      await callRpc(pairing, 'mare.fechar', {}, { confirmed: true, timeoutMs: 15_000 });
      const e = await esperarMare(perguntar, false, { vezes: 10 });
      if (e?.aberto) avisar('O Maré continua aberto no PC. Ele pode estar pedindo uma resposta lá.');
    });
  };

  const atendido = useRef(0);
  useEffect(() => {
    if (!pedido || pedido === atendido.current || !aVista) return;
    atendido.current = pedido;
    perguntar().then((e) => (e.instalado ? abrir() : avisar('O Maré não está instalado neste PC.'))).catch((e) => aoErro(e, 'Não consegui abrir o Maré'));
  }, [pedido, aVista, perguntar, abrir, aoErro]);

  if (!estado?.instalado) return null;
  const { texto, cor } = situacaoDoMare(estado, fase), forte = basico ? palette.text : '#fff';
  return (
    <BlocoDoPc icone="globe" imagem={ICONE} cor="azul" titulo="Maré" valor={texto} onPress={() => void abrir()}>
      <View style={styles.linha}>
        <View style={styles.meio}>
          <Text variant="subheading" color={forte} style={styles.nome}>Maré</Text>
          <View style={styles.situacao} accessibilityLiveRegion="polite">
            <View style={[styles.bolinha, { backgroundColor: basico && !estado.aberto && fase === 'parado' ? palette.textMuted : cor }]} />
            <Text variant="caption" color={basico ? palette.textMuted : '#FFFFFFE0'} style={{ flexShrink: 1 }}>{texto}</Text>
          </View>
        </View>
        {fase !== 'parado' ? <ActivityIndicator color={forte} /> : estado.aberto ? (
          <Pressable onPress={() => void fechar()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Fechar o Maré no PC" style={({ pressed }) => [styles.fechar, { opacity: pressed ? 0.6 : 1 }]}>
            <Icone name="x" size={18} color={forte} />
          </Pressable>
        ) : null}
      </View>
    </BlocoDoPc>
  );
}

const ICONE = require('../../../assets/mare.png');

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  meio: { flex: 1, minWidth: 0 },
  nome: { fontSize: 19, lineHeight: 25, fontWeight: '800' },
  situacao: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bolinha: { width: 8, height: 8, borderRadius: 4 },
  fechar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.22)' },
});
