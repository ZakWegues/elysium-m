import type { EstadoConexao } from './maquina';

/**
 * 13/12 (o dono: "tem opções que não fazem sentido com o estado atual, tipo 'sem contato com o PC'
 * depois de eu ter colocado Só celular"): o aviso da conexão depende também do modo da Ely.
 *
 *  - **Só celular**: o PC não importa — nenhum aviso de PC (a pílula "Só no celular" do Chat basta);
 *  - **Automático com as chaves**: a Ely responde daqui, então o PC fora é só uma pílula discreta
 *    ("PC fora · respondo daqui"), que abre um cartão curto se tocada;
 *  - **Só PC** ou sem chaves: o cartão de sempre.
 *
 * O token recusado e o PC pausando o celular continuam valendo como cartão (precisam de uma ação
 * dele), menos no Só celular. Pura.
 */
export type OQueMostrar = 'normal' | 'nada' | 'pilula-pc-fora';

export function oQueMostrar(estado: EstadoConexao, modo: 'auto' | 'celular' | 'pc', temChaves: boolean): OQueMostrar {
  if (!temChaves || modo === 'pc') return 'normal';
  if (modo === 'celular') return 'nada';
  return estado === 'offline' ? 'pilula-pc-fora' : 'normal';
}
