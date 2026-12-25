import AsyncStorage from '@react-native-async-storage/async-storage';
import { avisar } from './aviso';
import { diagTela, erroCurto } from './telaDiag';

/**
 * 25/12 — o que ele marcou sem internet mora só no aparelho: se não gravar, some ao reabrir o app.
 * Antes a falha era calada, e uma leitura estragada virava lista vazia que a próxima gravação
 * punha por cima da boa.
 */
const ESPERA_AVISO = 10 * 60_000;
let avisouEm = 0;

/** Guarda em JSON. Falhou: avisa (no máximo a cada 10 min), anota no diagnóstico e devolve false. */
export async function guardarJson(chave: string, valor: unknown): Promise<boolean> {
  try { await AsyncStorage.setItem(chave, JSON.stringify(valor)); return true; }
  catch (e) {
    diagTela(`guardar ${chave}: ${erroCurto(e)}`);
    if (Date.now() - avisouEm > ESPERA_AVISO) { avisouEm = Date.now(); avisar('Não consegui guardar no celular. Veja se há espaço livre.'); }
    return false;
  }
}

/** Lê o JSON. Estragado: separa o texto em `<chave>-estragado`, para dar para recuperar, e devolve o padrão. */
export async function lerJson<T>(chave: string, padrao: T): Promise<T> {
  let texto: string | null = null;
  try { texto = await AsyncStorage.getItem(chave); return (JSON.parse(texto ?? 'null') as T) ?? padrao; }
  catch (e) {
    diagTela(`ler ${chave}: ${erroCurto(e)}`);
    if (texto) await AsyncStorage.setItem(`${chave}-estragado`, texto).catch(() => {});
    return padrao;
  }
}
