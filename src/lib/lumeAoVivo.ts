import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { modoDaIlha } from './ilha';
import { iniciarAoVivo, type ControleAoVivo, type EstadoAoVivo } from './liveGemini';
import { abrirLume, lerEstadoDoLume } from './lume';
import { cuidarDoCelular, espelharAoVivo, lerAcesso, olharAqui, ouvirABolota, pedirNoCelular, tomarPedidoDaBolota, virarChaves } from './lumeFlutuante';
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
export type VivoDoLume = { estado: '' | 'ligando' | EstadoAoVivo; falas: { de: 'eu' | 'lume'; texto: string }[]; erro: string; /** A tela que ele está vendo. */ olho: Olho };
export type Olho = '' | 'pc' | 'celular';
const DESLIGADO: VivoDoLume = { estado: '', falas: [], erro: '', olho: '' };

let vivo = DESLIGADO, controle: ControleAoVivo | null = null, vez = 0;
const ouvintes = new Set<() => void>();
const mudar = (p: Partial<VivoDoLume>) => { vivo = { ...vivo, ...p }; ouvintes.forEach((f) => f()); };
export const useLumeAoVivo = (): VivoDoLume => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => vivo);
export const lumeAoVivoLigado = (): boolean => !!vivo.estado;

function acabar(erro = ''): void {
  vez++; controle = null; fecharOlho();
  liberarMicrofone('lume-vivo');
  mudar({ estado: '', erro });
  espelharAoVivo('', 'lume', erro);
}
let vezDoOlho = 0, parDoOlho: Pairing | null = null;
function fecharOlho(): void {
  const era = vivo.olho; vezDoOlho++;
  if (!era) return;
  mudar({ olho: '' });
  if (era === 'celular') void olharAqui(true).catch(() => {});
  else if (parDoOlho) void callRpc(parDoOlho, 'lume.olhar', { fechar: true }, { timeoutMs: 8000 }).catch(() => {});
}
/**
 * O olho (01/01): ele escolhe qual tela o Lume vê durante a conversa, ou nenhuma. Nunca abre sozinho, e fecha
 * com a conversa. Só vai imagem quando algo muda; quem espera é o outro lado, não um relógio daqui.
 */
export async function mostrarAoLume(pairing: Pairing, olho: Olho): Promise<void> {
  const era = vivo.olho;
  if (!controle || olho === era) return;
  fecharOlho(); parDoOlho = pairing;
  if (!olho) { controle.mandar('[ele fechou o olho: você não vê mais a tela] Diga só que parou de olhar.'); return; }
  const minha = vezDoOlho, meu = () => minha === vezDoOlho;
  mudar({ olho });
  const bloqueados = olho === 'celular' ? (await callRpc(pairing, 'lume.ajustes', {}, { confirmed: true, timeoutMs: 8000 }).catch(() => null))?.lumeBloqueados ?? null : [];
  // Sem a lista do que ele não pode ver, não olha.
  if (!bloqueados) { if (meu()) { mudar({ olho: '' }); controle?.mandar('[não consegui abrir o olho: o PC não respondeu] Conte isso em uma frase.'); } return; }
  for (let primeira = true, falhas = 0; meu() && falhas < 5;) {
    try {
      const v = olho === 'celular' ? await olharAqui(false, bloqueados) : await callRpc(pairing, 'lume.olhar', {}, { timeoutMs: 20_000 }).then((r) => r.olhada?.jpg ?? '');
      if (!meu()) return;
      falhas = 0;
      if (v === 'fechou') break;
      if (!v || v === 'bloqueada') continue;
      controle?.imagem(v);
      if (primeira) { primeira = false; controle?.mandar(`[ele abriu o olho: daqui em diante você vê a tela do ${olho === 'pc' ? 'PC' : 'celular'} dele ao vivo] Diga em poucas palavras que está vendo.`); }
    } catch { falhas++; }
  }
  if (meu()) { fecharOlho(); controle?.mandar('[o olho fechou: você não vê mais a tela] Diga só que parou de olhar.'); }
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
  mudar({ estado: 'ligando', falas: [], erro: '', olho: '' });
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
        const cuidado = (await cuidarDoCelular(pedido)) || (await virarChaves(`${pedido} no celular`));
        if (cuidado) return cuidado;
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
