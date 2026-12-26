import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthUser } from './auth';
import { unwrap } from './supabase';

/** Tabelas que vão no "Baixar meus dados" (a RLS limita ao espaço de quem pede). */
export const EXPORT_TABLES = [
  'spaces',
  'people',
  'template_items',
  'template_allocations',
  'months',
  'month_items',
  'month_allocations',
  'shopping_items',
  'achievements',
] as const;

export type ExportTable = (typeof EXPORT_TABLES)[number];

export interface AccountExport {
  exportedAt: string;
  account: { email: string | null };
  data: Record<ExportTable, unknown[]>;
}

/** Todos os dados do espaço de quem está logado, tabela por tabela. */
export async function exportSpace(sb: SupabaseClient, user: AuthUser): Promise<AccountExport> {
  const data = {} as Record<ExportTable, unknown[]>;
  for (const t of EXPORT_TABLES) {
    data[t] = (unwrap(await sb.from(t).select('*')) as unknown[] | null) ?? [];
  }
  return { exportedAt: new Date().toISOString(), account: { email: user.email }, data };
}

/** Exclui a conta de quem está logado (regras em public.delete_my_account, migração 0012). */
export async function deleteAccount(sb: SupabaseClient): Promise<void> {
  unwrap(await sb.rpc('delete_my_account'));
}
