export type PersonColor = 'blue' | 'pink' | 'green' | 'orange' | 'purple' | 'yellow';
export type DestColor = PersonColor | 'ink';

/**
 * Valor no banco → nome, cor, cor suave e cor do texto sobre a cor. O CSS (global.css) repete estes valores.
 * No modo escuro: `softDark` é a cor suave sobre o grafite e `textLight`/`textDark` são a cor quando vira texto ou
 * contorno (foco) sobre o fundo claro/escuro, ajustada para dar contraste. Conferido em contrast.test.ts.
 */
export const PALETTE: Record<DestColor, { name: string; hex: string; soft: string; on: string; softDark: string; textLight: string; textDark: string }> = {
  blue: { name: 'Azul', hex: '#2B50FF', soft: '#DCE3FF', on: '#FFFFFF', softDark: '#2A2E50', textLight: '#2B50FF', textDark: '#7088FF' },
  pink: { name: 'Rosa', hex: '#FF5CA3', soft: '#FFE0EE', on: '#0A0A0A', softDark: '#59303B', textLight: '#B84275', textDark: '#FF5CA3' },
  green: { name: 'Verde', hex: '#00B37E', soft: '#D6F5EA', on: '#0A0A0A', softDark: '#214333', textLight: '#007A56', textDark: '#00B37E' },
  orange: { name: 'Laranja', hex: '#FF7A1A', soft: '#FFE6D4', on: '#0A0A0A', softDark: '#59371D', textLight: '#AD5312', textDark: '#FF7A1A' },
  purple: { name: 'Roxo', hex: '#7B4DFF', soft: '#E6DDFF', on: '#FFFFFF', softDark: '#3C2D50', textLight: '#764AF5', textDark: '#9E7EFF' },
  yellow: { name: 'Amarelo', hex: '#FFC400', soft: '#FFF3CC', on: '#0A0A0A', softDark: '#594717', textLight: '#856600', textDark: '#FFC400' },
  ink: { name: 'Preto', hex: '#0A0A0A', soft: '#F4F3EE', on: '#F4F3EE', softDark: '#3A322A', textLight: '#0A0A0A', textDark: '#EFE7DA' },
};

/** Cores base de cada tema (as variáveis --paper, --white, --ink, --line... do global.css). --line é a borda. */
export const SURFACES = {
  light: { paper: '#F4F3EE', white: '#FFFFFF', ink: '#0A0A0A', muted: '#5E5D59', line: '#0A0A0A' },
  dark: { paper: '#1C1814', white: '#2A241E', ink: '#EFE7DA', muted: '#B8AC9B', line: '#857868' },
} as const;

export const PERSON_COLORS: PersonColor[] = ['blue', 'pink', 'green', 'orange', 'purple', 'yellow'];

function luminance(hex: string): number {
  const v = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

/** Razão de contraste WCAG entre duas cores `#RRGGBB`. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
