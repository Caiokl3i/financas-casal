import 'reflect-metadata';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let person: { id: string; name: string; color: string } | null = null;
const getUser = vi.fn(async () => ({ data: { user: { id: 'u1', email: 'a@b.com' } }, error: null }));

vi.mock('./supabase', () => ({
  anonClient: () => ({ auth: { getUser } }),
  userClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: person }) }) }) }),
  }),
}));

import { AuthGuard, forgetToken } from './auth';

const guard = (noSpace: boolean) => new AuthGuard({ getAllAndOverride: (k: string) => (k === 'noSpace' ? noSpace : false) } as any);
const run = (g: AuthGuard, token: string) => {
  const req: any = { headers: { authorization: `Bearer ${token}` } };
  const ctx: any = { getHandler: () => null, getClass: () => null, switchToHttp: () => ({ getRequest: () => req }) };
  return g.canActivate(ctx).then(() => req);
};
const ana = { id: 'p1', name: 'Ana', color: 'blue' };

beforeEach(() => {
  person = null;
  getUser.mockClear();
  for (const t of ['t1', 't2']) forgetToken(t);
});

describe('AuthGuard', () => {
  it('rota comum sem pessoa: 403 "Monte seu espaço primeiro"', async () => {
    await expect(run(guard(false), 't1')).rejects.toThrow('Monte seu espaço primeiro');
  });
  it('rota @NoSpace sem pessoa: passa com person nulo', async () => {
    const req = await run(guard(true), 't1');
    expect(req.person).toBeNull();
    expect(req.user).toEqual({ id: 'u1', email: 'a@b.com' });
    expect(req.token).toBe('t1');
  });
  it('resultado sem pessoa não é guardado em cache', async () => {
    await run(guard(true), 't1');
    person = ana;
    const req = await run(guard(false), 't1');
    expect(req.person).toEqual(ana);
  });
  it('pessoa fica em cache, e forgetToken limpa', async () => {
    person = ana;
    await run(guard(false), 't1');
    await run(guard(false), 't1');
    expect(getUser).toHaveBeenCalledTimes(1);
    forgetToken('t1');
    await run(guard(false), 't1');
    expect(getUser).toHaveBeenCalledTimes(2);
  });
  it('cache é por token', async () => {
    person = ana;
    await run(guard(false), 't1');
    person = null;
    await expect(run(guard(false), 't2')).rejects.toThrow('Monte seu espaço primeiro');
  });
});
