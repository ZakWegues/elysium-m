export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
} as const;

export const radii = {
  sm: 12,
  md: 16,
  lg: 24,
  xl: 30,
  '2xl': 36,
  full: 999,
} as const;

/** 07/12: os raios do Soft Glass — os cantos redondos da HyperOS 4. */
export const RAIOS_SOFT_GLASS: Record<keyof typeof radii, number> = { sm: 14, md: 18, lg: 28, xl: 34, '2xl': 40, full: 999 };

export const fontSize = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 22,
  '2xl': 28,
  display: 34,
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const shadow = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
} as const;

/**
 * 20/12 (sistema de design): as medidas de uso. Toque nunca abaixo de 44 (48 é o alvo); linha de
 * lista 56; campo 48; botão em três tamanhos.
 */
export const altura = {
  toque: 48,
  toqueMin: 44,
  linha: 56,
  campo: 48,
  botao: { g: 52, m: 44, p: 36 },
} as const;

/** O raio de cada coisa (um nome por papel, para não sair um raio diferente em cada tela). */
export const raioDe = {
  campo: 12,
  botao: 12,
  cartao: 16,
  folha: 28,
  pilula: 999,
} as const;
