-- Reversão das migrações 0007 e 0008 (etapa 1 — espaços).
--
-- ATENÇÃO: se a 0009 (cadastro aberto, etapa 2) já foi aplicada, ela tem de ser
-- revertida ANTES desta reversão; este arquivo supõe um banco só até a 0008.
--
-- SÓ É VÁLIDA logo depois de aplicar 0007/0008 em produção, antes de existir
-- qualquer outro espaço: na etapa 1 só existe o espaço do Caio e da Júlia.
-- Se outro espaço já tiver aberto um mês igual a um mês do casal, o passo que
-- restaura `unique (ref_month)` falha e nada é revertido (está tudo em uma
-- transação).
--
-- O que volta ao que era antes (código antigo da API volta a funcionar):
--   * políticas de segurança (RLS) de 0001 e 0005, por e-mail do login;
--   * current_person_id() por e-mail (0001);
--   * ensure_month() e os gatilhos do modelo fixo (0004);
--   * months com `unique (ref_month)`.
-- O que fica (não atrapalha o código antigo):
--   * tabela spaces, colunas space_id/user_id/starts_on, current_space_id()
--     e o gatilho link_person_on_signup;
--   * as cores continuam como `text` (a API antiga só usa blue, pink e ink);
--   * space_id continua com default current_space_id(), então os inserts da
--     API antiga seguem preenchendo o espaço sozinhos;
--   * as ligações por (coluna, space_id) da 0007 (item 5.6): com um espaço só,
--     toda ligação já é dentro do mesmo espaço, e o "ao apagar" é o mesmo de antes.

begin;

-- 1) Tira as políticas novas ----------------------------------------------------
drop policy if exists people_space_read          on public.people;
drop policy if exists template_items_space       on public.template_items;
drop policy if exists template_allocations_space on public.template_allocations;
drop policy if exists months_space               on public.months;
drop policy if exists month_items_space          on public.month_items;
drop policy if exists month_allocations_space    on public.month_allocations;
drop policy if exists shopping_items_space       on public.shopping_items;
drop policy if exists achievements_space         on public.achievements;

-- 2) Quem está logado volta a ser achado pelo e-mail (0001) ---------------------
create or replace function public.current_person_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.people p
  where p.email = lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

revoke execute on function public.current_person_id() from public, anon;
grant execute on function public.current_person_id() to authenticated;

-- 3) Políticas antigas (0001 e 0005) --------------------------------------------
create policy people_read on public.people
  for select to authenticated using ((select public.current_person_id()) is not null);

create policy template_items_all on public.template_items
  for all to authenticated
  using ((select public.current_person_id()) is not null)
  with check ((select public.current_person_id()) is not null);

create policy template_allocations_all on public.template_allocations
  for all to authenticated
  using ((select public.current_person_id()) is not null)
  with check ((select public.current_person_id()) is not null);

create policy months_all on public.months
  for all to authenticated
  using ((select public.current_person_id()) is not null)
  with check ((select public.current_person_id()) is not null);

create policy month_items_all on public.month_items
  for all to authenticated
  using ((select public.current_person_id()) is not null)
  with check ((select public.current_person_id()) is not null);

create policy month_allocations_all on public.month_allocations
  for all to authenticated
  using ((select public.current_person_id()) is not null)
  with check ((select public.current_person_id()) is not null);

create policy shopping_items_all on public.shopping_items
  for all to authenticated
  using ((select public.current_person_id()) is not null)
  with check ((select public.current_person_id()) is not null);

create policy achievements_all on public.achievements
  for all to authenticated
  using ((select public.current_person_id()) is not null)
  with check ((select public.current_person_id()) is not null);

-- 4) months: de volta a um mês único por ref_month (falha se houver repetido) ----
alter table public.months drop constraint if exists months_space_ref_month_key;
alter table public.months add constraint months_ref_month_key unique (ref_month);

-- 5) ensure_month como em 0004 ----------------------------------------------------
create or replace function public.ensure_month(p_ref date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_person uuid := public.current_person_id();
begin
  if v_person is null then
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  if extract(day from p_ref) <> 1 then
    raise exception 'ref_month deve ser o dia 1' using errcode = '22023';
  end if;
  if p_ref > (public.current_ref_month() + interval '1 month')::date then
    raise exception 'só é possível abrir até 1 mês à frente' using errcode = '22023';
  end if;

  insert into public.months (ref_month, created_by)
  values (p_ref, v_person)
  on conflict (ref_month) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from public.months where ref_month = p_ref;
    return v_id;
  end if;

  insert into public.month_items (month_id, person_id, kind, description, amount_cents, position, template_item_id)
  select v_id, t.person_id, t.kind, t.description, t.amount_cents, t.position, t.id
  from public.template_items t;

  insert into public.month_allocations (month_id, label, amount_cents, color, position, template_allocation_id)
  select v_id, a.label, a.amount_cents, a.color, a.position, a.id
  from public.template_allocations a;

  return v_id;
end;
$$;

-- 6) Gatilhos do modelo fixo como em 0004 -----------------------------------------
create or replace function public.sync_template_item()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.month_items (month_id, person_id, kind, description, amount_cents, position, template_item_id)
    select m.id, new.person_id, new.kind, new.description, new.amount_cents, new.position, new.id
    from public.months m
    where m.ref_month > public.current_ref_month()
      and not exists (select 1 from public.month_items mi where mi.month_id = m.id and mi.template_item_id = new.id);
    return new;
  elsif tg_op = 'UPDATE' then
    update public.month_items mi
       set description = new.description, amount_cents = new.amount_cents, position = new.position
      from public.months m
     where mi.month_id = m.id and m.ref_month > public.current_ref_month()
       and mi.template_item_id = new.id;
    return new;
  else -- DELETE (antes do "on delete set null" cortar a ligação)
    delete from public.month_items mi
     using public.months m
     where mi.month_id = m.id and m.ref_month > public.current_ref_month()
       and mi.template_item_id = old.id;
    return old;
  end if;
end;
$$;

create or replace function public.sync_template_allocation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.month_allocations (month_id, label, amount_cents, color, position, template_allocation_id)
    select m.id, new.label, new.amount_cents, new.color, new.position, new.id
    from public.months m
    where m.ref_month > public.current_ref_month()
      and not exists (select 1 from public.month_allocations ma where ma.month_id = m.id and ma.template_allocation_id = new.id);
    return new;
  elsif tg_op = 'UPDATE' then
    update public.month_allocations ma
       set label = new.label, amount_cents = new.amount_cents, color = new.color, position = new.position
      from public.months m
     where ma.month_id = m.id and m.ref_month > public.current_ref_month()
       and ma.template_allocation_id = new.id;
    return new;
  else
    delete from public.month_allocations ma
     using public.months m
     where ma.month_id = m.id and m.ref_month > public.current_ref_month()
       and ma.template_allocation_id = old.id;
    return old;
  end if;
end;
$$;

commit;
