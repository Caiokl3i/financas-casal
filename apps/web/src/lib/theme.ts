import { PALETTE, type PersonColor } from './palette';

/**
 * As cores "da casa" (resumo Entra/Sai, barra de contas, listas, marcações) seguem as pessoas:
 * a 1ª pessoa ocupa o lugar do azul e a 2ª o do rosa. Sozinho, a 2ª cor é a primeira da paleta
 * diferente da sua (rosa, ou azul se você for rosa). Azul + rosa = o visual original.
 */
export function themeColors(people: PersonColor[]): [PersonColor, PersonColor] {
  const first = people[0] ?? 'blue';
  // As duas pessoas de um espaço nunca têm a mesma cor (regra do banco).
  const second = people[1] ?? (first === 'pink' ? 'blue' : 'pink');
  return [first, second];
}

export function themeVars(people: PersonColor[]): Record<string, string> {
  const [a, b] = themeColors(people);
  return {
    '--blue': PALETTE[a].hex,
    '--blue-soft': PALETTE[a].soft,
    '--blue-on': PALETTE[a].on,
    '--pink': PALETTE[b].hex,
    '--pink-soft': PALETTE[b].soft,
    '--pink-on': PALETTE[b].on,
  };
}

/** Aplica no <html>; sem pessoas, volta ao azul e rosa. */
export function applyTheme(people: PersonColor[]): void {
  const vars = themeVars(people);
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
}
