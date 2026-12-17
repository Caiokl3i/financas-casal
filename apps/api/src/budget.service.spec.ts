import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BudgetService } from './budget.service';

describe('BudgetService.people', () => {
  it('diz se a pessoa tem login, sem expor user_id', async () => {
    const rows = [
      { id: 'a', name: 'A', color: 'blue', starts_on: '2026-01-01', user_id: 'u1' },
      { id: 'b', name: 'B', color: 'pink', starts_on: '2026-01-01', user_id: null },
    ];
    const sb = { from: () => ({ select: () => ({ order: async () => ({ data: rows, error: null }) }) }) } as unknown as SupabaseClient;
    const people = await new BudgetService().people(sb);
    expect(people.map((p) => p.hasAccount)).toEqual([true, false]);
    expect(JSON.stringify(people)).not.toContain('u1');
  });
});
