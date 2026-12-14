import { describe, expect, it } from 'vitest';
import { easeOutCubic, interpolate } from './useAnimatedNumber';

describe('animação de números', () => {
  it('começa e termina nos valores exatos', () => {
    expect(interpolate(366189, 378189, 0)).toBe(366189);
    expect(interpolate(366189, 378189, 1)).toBe(378189);
    expect(interpolate(366189, 378189, 2)).toBe(378189);
  });
  it('anda mais rápido no começo (ease-out)', () => {
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
    expect(interpolate(0, 1000, 0.5)).toBe(875);
  });
  it('funciona para valores que diminuem', () => {
    expect(interpolate(1000, 0, 1)).toBe(0);
    expect(interpolate(1000, 0, 0.5)).toBe(125);
  });
});
