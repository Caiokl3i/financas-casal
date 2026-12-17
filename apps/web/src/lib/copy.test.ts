import { describe, expect, it } from 'vitest';
import { copy } from './copy';

describe('copy', () => {
  it('as duas formas têm as mesmas chaves', () => {
    expect(Object.keys(copy('solo')).sort()).toEqual(Object.keys(copy('couple')).sort());
  });

  it('usa o singular para quem está sozinho e o plural para casal', () => {
    expect(copy('solo').bought).toBe('Já comprei');
    expect(copy('couple').bought).toBe('Já compramos');
    expect(copy('solo').incomeHelp).toBe('O dinheiro que você recebe no mês.');
    expect(copy('couple').incomeHelp).toBe('O dinheiro que cada um recebe no mês.');
    expect(copy('solo').wonCount(3)).toBe('Já são 3 conquistas');
    expect(copy('couple').wonCount(3)).toBe('Já são 3 conquistas juntos');
  });

  it('a forma sozinho não fala em "cada um", "nós" nem "vocês"', () => {
    const c = copy('solo');
    for (const [k, v] of Object.entries(c)) {
      const s = typeof v === 'function' ? v(2) : v;
      expect(s, k).not.toMatch(/cada um|nosso|nossa|queremos|vocês|juntos|[a-z]amos\b|\b(coloquem|marquem|anotem)\b/i);
    }
  });

  it('nenhum valor cita Caio ou Júlia', () => {
    for (const kind of ['solo', 'couple'] as const) {
      for (const v of Object.values(copy(kind))) {
        const s = typeof v === 'function' ? v(1) : v;
        expect(s).not.toMatch(/Caio|Júlia/);
      }
    }
  });
});
