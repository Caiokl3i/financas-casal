import { describe, expect, it } from 'vitest';
import { HttpException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { deleteAccount, EXPORT_TABLES, exportSpace } from './account.service';

type Res = { data: unknown; error: { code?: string; message: string } | null };

/** Cliente falso: guarda as tabelas consultadas e as funções chamadas. */
function fakeSb(opts: { failOn?: string; rpcError?: Res['error'] } = {}) {
  const tables: string[] = [];
  const rpcs: string[] = [];
  const sb = {
    from(t: string) {
      tables.push(t);
      return {
        select: async (cols: string): Promise<Res> =>
          t === opts.failOn
            ? { data: null, error: { code: '42501', message: 'x' } }
            : { data: [{ tabela: t, cols }], error: null },
      };
    },
    rpc: async (name: string): Promise<Res> => {
      rpcs.push(name);
      return { data: null, error: opts.rpcError ?? null };
    },
  };
  return { sb: sb as unknown as SupabaseClient, tables, rpcs };
}

describe('exportSpace', () => {
  it('consulta todas as tabelas de EXPORT_TABLES e põe cada resultado na chave dela', async () => {
    const { sb, tables } = fakeSb();
    const r = await exportSpace(sb, { id: 'u1', email: 'ana@example.com' });
    expect(tables).toEqual([...EXPORT_TABLES]);
    expect(Object.keys(r.data)).toEqual([...EXPORT_TABLES]);
    expect(r.data.months).toEqual([{ tabela: 'months', cols: '*' }]);
    expect(r.account.email).toBe('ana@example.com');
    expect(Number.isNaN(Date.parse(r.exportedAt))).toBe(false);
  });

  it('lança erro HTTP quando uma tabela falha', async () => {
    const { sb } = fakeSb({ failOn: 'people' });
    await expect(exportSpace(sb, { id: 'u1', email: null })).rejects.toSatisfy(
      (e: unknown) => e instanceof HttpException && e.getStatus() === 403,
    );
  });
});

describe('deleteAccount', () => {
  it("chama rpc('delete_my_account')", async () => {
    const { sb, rpcs } = fakeSb();
    await deleteAccount(sb);
    expect(rpcs).toEqual(['delete_my_account']);
  });

  it('converte erro do banco', async () => {
    const { sb } = fakeSb({ rpcError: { code: '42501', message: 'não autorizado' } });
    await expect(deleteAccount(sb)).rejects.toSatisfy((e: unknown) => e instanceof HttpException && e.getStatus() === 403);
  });
});
