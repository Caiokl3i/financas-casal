-- Referências entre espaços: uma linha só pode apontar (month_id, person_id,
-- template_item_id, template_allocation_id, shopping_item_id) para linhas do
-- PRÓPRIO espaço. A RLS não vê isso (a checagem de chave estrangeira ignora a RLS);
-- quem barra são as chaves compostas (coluna, space_id) da 0007.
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

select set_config('teste.caio_space', p.space_id::text, false),
       set_config('teste.caio_person', p.id::text, false)
  from public.people p where p.email = 'caio.victor.santos12@gmail.com';
select set_config('teste.ana_person', p.id::text, false)
  from public.people p where p.email = 'ana@example.com';

-- Linhas do Caio (mês, item e destino do modelo, compra).
insert into public.months (space_id, ref_month)
values (current_setting('teste.caio_space')::uuid, '2026-11-01') returning id as v \gset
select set_config('teste.caio_mes', :'v', false);
select set_config('teste.caio_item', t.id::text, false)
  from public.template_items t where t.description = 'Gasolina';
select set_config('teste.caio_destino', a.id::text, false)
  from public.template_allocations a order by a.position limit 1;
insert into public.shopping_items (label, space_id)
values ('Geladeira', current_setting('teste.caio_space')::uuid) returning id as v \gset
select set_config('teste.caio_compra', :'v', false);

-- Mês da Ana (para os itens de teste que apontam para pessoa/modelo de outro espaço).
insert into public.months (space_id, ref_month)
values ('00000000-0000-0000-0000-00000000005a', '2026-11-01') returning id as v \gset
select set_config('teste.ana_mes', :'v', false);

-- a..f) Ana tenta apontar para linhas do Caio ---------------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","email":"ana@example.com"}';

-- a) item no mês do Caio (pessoa da Ana, space_id da Ana) -> recusado
do $$
begin
  insert into public.month_items (month_id, person_id, kind, amount_cents)
  values (current_setting('teste.caio_mes')::uuid, current_setting('teste.ana_person')::uuid, 'expense', 100);
  raise exception 'a) item no mês do Caio deveria ter falhado';
exception when foreign_key_violation or insufficient_privilege then null;
end;
$$;

-- b) destino no mês do Caio -> recusado
do $$
begin
  insert into public.month_allocations (month_id, label, amount_cents)
  values (current_setting('teste.caio_mes')::uuid, 'x', 100);
  raise exception 'b) destino no mês do Caio deveria ter falhado';
exception when foreign_key_violation or insufficient_privilege then null;
end;
$$;

-- c) conquista ligada à compra do Caio -> recusado
do $$
begin
  insert into public.achievements (title, shopping_item_id)
  values ('x', current_setting('teste.caio_compra')::uuid);
  raise exception 'c) conquista com compra do Caio deveria ter falhado';
exception when foreign_key_violation or insufficient_privilege then null;
end;
$$;

-- d) item do mês da Ana na pessoa do Caio -> recusado
do $$
begin
  insert into public.month_items (month_id, person_id, kind, amount_cents)
  values (current_setting('teste.ana_mes')::uuid, current_setting('teste.caio_person')::uuid, 'expense', 100);
  raise exception 'd) item na pessoa do Caio deveria ter falhado';
exception when foreign_key_violation or insufficient_privilege then null;
end;
$$;

-- e) item do mês da Ana ligado ao item de modelo do Caio -> recusado
do $$
begin
  insert into public.month_items (month_id, person_id, kind, amount_cents, template_item_id)
  values (current_setting('teste.ana_mes')::uuid, current_setting('teste.ana_person')::uuid, 'expense', 100,
          current_setting('teste.caio_item')::uuid);
  raise exception 'e) item ligado ao modelo do Caio deveria ter falhado';
exception when foreign_key_violation or insufficient_privilege then null;
end;
$$;

-- f) destino do mês da Ana ligado ao destino de modelo do Caio -> recusado
do $$
begin
  insert into public.month_allocations (month_id, label, amount_cents, template_allocation_id)
  values (current_setting('teste.ana_mes')::uuid, 'x', 100, current_setting('teste.caio_destino')::uuid);
  raise exception 'f) destino ligado ao modelo do Caio deveria ter falhado';
exception when foreign_key_violation or insufficient_privilege then null;
end;
$$;

