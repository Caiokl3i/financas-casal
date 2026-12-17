import { describe, expect, it } from 'vitest';
import { contrast, PALETTE, PERSON_COLORS } from './palette';

describe('palette', () => {
  it('tem 6 cores de pessoa, sem o preto', () => {
    expect(PERSON_COLORS).toHaveLength(6);
    expect(PERSON_COLORS).not.toContain('ink' as never);
  });

  it('mantém o azul e o rosa de hoje', () => {
    expect(PALETTE.blue.hex).toBe('#2B50FF');
    expect(PALETTE.pink.hex).toBe('#FF5CA3');
  });

  it('o texto sobre cada cor tem contraste legível', () => {
    for (const [key, c] of Object.entries(PALETTE)) {
      // blue e pink mantêm os pares que já estão em produção: basta >= 3.
      const min = key === 'blue' || key === 'pink' ? 3 : 4.5;
      expect(contrast(c.hex, c.on), key).toBeGreaterThanOrEqual(min);
    }
  });

  it('contrast segue a razão WCAG', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrast('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });
});
