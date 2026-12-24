import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';
import { designGuardado } from '../lib/designs';
import { getPalette, Palette, resolverAparencia, resolverFamiliaEscolhida, resolverNomeDeTema, ThemeName } from '../theme/palettes';

/** 24/12: `liso` = design Básico, na superfície do tema (claro ou escuro), sem a cor de cada área. */
export type PaletaDoWidget = Palette & { liso?: boolean };

/**
 * A paleta para os widgets, lida do disco (bloco 73).
 *
 * O handler dos widgets roda sem UI e sem o `ThemeProvider`; as mesmas chaves que o
 * provider grava (`elysium_theme`, `elysium_color_scheme`) são lidas aqui. Qualquer falha
 * cai no Dark, que é o padrão desde 29/10.
 */
export async function paletaDosWidgets(): Promise<PaletaDoWidget> {
  let nome: ThemeName = 'elisio';
  try {
    const [[[, tema], [, fam], [, ap]], design] = await Promise.all([AsyncStorage.multiGet(['elysium_theme', 'elysium_color_scheme', 'elysium_aparencia']), designGuardado('widgets')]);
    nome = resolverNomeDeTema(tema) ?? 'elisio';
    const quer = resolverAparencia(ap), liso = design === 'basico';
    const claro = liso && (quer === 'claro' || (quer === 'auto' && Appearance.getColorScheme() === 'light'));
    return { ...getPalette(nome, resolverFamiliaEscolhida(fam) ?? 'dark', claro), liso };
  } catch {
    return getPalette(nome, 'dark');
  }
}
