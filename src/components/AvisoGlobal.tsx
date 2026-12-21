import { useEffect } from 'react';
import { aoAvisar } from '../lib/aviso';
import { Snackbar, useDesfazer } from './ui';

/** 21/12 — mostra o `avisar()` de qualquer tela no rodapé, acima da barra de abas (`folga`). */
export function AvisoGlobal({ folga }: { folga: number }) {
  const toast = useDesfazer();
  const { mostrar } = toast;
  useEffect(() => aoAvisar((t) => mostrar(t)), [mostrar]);
  return <Snackbar estado={toast} folga={folga} />;
}
