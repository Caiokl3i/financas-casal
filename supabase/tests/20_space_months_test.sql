-- Mês e modelo fixo por espaço: cada espaço abre o próprio mês, com o próprio modelo,
-- respeitando o mês de início (starts_on) de cada pessoa.
--   Caio 00000000-0000-0000-0000-0000000000c1 · Ana 00000000-0000-0000-0000-0000000000a2

-- Preparação (superusuário) ------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'caio.victor.santos12@gmail.com'),
  ('00000000-0000-0000-0000-0000000000a1', 'JuliaAndradeCamera@gmail.com');
-- Liga as pessoas do seed às contas pelo e-mail (como já está na produção; sem
-- o gatilho link_person_on_signup, removido na 0009).
update public.people p set user_id = u.id
  from auth.users u
 where lower(u.email) = p.email and p.user_id is null;

insert into public.spaces (id, kind) values ('00000000-0000-0000-0000-00000000005a', 'solo');
insert into public.people (name, color, email, position, space_id, starts_on)
values ('Ana', 'green', 'ana@example.com', 0, '00000000-0000-0000-0000-00000000005a', '2026-12-01');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a2', 'ana@example.com');
update public.people set user_id = '00000000-0000-0000-0000-0000000000a2' where email = 'ana@example.com';
update public.spaces set created_by = '00000000-0000-0000-0000-0000000000a2'
 where id = '00000000-0000-0000-0000-00000000005a';

-- Bia: segunda pessoa do espaço da Ana, começa daqui a 2 meses.
insert into public.people (name, color, email, position, space_id, starts_on)
values ('Bia', 'orange', 'bia@example.com', 1, '00000000-0000-0000-0000-00000000005a',
        (public.current_ref_month() + interval '2 months')::date);

select set_config('teste.bia', p.id::text, false) from public.people p where p.email = 'bia@example.com';
select set_config('teste.ana', p.id::text, false) from public.people p where p.email = 'ana@example.com';
select set_config('teste.mais1', (public.current_ref_month() + interval '1 month')::date::text, false);
select set_config('teste.mais2', (public.current_ref_month() + interval '2 months')::date::text, false);

-- a) Caio e Ana abrem o mesmo mês: cada um ganha o seu ---------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"caio.victor.santos12@gmail.com"}';
select public.ensure_month('2026-12-01') as m \gset
select set_config('teste.mes_caio', :'m', false);
-- Caio também abre o mês +1 (para o teste e).
select public.ensure_month(current_setting('teste.mais1')::date) as m \gset
select set_config('teste.mes_caio_mais1', :'m', false);
commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","email":"ana@example.com"}';
select public.ensure_month('2026-12-01') as m \gset
select set_config('teste.mes_ana', :'m', false);
commit;

do $$
declare v_n int;
begin
  select count(*) into v_n from public.months where ref_month = '2026-12-01';
  if v_n <> 2 then raise exception 'a) esperado 2 meses de 2026-12, veio %', v_n; end if;
  if current_setting('teste.mes_caio') = current_setting('teste.mes_ana') then
    raise exception 'a) Caio e Ana ficaram com o mesmo mês';
  end if;
  -- O mês da Ana não tem item do Caio (nem de ninguém de outro espaço).
  select count(*) into v_n from public.month_items mi
   join public.people p on p.id = mi.person_id
   where mi.month_id = current_setting('teste.mes_ana')::uuid
     and p.space_id <> '00000000-0000-0000-0000-00000000005a';
  if v_n <> 0 then raise exception 'a) mês da Ana tem % itens de outro espaço', v_n; end if;
  select count(*) into v_n from public.month_items where month_id = current_setting('teste.mes_ana')::uuid;
  if v_n <> 0 then raise exception 'a) mês da Ana deveria estar vazio (sem modelo), veio %', v_n; end if;
  -- E o espaço de cada mês é o de quem abriu.
  if (select space_id from public.months where id = current_setting('teste.mes_ana')::uuid)
     is distinct from '00000000-0000-0000-0000-00000000005a'::uuid then
    raise exception 'a) mês da Ana no espaço errado';
  end if;
end;
$$;

