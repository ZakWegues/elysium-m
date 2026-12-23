import { useEffect, useMemo, useState } from 'react';
import { useAcademia } from '../../lib/academiaLocal';
import { montarEntrada } from '../../lib/entradaPalco';
import { useEstadoPc } from '../../lib/estadoPc';
import { useEstudo } from '../../lib/estudoLocal';
import { useHoje } from '../../lib/hojeOffline';
import type { EntradaPalco } from '../../lib/palco';
import type { Clima, Sugestao } from '../../lib/rpc';
import { useAVista } from '../AbaViva';

/** O que o celular já guarda (treino, estudo, dia, clima, PC) para o palco e o "Seu dia". Tudo vale sem o PC. */
export function useEntradaPalco({ clima, sugestoes, telaCheiaDesde, ligado: usar }: { clima: Clima | null; sugestoes: Sugestao[]; telaCheiaDesde: number | null; ligado: boolean }): EntradaPalco {
  const { copia: academia, ativo } = useAcademia();
  const { copia: estudo, sessao, prova, pronto } = useEstudo();
  const { painel, planos } = useHoje().copia;
  const ligado = useEstadoPc().online === true;
  const aVista = useAVista();
  const [agora, setAgora] = useState(Date.now());

  // O descanso anda de segundo em segundo; fora dele, meio minuto basta. Aba escondida não conta tempo.
  const descansando = !!ativo?.descansoAte && ativo.descansoAte > agora;
  useEffect(() => {
    if (!aVista || !usar) return;
    setAgora(Date.now());
    const id = setInterval(() => setAgora(Date.now()), descansando ? 1000 : 30_000);
    return () => clearInterval(id);
  }, [aVista, usar, descansando, ativo]);

  return useMemo(
    () => montarEntrada({ agora, aparelho: 'celular', academia, ativo, estudo: pronto ? estudo : null, sessao, prova, painel, planos, clima, sugestoes, pc: { ligado, telaCheiaDesde } }),
    [agora, academia, ativo, estudo, sessao, prova, pronto, painel, planos, clima, sugestoes, telaCheiaDesde, ligado],
  );
}
