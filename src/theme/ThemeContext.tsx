import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import {
  familiaEscura, getPalette, resolverAparencia, resolverNomeDeTema, resolverFamiliaEscolhida,
  Aparencia, Familia, FamiliaEscolha, Palette, ThemeName,
} from './palettes';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { spacing, radii, RAIOS_SOFT_GLASS, fontSize, fontWeight, shadow } from './tokens';
import { useFontes } from './fontes';
import { FUNDO_PADRAO, lerFundo, type Fundo } from './fundo';
import { marcarVisual } from '../lib/visualMudou';

const STORAGE_KEY = 'elysium_theme';
/**
 * ⚠️ A chave continua com o nome antigo de propósito: renomear criaria a chance de um
 * aparelho atualizado por OTA acordar sem preferência.
 */
const FAMILIA_KEY = 'elysium_color_scheme';
/** 30/10: o fundo escolhido (animado, papel de parede ou imagem da galeria), em JSON. */
const FUNDO_KEY = 'elysium_fundo';
/** 13/12: claro, escuro ou automático (só o Básico usa). */
const APARENCIA_KEY = 'elysium_aparencia';

type ThemeContextValue = {
  name: ThemeName;
  palette: Palette;
  /** O que o usuário escolheu. */
  familia: FamiliaEscolha;
  /** Igual a `familia` desde que o `auto` saiu (29/10); fica pelo nome que as telas usam. */
  familiaResolvida: Familia;
  tokens: { spacing: typeof spacing; radii: Record<keyof typeof radii, number>; fontSize: typeof fontSize; fontWeight: typeof fontWeight; shadow: typeof shadow };
  setTheme: (name: ThemeName) => void;
  setFamilia: (familia: FamiliaEscolha) => void;
  fundo: Fundo;
  setFundo: (fundo: Fundo) => void;
  /** 13/12: o que ele escolheu (auto segue o celular) e o que está valendo agora. */
  aparencia: Aparencia;
  setAparencia: (a: Aparencia) => void;
  claro: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
/** 29/10: o design novo vira o padrão UMA vez (Dark); escolher outro depois é respeitado. */
const CHAVE_DESIGN = 'elysium_tema_design_2910_aplicado';
/** 13/12: o Básico vira o padrão UMA vez (o dono pediu); escolher outro depois é respeitado. */
const CHAVE_BASICO = 'elysium_tema_basico_1312_aplicado';

export function ThemeProvider({ children }: { children: ReactNode }) {
  // 13/12 (o dono: "escolhe as cores do ELYSIUM, as do ícone"): o dourado do planeta é o padrão.
  const [name, setName] = useState<ThemeName>('elisio');
  const [familia, setFamiliaState] = useState<FamiliaEscolha>('dark');
  const [fundo, setFundoState] = useState<Fundo>(FUNDO_PADRAO);
  const [aparencia, setAparenciaState] = useState<Aparencia>('auto');
  const sistema = useColorScheme();
  const fontesProntas = useFontes();

  useEffect(() => {
    AsyncStorage.multiGet([STORAGE_KEY, FAMILIA_KEY, CHAVE_DESIGN, FUNDO_KEY, APARENCIA_KEY, CHAVE_BASICO])
      .then(([[, storedTheme], [, storedFamilia], [, designFeito], [, storedFundo], [, storedAparencia], [, basicoFeito]]) => {
        setFundoState(lerFundo(storedFundo));
        setAparenciaState(resolverAparencia(storedAparencia));
        if (!basicoFeito) {
          setFamiliaState('dark');
          // A cor vira o dourado da logo (Elísio) junto; trocar depois é respeitado.
          setName('elisio');
          AsyncStorage.multiSet([[FAMILIA_KEY, 'dark'], [STORAGE_KEY, 'elisio'], [CHAVE_DESIGN, '1'], [CHAVE_BASICO, '1']]).catch(() => { /* tenta de novo na próxima */ });
          return;
        }
        // Traduz tema aposentado em vez de ignorar: o disco para de carregar um id que não existe mais.
        const resolvido = resolverNomeDeTema(storedTheme);
        if (resolvido) {
          setName(resolvido);
          if (resolvido !== storedTheme) {
            AsyncStorage.setItem(STORAGE_KEY, resolvido).catch(() => { /* best-effort */ });
          }
        }
        if (!designFeito) {
          AsyncStorage.multiSet([[FAMILIA_KEY, 'dark'], [CHAVE_DESIGN, '1']]).catch(() => { /* tenta de novo na próxima */ });
          return;
        }
        const fam = resolverFamiliaEscolhida(storedFamilia);
        if (fam) setFamiliaState(fam);
        if (fam && fam !== storedFamilia) AsyncStorage.setItem(FAMILIA_KEY, fam).catch(() => { /* best-effort */ });
      })
      .catch((err) => console.error('[theme] falha lendo preferências salvas', err));
  }, []);

  function setTheme(next: ThemeName) {
    setName(next);
    marcarVisual();
    AsyncStorage.setItem(STORAGE_KEY, next).catch((err) =>
      console.error('[theme] falha salvando tema', err)
    );
  }

  function setFamilia(next: FamiliaEscolha) {
    setFamiliaState(next);
    marcarVisual();
    AsyncStorage.setItem(FAMILIA_KEY, next).catch((err) =>
      console.error('[theme] falha salvando a família', err)
    );
  }

  function setAparencia(next: Aparencia) {
    setAparenciaState(next);
    marcarVisual();
    AsyncStorage.setItem(APARENCIA_KEY, next).catch(() => { /* best-effort */ });
  }

  function setFundo(next: Fundo) {
    setFundoState(next);
    AsyncStorage.setItem(FUNDO_KEY, JSON.stringify(next)).catch((err) =>
      console.error('[theme] falha salvando o fundo', err)
    );
  }

  // Sem as fontes carregadas, o texto fica na do sistema (nome de fonte desconhecido avisa no iOS).
  const claro = !familiaEscura(familia, aparencia, sistema === 'light');
  const palette = useMemo(() => {
    const p = getPalette(name, familia, claro);
    return fontesProntas ? p : { ...p, fontes: null };
  }, [name, familia, fontesProntas, claro]);

  const value: ThemeContextValue = {
    name,
    palette,
    familia,
    familiaResolvida: familia,
    // 07/12: o Soft Glass (HyperOS 4) tem os cantos mais redondos.
    tokens: { spacing, radii: familia === 'glass' ? RAIOS_SOFT_GLASS : radii, fontSize, fontWeight, shadow },
    setTheme,
    setFamilia,
    fundo,
    setFundo,
    aparencia,
    setAparencia,
    claro,
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** 23/12: dentro de um cartão de cor cheia (a música da Mesa, o descanso) vale sempre o escuro, com a cor dele. */
export function TemaEscuro({ cor, children }: { /** null: fica o tema de sempre, sem remontar o que está dentro. */ cor: string | null; children: ReactNode }) {
  const t = useTheme();
  const value = useMemo(() => (cor ? { ...t, claro: false, palette: { ...getPalette(t.name, t.familia, false), fontes: t.palette.fontes, primary: cor } } : t), [t, cor]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme() precisa estar dentro de <ThemeProvider>');
  return ctx;
}