-- b) Totais do mês do Caio ---------------------------------------------------------
do $$
declare v_inc int; v_exp int;
begin
  select coalesce(sum(amount_cents) filter (where kind = 'income'), 0),
         coalesce(sum(amount_cents) filter (where kind = 'expense'), 0)
    into v_inc, v_exp
    from public.month_items where month_id = current_setting('teste.mes_caio')::uuid;
  if v_inc <> 655000 then raise exception 'b) income esperado 655000, veio %', v_inc; end if;
  if v_exp <> 366189 then raise exception 'b) expense esperado 366189, veio %', v_exp; end if;
end;
$$;

-- c) Bia começa em +2: item de modelo só aparece no mês +2 --------------------------
-- Ana abre +1; o mês +2 (além do limite de ensure_month) é criado direto, como superusuário.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","email":"ana@example.com"}';
select public.ensure_month(current_setting('teste.mais1')::date) as m \gset
select set_config('teste.ana_mais1', :'m', false);
commit;

insert into public.months (space_id, ref_month)
values ('00000000-0000-0000-0000-00000000005a', current_setting('teste.mais2')::date)
returning id \gset
select set_config('teste.ana_mais2', :'id', false);

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","email":"ana@example.com"}';
insert into public.template_items (person_id, kind, description, amount_cents)
values (current_setting('teste.bia')::uuid, 'expense', 'Gasto da Bia', 5000)
returning id as ti \gset
select set_config('teste.item_bia', :'ti', false);
-- Item da própria Ana: entra nos dois meses (e) usa isto.
insert into public.template_items (person_id, kind, description, amount_cents)
values (current_setting('teste.ana')::uuid, 'expense', 'Gasto da Ana', 7000)
returning id as ti \gset
select set_config('teste.item_ana', :'ti', false);
commit;

do $$
declare v_n int;
begin
  select count(*) into v_n from public.month_items
   where month_id = current_setting('teste.ana_mais1')::uuid
     and template_item_id = current_setting('teste.item_bia')::uuid;
  if v_n <> 0 then raise exception 'c) item da Bia apareceu no mês +1 (antes do início dela): %', v_n; end if;
  select count(*) into v_n from public.month_items
   where month_id = current_setting('teste.ana_mais2')::uuid
     and template_item_id = current_setting('teste.item_bia')::uuid;
  if v_n <> 1 then raise exception 'c) item da Bia deveria estar no mês +2, veio %', v_n; end if;
  -- Item da Ana (começa antes): nos dois meses.
  select count(*) into v_n from public.month_items
   where template_item_id = current_setting('teste.item_ana')::uuid
     and month_id in (current_setting('teste.ana_mais1')::uuid, current_setting('teste.ana_mais2')::uuid);
  if v_n <> 2 then raise exception 'c) item da Ana deveria estar nos 2 meses, veio %', v_n; end if;
end;
$$;

-- d) ensure_month é idempotente ------------------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"caio.victor.santos12@gmail.com"}';
do $$
declare v1 uuid; v2 uuid;
begin
  v1 := public.ensure_month('2026-12-01');
  v2 := public.ensure_month('2026-12-01');
  if v1 is distinct from v2 then raise exception 'd) ids diferentes: % e %', v1, v2; end if;
  if v1 is distinct from current_setting('teste.mes_caio')::uuid then
    raise exception 'd) id mudou em relação à primeira abertura';
  end if;
end;
$$;
commit;

-- e) Item de modelo da Ana não vaza para meses futuros do Caio --------------------------
do $$
declare v_n int;
begin
  select count(*) into v_n from public.month_items
   where month_id = current_setting('teste.mes_caio_mais1')::uuid
     and template_item_id = current_setting('teste.item_ana')::uuid;
  if v_n <> 0 then raise exception 'e) item da Ana apareceu no mês futuro do Caio: %', v_n; end if;
  select count(*) into v_n from public.month_items mi
   join public.months m on m.id = mi.month_id
   where mi.template_item_id = current_setting('teste.item_ana')::uuid
     and m.space_id <> '00000000-0000-0000-0000-00000000005a';
  if v_n <> 0 then raise exception 'e) item da Ana em mês de outro espaço: %', v_n; end if;
end;
$$;
