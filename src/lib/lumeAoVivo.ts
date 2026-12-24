import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { modoDaIlha } from './ilha';
import { iniciarAoVivo, type ControleAoVivo, type EstadoAoVivo } from './liveGemini';
import { abrirLume, lerEstadoDoLume } from './lume';
import { espelharAoVivo, lerAcesso, ouvirABolota, pedirNoCelular, tomarPedidoDaBolota } from './lumeFlutuante';
import { criarAvisador, pedidoInteiro } from './lumeRegras';
import { liberarMicrofone, ocuparMicrofone } from './microfone';
import type { Pairing } from './pairing';
import { callRpc } from './rpc';

/**
 * Conversar com o Lume enquanto ele mexe na tela (24/12). A conversa é a do ao vivo (`liveGemini`),
 * com as ferramentas do Lume; a tarefa anda no PC ou neste celular e o que muda nela (explicação,
 * pergunta, licença, fim) chega por `aoVivo.avisos` e a voz conta. Nada disso entra no Chat.
 * Continua com o app no fundo: por isso nenhuma espera aqui usa relógio (o Android para os do JS).
 */
export type VivoDoLume = { estado: '' | 'ligando' | EstadoAoVivo; falas: { de: 'eu' | 'lume'; texto: string }[]; erro: string };
const DESLIGADO: VivoDoLume = { estado: '', falas: [], erro: '' };

let vivo = DESLIGADO, controle: ControleAoVivo | null = null, vez = 0;
const ouvintes = new Set<() => void>();
const mudar = (p: Partial<VivoDoLume>) => { vivo = { ...vivo, ...p }; ouvintes.forEach((f) => f()); };
export const useLumeAoVivo = (): VivoDoLume => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => vivo);
export const lumeAoVivoLigado = (): boolean => !!vivo.estado;

function acabar(erro = ''): void {
  vez++; controle = null;
  liberarMicrofone('lume-vivo');
  mudar({ estado: '', erro });
  espelharAoVivo('', 'lume', erro);
}
export function desligarLumeAoVivo(): void { const c = controle; if (!vivo.estado) return; acabar(); c?.parar(); }
/** O que ele escreve com a conversa ligada entra nela. */
export function escreverNoAoVivo(texto: string): void {
  if (!controle) return;
  mudar({ falas: [...vivo.falas, { de: 'eu' as const, texto }].slice(-30) });
  controle.mandar(texto);
}

export async function ligarLumeAoVivo(pairing: Pairing): Promise<void> {
  if (vivo.estado) return;
  const minha = ++vez, meu = () => minha === vez;
  mudar({ estado: 'ligando', falas: [], erro: '' });
  espelharAoVivo('ligando');
  ocuparMicrofone('lume-vivo');
  const avisador = criarAvisador((t) => controle?.mandar(t));
  let falhas = 0;
  const ouvirAvisos = async () => {
    let desde: number | undefined;
    while (meu() && falhas < 5) {
      try {
        const r = await callRpc(pairing, 'aoVivo.avisos', desde === undefined ? {} : { desde }, { timeoutMs: 30_000 });
        if (!meu()) return;
        desde = r.ate; falhas = 0;
        r.textos.forEach(avisador.chegou);
      } catch { falhas++; }
    }
  };
  try {
    const c = await iniciarAoVivo(pairing, {
      estado: (e, detalhe) => {
        if (!meu()) return;
        if (e === 'fim' || e === 'erro') { acabar(e === 'erro' ? `A conversa caiu${detalhe ? `: ${detalhe}` : ''}.` : ''); return; }
        mudar({ estado: e }); espelharAoVivo(e);
        avisador.elaFala(e !== 'ouvindo');
      },
      fala: (quem, texto, fim) => {
        if (!meu()) return;
        const de = quem === 'eu' ? 'eu' as const : 'lume' as const;
        if (quem === 'eu') avisador.eleFala(!fim);
        espelharAoVivo(vivo.estado, de, texto.trim());
        if (!fim || !texto.trim()) return;
        mudar({ falas: [...vivo.falas, { de, texto: texto.trim() }].slice(-30) });
        // A rede tinha caído: com ele falando de novo, volta a ouvir os avisos.
        if (falhas >= 5) { falhas = 0; void ouvirAvisos(); }
      },
    }, 'Kore', modoDaIlha() === 'desligado' ? 'simples' : modoDaIlha(), {
      celular: lerAcesso().ligado,
      noCelular: async (pedido, ouvido) => {
        const r = await pedirNoCelular(pedidoInteiro(pedido, ouvido));
        return r === 'ok' ? 'Comecei no celular; ele está vendo o cursor. Diga só que está fazendo e siga a conversa.' : r === 'conversa' ? null : r;
      },
      fez: () => { espelharAoVivo('fazendo'); void lerEstadoDoLume(pairing); },
    });
    if (!meu()) { c.parar(); return; }
    controle = c;
    void ouvirAvisos();
  } catch (e) {
    if (meu()) acabar(e instanceof Error && /microfone|PC/.test(e.message) ? e.message : 'A conversa ao vivo não abriu agora. Toque no microfone e fale normal.');
  }
}

/** Os pedidos da bolota: ligar a conversa, desligar, um texto escrito nela e abrir a tela do PC. */
export function usePedidosDaBolota(pairing: Pairing | null, sairDoChat: () => void): void {
  useEffect(() => {
    if (!pairing) return;
    const fazer = (tipo: string, texto = '') => {
      if (tipo === 'aovivo') void ligarLumeAoVivo(pairing);
      else if (tipo === 'parar') desligarLumeAoVivo();
      else if (tipo === 'texto') escreverNoAoVivo(texto);
    };
    // O app foi aberto por ela: além de fazer, mostra.
    const guardado = () => {
      const tipo = tomarPedidoDaBolota();
      if (!tipo) return;
      sairDoChat();
      abrirLume(tipo === 'tela' ? 'tela' : 'painel');
      fazer(tipo);
    };
    guardado();
    const largar = ouvirABolota(fazer), sub = AppState.addEventListener('change', (s) => { if (s === 'active') guardado(); });
    return () => { largar(); sub.remove(); };
  }, [pairing]); // eslint-disable-line react-hooks/exhaustive-deps
}
