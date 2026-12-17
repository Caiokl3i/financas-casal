-- ate-migracao: 0008
-- Espaços: cada usuário só enxerga e altera os dados do próprio espaço (RLS).
-- Convenção: agir como usuário = role authenticated + request.jwt.claims.
--   Caio   00000000-0000-0000-0000-0000000000c1 (seed 0003)
--   Júlia  00000000-0000-0000-0000-0000000000a1 (seed 0003)
--   Ana    00000000-0000-0000-0000-0000000000a2 (espaço solo criado aqui)
--   Sem espaço 00000000-0000-0000-0000-0000000000f0 (conta sem pessoa ligada)

-- Preparação (superusuário) ------------------------------------------------

-- Caio e Júlia já existem em `people` (seed); o gatilho link_person_on_signup liga o user_id.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'caio.victor.santos12@gmail.com'),
  ('00000000-0000-0000-0000-0000000000a1', 'JuliaAndradeCamera@gmail.com');

-- Espaço solo da Ana, com a pessoa dela.
insert into public.spaces (id, kind) values ('00000000-0000-0000-0000-00000000005a', 'solo');
insert into public.people (name, color, email, position, space_id, starts_on)
values ('Ana', 'green', 'ana@example.com', 0, '00000000-0000-0000-0000-00000000005a', '2026-12-01');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a2', 'ana@example.com');
update public.people set user_id = '00000000-0000-0000-0000-0000000000a2' where email = 'ana@example.com';
update public.spaces set created_by = '00000000-0000-0000-0000-0000000000a2'
 where id = '00000000-0000-0000-0000-00000000005a';

-- "Sem espaço": conta em auth.users sem pessoa (o guard_signup bloquearia; desligado só aqui).
alter table auth.users disable trigger guard_signup;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f0', 'sem.espaco@example.com');
alter table auth.users enable trigger guard_signup;

-- Um item de compras do Caio (para o teste d).
insert into public.shopping_items (label, space_id)
select 'Geladeira', p.space_id from public.people p where p.email = 'caio.victor.santos12@gmail.com';

-- Estrutura ------------------------------------------------------------------

do $$
declare
  v_tab text;
  v_n int;
begin
  -- Nenhuma política antiga (*_all, people_read) sobrou.
  select count(*) into v_n from pg_policies
   where schemaname = 'public' and (policyname like '%\_all' or policyname = 'people_read');
  if v_n <> 0 then
    raise exception 'políticas antigas ainda existem: %', v_n;
  end if;

  -- Toda tabela de dados: space_id not null, com default, índice e política.
  foreach v_tab in array array['template_items','template_allocations','months','month_items',
                               'month_allocations','shopping_items','achievements'] loop
    if not exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = v_tab and column_name = 'space_id'
                      and is_nullable = 'NO' and column_default like '%current_space_id()%') then
      raise exception '%.space_id sem not null/default', v_tab;
    end if;
    if not exists (select 1 from pg_indexes
                    where schemaname = 'public' and tablename = v_tab and indexdef like '%(space_id%') then
      raise exception '%.space_id sem índice', v_tab;
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = v_tab) then
      raise exception '% sem política', v_tab;
    end if;
  end loop;

  -- Tipos antigos removidos.
  if exists (select 1 from pg_type where typname in ('person_color', 'dest_color')) then
    raise exception 'tipos person_color/dest_color ainda existem';
  end if;

  -- Caio e Júlia no mesmo espaço couple.
  select count(distinct p.space_id) into v_n
    from public.people p join public.spaces s on s.id = p.space_id
   where s.kind = 'couple' and p.email in ('caio.victor.santos12@gmail.com', 'juliaandradecamera@gmail.com');
  if v_n <> 1 then
    raise exception 'Caio e Júlia deveriam estar no mesmo espaço couple';
  end if;
end;
$$;

-- a) Caio vê as 2 pessoas e os 20 itens do seed --------------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"caio.victor.santos12@gmail.com"}';
do $$
declare v_n int;
begin
  select count(*) into v_n from public.people;
  if v_n <> 2 then raise exception 'a) Caio: people esperado 2, veio %', v_n; end if;
  select count(*) into v_n from public.template_items;
  if v_n <> 20 then raise exception 'a) Caio: template_items esperado 20, veio %', v_n; end if;
  select count(*) into v_n from public.spaces;
  if v_n <> 1 then raise exception 'a) Caio: spaces esperado 1, veio %', v_n; end if;
  if public.current_person_id() is distinct from
     (select id from public.people where email = 'caio.victor.santos12@gmail.com') then
    raise exception 'a) current_person_id do Caio errado';
  end if;
end;
$$;
commit;

-- b, c, d, e, f, h) Ana (espaço solo) -----------------------------------------
-- Ids do Caio, lidos como superusuário para os testes e) e h) (a Ana não os enxerga).
select set_config('teste.caio_space', p.space_id::text, false),
       set_config('teste.caio_person', p.id::text, false)
  from public.people p where p.email = 'caio.victor.santos12@gmail.com';

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","email":"ana@example.com"}';
do $$
declare
  v_n int;
