import { describe, expect, it } from 'vitest';
import { activeIn } from './people';

const people = [
  { id: 'a', startsOn: '2026-01-01' },
  { id: 'b', startsOn: '2027-02-01' },
];

describe('activeIn', () => {
  it('antes do início de alguém, só quem já começou', () => {
    expect(activeIn(people, '2026-12-01').map((p) => p.id)).toEqual(['a']);
  });
  it('no mês de início, a pessoa já aparece', () => {
    expect(activeIn(people, '2027-02-01').map((p) => p.id)).toEqual(['a', 'b']);
  });
  it('modelo fixo (ref nulo) mostra todos', () => {
    expect(activeIn(people, null).map((p) => p.id)).toEqual(['a', 'b']);
  });
});
