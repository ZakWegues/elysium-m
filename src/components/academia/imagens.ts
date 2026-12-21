import { useEffect, useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import type { Pairing } from '../../lib/pairing';
import { callRpc } from '../../lib/rpc';

/**
 * 21/12 — as imagens dos exercícios (do PC, `academia.imagem`) guardadas no aparelho: abrem sem
 * internet na academia. Memória → arquivo → PC. null = o PC não tem (a tela mostra o mapa).
 */
const memoria = new Map<string, string | null>();
const buscando = new Map<string, Promise<string | null>>();

function arquivo(id: string): File | null {
  try {
    const dir = new Directory(Paths.document, 'academia');
    if (!dir.exists) dir.create({ idempotent: true });
    return new File(dir, `${id.replace(/[^a-z0-9-]/gi, '')}.txt`);
  } catch { return null; }
}

async function buscar(pairing: Pairing, id: string): Promise<string | null> {
  const f = arquivo(id);
  try { if (f?.exists) { const t = f.textSync(); if (t) return t; } } catch { /* relê do PC */ }
  try {
    const r = await callRpc(pairing, 'academia.imagem', { id }, { timeoutMs: 20000 });
    if (!r) return null;
    const uri = `data:${r.mime};base64,${r.base64}`;
    try { f?.write(uri); } catch { /* fica só na memória */ }
    return uri;
  } catch { return undefined as unknown as null; }
}

export function useImagem(pairing: Pairing, id: string | null | undefined): string | null {
  const [, setV] = useState(0);
  useEffect(() => {
    if (!id || memoria.has(id)) return;
    let vivo = true;
    let p = buscando.get(id);
    if (!p) { p = buscar(pairing, id); buscando.set(id, p); }
    void p.then((uri) => {
      buscando.delete(id);
      // undefined = sem conexão: tenta de novo na próxima vez.
      if (uri !== undefined) memoria.set(id, uri);
      if (vivo) setV((v) => v + 1);
    });
    return () => { vivo = false; };
  }, [pairing, id]);
  return id ? memoria.get(id) ?? null : null;
}