-- g) as mesmas linhas no próprio espaço passam
insert into public.month_items (month_id, person_id, kind, amount_cents)
values (current_setting('teste.ana_mes')::uuid, current_setting('teste.ana_person')::uuid, 'expense', 100);
insert into public.month_allocations (month_id, label, amount_cents)
values (current_setting('teste.ana_mes')::uuid, 'x', 100);
insert into public.shopping_items (label) values ('Bicicleta') returning id as v \gset
insert into public.achievements (title, shopping_item_id) values ('Bicicleta', :'v');
commit;

-- h) nem o superusuário consegue misturar espaços (é regra da tabela, não da RLS)
do $$
begin
  insert into public.month_items (month_id, person_id, kind, amount_cents, space_id)
  values (current_setting('teste.caio_mes')::uuid, current_setting('teste.ana_person')::uuid, 'expense', 100,
          '00000000-0000-0000-0000-00000000005a');
  raise exception 'h) superusuário misturou espaços';
exception when foreign_key_violation then null;
end;
$$;

do $$
begin
  if exists (select 1 from public.month_items mi join public.months m on m.id = mi.month_id
              where mi.space_id <> m.space_id)
     or exists (select 1 from public.month_allocations ma join public.months m on m.id = ma.month_id
                 where ma.space_id <> m.space_id)
     or exists (select 1 from public.achievements a join public.shopping_items s on s.id = a.shopping_item_id
                 where a.space_id <> s.space_id) then
    raise exception 'linha apontando para outro espaço foi gravada';
  end if;
end;
$$;

-- Apagar continua igual a antes ----------------------------------------------------
-- i) Caio abre o mês atual; apagar o item de modelo só corta a ligação (não apaga o
--    item do mês atual); apagar o destino de modelo idem.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"caio.victor.santos12@gmail.com"}';
select public.ensure_month(public.current_ref_month()) as v \gset
select set_config('teste.caio_atual', :'v', false);
delete from public.template_items where id = current_setting('teste.caio_item')::uuid;
delete from public.template_allocations where id = current_setting('teste.caio_destino')::uuid;
commit;

do $$
begin
  if not exists (select 1 from public.month_items
                  where month_id = current_setting('teste.caio_atual')::uuid
                    and description = 'Gasolina' and template_item_id is null) then
    raise exception 'i) item do mês atual deveria continuar, sem ligação com o modelo';
  end if;
  if exists (select 1 from public.month_allocations
              where month_id = current_setting('teste.caio_atual')::uuid
                and template_allocation_id = current_setting('teste.caio_destino')::uuid) then
    raise exception 'i) destino do mês atual ainda ligado ao destino apagado';
  end if;
  if (select count(*) from public.month_allocations
       where month_id = current_setting('teste.caio_atual')::uuid and template_allocation_id is null) <> 1 then
    raise exception 'i) destino do mês atual deveria continuar, sem ligação com o modelo';
  end if;
end;
$$;

-- j) apagar a compra só corta a ligação da conquista
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","email":"ana@example.com"}';
delete from public.shopping_items where label = 'Bicicleta';
commit;
do $$
begin
  if not exists (select 1 from public.achievements where title = 'Bicicleta' and shopping_item_id is null) then
    raise exception 'j) conquista deveria continuar, sem ligação com a compra';
  end if;
end;
$$;

-- k) apagar o mês apaga os itens e destinos dele
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"caio.victor.santos12@gmail.com"}';
delete from public.months where id = current_setting('teste.caio_atual')::uuid;
commit;
do $$
begin
  if exists (select 1 from public.month_items where month_id = current_setting('teste.caio_atual')::uuid)
     or exists (select 1 from public.month_allocations where month_id = current_setting('teste.caio_atual')::uuid) then
    raise exception 'k) itens/destinos do mês apagado ficaram';
  end if;
end;
$$;

-- l) apagar a pessoa apaga os itens dela (modelo e mês)
delete from public.people where id = current_setting('teste.ana_person')::uuid;
do $$
begin
  if exists (select 1 from public.month_items where person_id = current_setting('teste.ana_person')::uuid)
     or exists (select 1 from public.template_items where person_id = current_setting('teste.ana_person')::uuid) then
    raise exception 'l) itens da pessoa apagada ficaram';
  end if;
end;
$$;