begin
  -- b) só o próprio espaço
  select count(*) into v_n from public.template_items;
  if v_n <> 0 then raise exception 'b) Ana: template_items esperado 0, veio %', v_n; end if;
  select count(*) into v_n from public.people;
  if v_n <> 1 then raise exception 'b) Ana: people esperado 1, veio %', v_n; end if;
  select count(*) into v_n from public.spaces;
  if v_n <> 1 then raise exception 'b) Ana: spaces esperado 1, veio %', v_n; end if;

  -- c) update em linhas do Caio não afeta nada
  update public.template_items set amount_cents = 1;
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'c) Ana: update afetou % linhas', v_n; end if;

  -- d) delete em compras do Caio não afeta nada
  delete from public.shopping_items;
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'd) Ana: delete afetou % linhas', v_n; end if;
end;
$$;

-- e) insert forjando o space_id do Caio -> 42501
do $$
begin
  insert into public.shopping_items (label, space_id) values ('x', current_setting('teste.caio_space')::uuid);
  raise exception 'deveria ter falhado';
exception when insufficient_privilege then null;
end;
$$;

-- h) item do modelo na pessoa do Caio -> 42501
do $$
begin
  insert into public.template_items (person_id, kind, amount_cents) values (current_setting('teste.caio_person')::uuid, 'expense', 100);
  raise exception 'deveria ter falhado';
exception when insufficient_privilege then null;
end;
$$;

-- f) insert sem space_id cai no espaço da Ana
do $$
declare v_space uuid;
begin
  insert into public.shopping_items (label) values ('x') returning space_id into v_space;
  if v_space is distinct from '00000000-0000-0000-0000-00000000005a'::uuid then
    raise exception 'f) Ana: space_id gravado %', v_space;
  end if;
end;
$$;
commit;

-- c, d) conferência como superusuário: dados do Caio intactos.
do $$
declare v_n int;
begin
  select coalesce(sum(t.amount_cents), 0) into v_n from public.template_items t;
  if v_n <> 1021189 then raise exception 'c) soma do modelo do Caio mudou: %', v_n; end if;
  if not exists (select 1 from public.shopping_items where label = 'Geladeira') then
    raise exception 'd) compra do Caio foi apagada';
  end if;
end;
$$;

-- g) usuário sem espaço não lê nem insere -------------------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f0","email":"sem.espaco@example.com"}';
do $$
declare v_n int;
begin
  select count(*) into v_n from public.template_items;
  if v_n <> 0 then raise exception 'g) sem espaço: template_items esperado 0, veio %', v_n; end if;
  select count(*) into v_n from public.people;
  if v_n <> 0 then raise exception 'g) sem espaço: people esperado 0, veio %', v_n; end if;
  select count(*) into v_n from public.spaces;
  if v_n <> 0 then raise exception 'g) sem espaço: spaces esperado 0, veio %', v_n; end if;
  if public.current_space_id() is not null then raise exception 'g) current_space_id deveria ser null'; end if;
end;
$$;
do $$
begin
  insert into public.shopping_items (label) values ('x');
  raise exception 'deveria ter falhado';
exception when not_null_violation or insufficient_privilege then null;
end;
$$;
commit;

do $$
begin
  if exists (select 1 from public.shopping_items where space_id is null) then
    raise exception 'g) linha sem espaço gravada';
  end if;
  -- Só a Geladeira do Caio e o 'x' da Ana.
  if (select count(*) from public.shopping_items) <> 2 then
    raise exception 'g) compras esperadas 2, veio %', (select count(*) from public.shopping_items);
  end if;
end;
$$;

-- i) cor única por espaço -> 23505 ---------------------------------------------
do $$
begin
  insert into public.people (name, color, email, position, space_id, starts_on)
  values ('Bia', 'green', 'bia@example.com', 1, '00000000-0000-0000-0000-00000000005a', '2026-12-01');
  raise exception 'deveria ter falhado';
exception when unique_violation then null;
end;
$$;

-- j) Júlia ligada pelo gatilho; Caio também ---------------------------------------
do $$
begin
  if (select user_id from public.people where email = 'juliaandradecamera@gmail.com')
     is distinct from '00000000-0000-0000-0000-0000000000a1'::uuid then
    raise exception 'j) Júlia não foi ligada ao usuário';
  end if;
  if (select user_id from public.people where email = 'caio.victor.santos12@gmail.com')
     is distinct from '00000000-0000-0000-0000-0000000000c1'::uuid then
    raise exception 'j) Caio não foi ligado ao usuário';
  end if;
end;
$$;

-- Permissões das funções novas.
do $$
begin
  if not has_function_privilege('authenticated', 'public.current_space_id()', 'execute') then
    raise exception 'authenticated deveria executar current_space_id';
  end if;
  if has_function_privilege('anon', 'public.current_space_id()', 'execute') then
    raise exception 'anon não deveria executar current_space_id';
  end if;
  if has_function_privilege('authenticated', 'public.link_person_on_signup()', 'execute')
     or has_function_privilege('anon', 'public.link_person_on_signup()', 'execute') then
    raise exception 'link_person_on_signup não deveria ser executável';
  end if;
  if has_table_privilege('anon', 'public.spaces', 'select') then
    raise exception 'anon não deveria ler spaces';
  end if;
  if has_table_privilege('authenticated', 'public.spaces', 'insert') then
    raise exception 'authenticated não deveria inserir em spaces';
  end if;
end;
$$;
