-- Mudanças no modelo fixo passam a valer para os meses futuros já abertos.
-- O mês atual (e os anteriores) não mudam: são o histórico do que aconteceu.

-- 1) Destinos da sobra ganham ligação com o modelo (os itens já têm).
alter table public.month_allocations
  add column if not exists template_allocation_id uuid
  references public.template_allocations(id) on delete set null;
create index if not exists month_allocations_template_idx
  on public.month_allocations (template_allocation_id);

-- 2) Dia 1 do mês atual, no horário de Brasília.
create or replace function public.current_ref_month()
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', now() at time zone 'America/Sao_Paulo')::date
$$;

-- 3) ensure_month: igual à anterior, agora ligando os destinos ao modelo.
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

-- 4) Itens do modelo -> meses futuros.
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

drop trigger if exists template_items_sync_ins on public.template_items;
drop trigger if exists template_items_sync_upd on public.template_items;
drop trigger if exists template_items_sync_del on public.template_items;
create trigger template_items_sync_ins after insert on public.template_items
  for each row execute function public.sync_template_item();
create trigger template_items_sync_upd after update on public.template_items
  for each row execute function public.sync_template_item();
create trigger template_items_sync_del before delete on public.template_items
  for each row execute function public.sync_template_item();

-- 5) Destinos do modelo -> meses futuros.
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

drop trigger if exists template_allocations_sync_ins on public.template_allocations;
drop trigger if exists template_allocations_sync_upd on public.template_allocations;
drop trigger if exists template_allocations_sync_del on public.template_allocations;
create trigger template_allocations_sync_ins after insert on public.template_allocations
  for each row execute function public.sync_template_allocation();
create trigger template_allocations_sync_upd after update on public.template_allocations
  for each row execute function public.sync_template_allocation();
create trigger template_allocations_sync_del before delete on public.template_allocations
  for each row execute function public.sync_template_allocation();

revoke execute on function public.current_ref_month() from public, anon;
grant execute on function public.current_ref_month() to authenticated;

-- 6) Correção única: meses futuros abertos com o modelo antigo são refeitos
--    do zero na próxima vez que alguém abrir (ensure_month copia o modelo atual).
delete from public.months where ref_month > public.current_ref_month();
