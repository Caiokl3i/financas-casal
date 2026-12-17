import { describe, expect, it } from 'vitest';
import { meView } from './space';

describe('meView', () => {
  it('com pessoa e espaço, monta o objeto', () => {
    const person = { id: 'p1', name: 'Ana', color: 'blue' as const };
    expect(meView({ id: 'u1', email: 'a@b.com' }, person, { id: 's1', kind: 'solo', startsOn: '2026-12-01', canInvite: true })).toEqual({
      email: 'a@b.com',
      person,
      space: { id: 's1', kind: 'solo', startsOn: '2026-12-01', canInvite: true },
    });
  });
  it('sem pessoa, devolve só o e-mail', () => {
    expect(meView({ id: 'u1', email: 'a@b.com' }, null, null)).toEqual({ email: 'a@b.com', person: null, space: null });
  });
});
