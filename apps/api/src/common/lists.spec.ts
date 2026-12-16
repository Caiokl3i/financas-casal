import { describe, expect, it } from 'vitest';
import { nextOffset, parseOffset, parseStatus, shoppingTotals, todaySaoPaulo } from './lists';

describe('shoppingTotals', () => {
  it('separa o que falta do que já foi comprado', () => {
    const t = shoppingTotals([
      { done: false, amountCents: 250000 },
      { done: false, amountCents: null },
      { done: true, amountCents: 30000 },
      { done: true, amountCents: null },
    ]);
    expect(t).toEqual({ pendente: 250000, comprado: 30000, pendentesSemValor: 1, compradosCount: 2 });
  });
});

describe('paginação', () => {
  it('lê o offset com segurança', () => {
    expect(parseOffset('20')).toBe(20);
    expect(parseOffset(undefined)).toBe(0);
    expect(parseOffset('-3')).toBe(0);
    expect(parseOffset('abc')).toBe(0);
  });
  it('calcula o próximo offset', () => {
    expect(nextOffset(0, 10, 25)).toBe(10);
    expect(nextOffset(20, 5, 25)).toBeNull();
    expect(nextOffset(0, 0, 0)).toBeNull();
  });
});

describe('conquistas e metas', () => {
  it('lê o status', () => {
    expect(parseStatus('goal')).toBe('goal');
    expect(parseStatus('done')).toBe('done');
    expect(parseStatus(undefined)).toBe('done');
    expect(parseStatus('x')).toBe('done');
  });
  it('hoje é o dia de Brasília', () => {
    expect(todaySaoPaulo(new Date('2026-12-17T02:30:00Z'))).toBe('2026-12-16');
  });
});
