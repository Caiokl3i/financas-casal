-- ate-migracao: 0008
-- conferencia_rls.sql: passa no banco com 0007/0008 e para com erro quando a
-- segurança por linha está diferente do esperado (política a mais, a menos,
-- RLS desligada, ligação por espaço ausente).

-- 1) Banco certo: tem de passar.
\ir conferencia_rls.sql

-- 2) Cada sabotagem (desfeita no fim) tem de fazer a conferência falhar.
\set ON_ERROR_STOP off

-- Sem uma política.
begin;
drop policy months_space on public.months;
\ir conferencia_rls.sql
\set falhou :ERROR
rollback;
\if :falhou
\else
  \set ON_ERROR_STOP on
  do $$ begin raise exception 'conferência não acusou política faltando'; end $$;
\endif

-- Com uma política a mais (por exemplo, uma antiga que sobrou).
begin;
create policy months_all on public.months for all to authenticated using (true) with check (true);
\ir conferencia_rls.sql
\set falhou :ERROR
rollback;
\if :falhou
\else
  \set ON_ERROR_STOP on
  do $$ begin raise exception 'conferência não acusou política a mais'; end $$;
\endif

-- Política com o nome certo e a regra errada.
begin;
drop policy shopping_items_space on public.shopping_items;
create policy shopping_items_space on public.shopping_items for all to authenticated using (true) with check (true);
\ir conferencia_rls.sql
\set falhou :ERROR
rollback;
\if :falhou
\else
  \set ON_ERROR_STOP on
  do $$ begin raise exception 'conferência não acusou regra errada'; end $$;
\endif

-- RLS desligada numa tabela.
begin;
alter table public.achievements disable row level security;
\ir conferencia_rls.sql
\set falhou :ERROR
rollback;
\if :falhou
\else
  \set ON_ERROR_STOP on
  do $$ begin raise exception 'conferência não acusou RLS desligada'; end $$;
\endif

-- Ligação por espaço ausente.
begin;
alter table public.month_items drop constraint month_items_month_space_fkey;
\ir conferencia_rls.sql
\set falhou :ERROR
rollback;
\if :falhou
\else
  \set ON_ERROR_STOP on
  do $$ begin raise exception 'conferência não acusou ligação ausente'; end $$;
\endif

\set ON_ERROR_STOP on

-- 3) Depois de tudo desfeito, passa de novo.
\ir conferencia_rls.sql
