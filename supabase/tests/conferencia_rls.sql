-- Conferência da segurança por linha (RLS) DEPOIS de 0007/0008 (e da 0009, se aplicada).
-- Só leitura. Roda no SQL Editor e no psql (com -v ON_ERROR_STOP=1).
-- Se algo estiver diferente do esperado, PARA COM ERRO e diz o quê; se estiver
-- tudo certo, mostra uma linha "RLS OK".
--
-- Confere:
--   * as políticas de `public` são exatamente as 9 de 0007 (nenhuma a mais, nenhuma
--     a menos) e, se a 0009 foi aplicada (a função create_space existe), também a
--     people_edit_self_or_pending; todas para `authenticated` e todas filtrando por
--     current_space_id();
--   * a RLS está ligada nas 9 tabelas;
--   * as ligações entre tabelas são por (coluna, space_id) (0007, item 5.6).

do $$
declare
  v_esperadas text[] := array[
    'spaces|spaces_space_read|SELECT',
    'people|people_space_read|SELECT',
    'template_items|template_items_space|ALL',
    'template_allocations|template_allocations_space|ALL',
    'months|months_space|ALL',
    'month_items|month_items_space|ALL',
    'month_allocations|month_allocations_space|ALL',
    'shopping_items|shopping_items_space|ALL',
    'achievements|achievements_space|ALL'];
  v_tabelas text[] := array['spaces','people','template_items','template_allocations','months',
                            'month_items','month_allocations','shopping_items','achievements'];
  v_ligacoes text[] := array[
    'template_items_person_space_fkey', 'month_items_month_space_fkey',
    'month_items_person_space_fkey', 'month_items_template_item_space_fkey',
    'month_allocations_month_space_fkey', 'month_allocations_template_allocation_space_fkey',
    'achievements_shopping_item_space_fkey'];
  v_atuais text[];
  v_lista text;
begin
  -- 0009 aplicada: a política de edição de nome e cor em people também é esperada.
  if to_regprocedure('public.create_space(public.space_kind, text, text, text, text)') is not null then
    v_esperadas := v_esperadas || 'people|people_edit_self_or_pending|UPDATE'::text;
  end if;

  select array_agg(tablename || '|' || policyname || '|' || cmd)
    into v_atuais
    from pg_policies where schemaname = 'public';

  select string_agg(x, ', ') into v_lista
    from unnest(v_esperadas) x where x <> all (coalesce(v_atuais, '{}'));
  if v_lista is not null then
    raise exception 'RLS: faltam políticas: %', v_lista;
  end if;

  select string_agg(x, ', ') into v_lista
    from unnest(v_atuais) x where x <> all (v_esperadas);
  if v_lista is not null then
    raise exception 'RLS: políticas a mais (não deveriam existir): %', v_lista;
  end if;

  select string_agg(tablename || '.' || policyname, ', ') into v_lista
    from pg_policies
   where schemaname = 'public'
     and (roles <> '{authenticated}'::name[]
          or permissive <> 'PERMISSIVE'
          or coalesce(qual, '') not like '%current_space_id()%'
          or (cmd in ('ALL', 'UPDATE') and coalesce(with_check, '') not like '%current_space_id()%'));
  if v_lista is not null then
    raise exception 'RLS: políticas com regra diferente da esperada: %', v_lista;
  end if;

  select string_agg(t, ', ') into v_lista
    from unnest(v_tabelas) t
   where not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                      where n.nspname = 'public' and c.relname = t and c.relrowsecurity);
  if v_lista is not null then
    raise exception 'RLS: segurança por linha desligada (ou tabela ausente) em: %', v_lista;
  end if;

  select string_agg(l, ', ') into v_lista
    from unnest(v_ligacoes) l
   where not exists (select 1 from pg_constraint c join pg_namespace n on n.oid = c.connamespace
                      where n.nspname = 'public' and c.conname = l and c.contype = 'f');
  if v_lista is not null then
    raise exception 'RLS: faltam as ligações por espaço: %', v_lista;
  end if;
end;
$$;

select 'RLS OK' as conferencia_rls;
