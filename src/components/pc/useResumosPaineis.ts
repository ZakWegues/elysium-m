import { useEffect, useMemo, useRef, useState } from 'react';
import { callRpc } from '../../lib/rpc';
import type { Pairing } from '../../lib/pairing';
import { resumosDosPaineis, type DadosDosPaineis } from '../../lib/pcPaineis';

const A_CADA_MS = 60_000;

/**
 * 09/12 — os resuminhos dos azulejos da aba PC ("3 ativos", "CPU 23% · RAM 61%", "C: 120 GB
 * livres"…). Chamadas leves, juntas, só com a aba à vista e no máximo uma vez por minuto. O que
 * falhar fica com o texto fixo do azulejo.
 */
export function useResumosPaineis(pairing: Pairing, aVista: boolean): { resumos: Partial<Record<string, string>>; dados: DadosDosPaineis } {
  const [dados, setDados] = useState<DadosDosPaineis>({});
  const ultima = useRef(0);

  useEffect(() => {
    if (!aVista || Date.now() - ultima.current < A_CADA_MS) return;
    ultima.current = Date.now();
    let vivo = true;
    const o = { timeoutMs: 8000 };
    Promise.allSettled([
      callRpc(pairing, 'reminders.list', {}, o),
      callRpc(pairing, 'memory.list', {}, o),
      callRpc(pairing, 'system.telemetry', {}, o),
      callRpc(pairing, 'apps.running', {}, o),
      callRpc(pairing, 'window.list', {}, o),
      callRpc(pairing, 'system.disks', {}, o),
    ]).then(([lem, mem, tel, apps, jan, disk]) => {
      if (!vivo) return;
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
      const t = tel.status === 'fulfilled' ? tel.value : null;
      const c = disk.status === 'fulfilled' ? disk.value.disks.find((d) => /^c/i.test(d.name)) : undefined;
      setDados({
        lembretes: lem.status === 'fulfilled' ? lem.value.reminders.length : undefined,
        fatos: mem.status === 'fulfilled' ? mem.value.facts.length : undefined,
        cpu: num(t?.cpu_pct), ram: num(t?.ram_pct), ligadoSeg: num(t?.uptime_sec),
        abertos: apps.status === 'fulfilled' ? apps.value.apps.length : undefined,
        janelas: jan.status === 'fulfilled' ? jan.value.janelas.length : undefined,
        discoC: c ? { livreGB: c.freeGB } : null,
      });
    });
    return () => { vivo = false; };
  }, [aVista, pairing]);

  const resumos = useMemo(() => resumosDosPaineis(dados), [dados]);
  return { resumos, dados };
}
