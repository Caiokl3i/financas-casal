import { describe, expect, it } from 'vitest';
import { resolveTheme } from './appearance';

describe('resolveTheme', () => {
  it('Automático segue o sistema', () => {
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
  });
  it('Claro e Escuro ignoram o sistema', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});
