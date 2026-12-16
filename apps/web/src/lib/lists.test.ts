import { describe, expect, it } from 'vitest';
import { formatDate, todayIso } from './lists';

describe('datas das listas', () => {
  it('formata AAAA-MM-DD como dd/mm/aaaa', () => {
    expect(formatDate('2026-12-16')).toBe('16/12/2026');
  });
  it('usa o dia de Brasília (23h30 em Brasília ainda é o mesmo dia)', () => {
    expect(todayIso(new Date('2026-12-17T02:30:00Z'))).toBe('2026-12-16');
    expect(todayIso(new Date('2026-12-17T03:30:00Z'))).toBe('2026-12-17');
  });
});
