import { PALETTE, type PersonColor } from './palette';

/** Sozinho, a 2ª cor da casa (o "Sai", as conquistas) é a que mais contrasta com a sua. */
export const CONTRAST_PAIR: Record<PersonColor, PersonColor> = {
  blue: 'orange',
  pink: 'blue',
  green: 'purple',
  orange: 'blue',
  purple: 'yellow',
  yellow: 'purple',
};

/**
 * As cores "da casa" (resumo Entra/Sai, barra de contas, listas, marcações) seguem as pessoas:
 * a 1ª pessoa ocupa o lugar do azul e a 2ª o do rosa. Sozinho, a 2ª cor é a que contrasta com
 * a sua (CONTRAST_PAIR). Casal azul + rosa = o visual original.
 */
export function themeColors(people: PersonColor[]): [PersonColor, PersonColor] {
  const first = people[0] ?? 'blue';
  // As duas pessoas de um espaço nunca têm a mesma cor (regra do banco).
  const second = people[1] ?? (people.length ? CONTRAST_PAIR[first] : 'pink');
  return [first, second];
}

export function themeVars(people: PersonColor[]): Record<string, string> {
  const [a, b] = themeColors(people);
  return {
    '--blue': PALETTE[a].hex,
    '--blue-soft-light': PALETTE[a].soft,
    '--blue-soft-dark': PALETTE[a].softDark,
    '--blue-on': PALETTE[a].on,
    '--blue-text-light': PALETTE[a].textLight,
    '--blue-text-dark': PALETTE[a].textDark,
    '--pink': PALETTE[b].hex,
    '--pink-soft-light': PALETTE[b].soft,
    '--pink-soft-dark': PALETTE[b].softDark,
    '--pink-on': PALETTE[b].on,
    '--pink-text-light': PALETTE[b].textLight,
    '--pink-text-dark': PALETTE[b].textDark,
  };
}

/** Aplica no <html>; sem pessoas, volta ao azul e rosa. */
export function applyTheme(people: PersonColor[]): void {
  const vars = themeVars(people);
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
}
