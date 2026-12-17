export type PersonColor = 'blue' | 'pink' | 'green' | 'orange' | 'purple' | 'yellow';
export type DestColor = PersonColor | 'ink';

/** Valor no banco → nome, cor, cor suave e cor do texto sobre a cor. O CSS (global.css) repete estes valores. */
export const PALETTE: Record<DestColor, { name: string; hex: string; soft: string; on: string }> = {
  blue: { name: 'Azul', hex: '#2B50FF', soft: '#DCE3FF', on: '#FFFFFF' },
  pink: { name: 'Rosa', hex: '#FF5CA3', soft: '#FFE0EE', on: '#0A0A0A' },
  green: { name: 'Verde', hex: '#00B37E', soft: '#D6F5EA', on: '#0A0A0A' },
  orange: { name: 'Laranja', hex: '#FF7A1A', soft: '#FFE6D4', on: '#0A0A0A' },
  purple: { name: 'Roxo', hex: '#7B4DFF', soft: '#E6DDFF', on: '#FFFFFF' },
  yellow: { name: 'Amarelo', hex: '#FFC400', soft: '#FFF3CC', on: '#0A0A0A' },
  ink: { name: 'Preto', hex: '#0A0A0A', soft: '#F4F3EE', on: '#F4F3EE' },
};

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
