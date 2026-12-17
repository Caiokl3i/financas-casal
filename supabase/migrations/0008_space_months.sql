-- Mês e modelo fixo por espaço: ensure_month e os gatilhos de sincronização passam a
-- trabalhar só no espaço de quem chama, respeitando o mês de início (starts_on) de cada pessoa.
-- Continuam `security invoker`: a RLS "só o meu espaço" (0007) já limita o acesso.

begin;

-- 1) ensure_month: um mês por (espaço, ref_month), com o modelo do espaço.
create or replace function public.ensure_month(p_ref date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_person uuid := public.current_person_id();
  v_space uuid := public.current_space_id();
begin
  if v_person is null or v_space is null then
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  if extract(day from p_ref) <> 1 then
    raise exception 'ref_month deve ser o dia 1' using errcode = '22023';
  end if;
  if p_ref > (public.current_ref_month() + interval '1 month')::date then
    raise exception 'só é possível abrir até 1 mês à frente' using errcode = '22023';
  end if;

  insert into public.months (space_id, ref_month, created_by)
  values (v_space, p_ref, v_person)
  on conflict (space_id, ref_month) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from public.months where space_id = v_space and ref_month = p_ref;
    return v_id;
  end if;

  -- Só as pessoas do espaço que já começaram em p_ref.
  insert into public.month_items (month_id, person_id, kind, description, amount_cents, position, template_item_id)
  select v_id, t.person_id, t.kind, t.description, t.amount_cents, t.position, t.id
  from public.template_items t
  join public.people p on p.id = t.person_id
  where t.space_id = v_space
    and p.space_id = v_space
    and p.starts_on <= p_ref;

  insert into public.month_allocations (month_id, label, amount_cents, color, position, template_allocation_id)
  select v_id, a.label, a.amount_cents, a.color, a.position, a.id
  from public.template_allocations a
  where a.space_id = v_space;

  return v_id;
end;
$$;

-- 2) Itens do modelo -> meses futuros do mesmo espaço (e só depois do início da pessoa).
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
    join public.people p on p.id = new.person_id
    where m.space_id = new.space_id
      and m.ref_month > public.current_ref_month()
      and m.ref_month >= p.starts_on
      and not exists (select 1 from public.month_items mi where mi.month_id = m.id and mi.template_item_id = new.id);
    return new;
  elsif tg_op = 'UPDATE' then
    update public.month_items mi
       set description = new.description, amount_cents = new.amount_cents, position = new.position
      from public.months m
      join public.people p on p.id = new.person_id
     where mi.month_id = m.id
       and m.space_id = new.space_id
       and m.ref_month > public.current_ref_month()
       and m.ref_month >= p.starts_on
       and mi.template_item_id = new.id;
    return new;
  else -- DELETE (antes do "on delete set null" cortar a ligação); a RLS já limita ao espaço
    delete from public.month_items mi
     using public.months m
     where mi.month_id = m.id and m.ref_month > public.current_ref_month()
       and mi.template_item_id = old.id;
    return old;
  end if;
end;
$$;

-- 3) Destinos do modelo -> meses futuros do mesmo espaço.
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
    where m.space_id = new.space_id
      and m.ref_month > public.current_ref_month()
      and not exists (select 1 from public.month_allocations ma where ma.month_id = m.id and ma.template_allocation_id = new.id);
    return new;
  elsif tg_op = 'UPDATE' then
    update public.month_allocations ma
       set label = new.label, amount_cents = new.amount_cents, color = new.color, position = new.position
      from public.months m
     where ma.month_id = m.id
       and m.space_id = new.space_id
       and m.ref_month > public.current_ref_month()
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
