import { describe, expect, it } from 'vitest';
import { secondsLeft } from './cooldown';

describe('secondsLeft', () => {
  it('nunca enviado: zero', () => {
    expect(secondsLeft(null, 1000, 60)).toBe(0);
  });
  it('arredonda para cima', () => {
    expect(secondsLeft(0, 500, 60)).toBe(60);
    expect(secondsLeft(0, 59_001, 60)).toBe(1);
  });
  it('depois do prazo: zero', () => {
    expect(secondsLeft(0, 60_000, 60)).toBe(0);
    expect(secondsLeft(0, 90_000, 60)).toBe(0);
  });
});
