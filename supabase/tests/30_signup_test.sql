-- Cadastro aberto (0009): qualquer conta nova monta o próprio espaço com
-- create_space() e cada pessoa edita só nome e cor (a própria ou a do casal
-- que ainda não tem conta).
--   Bia 00000000-0000-0000-0000-00000000b1b1 · Edu 00000000-0000-0000-0000-00000000e1e1

-- Preparação (superusuário) ------------------------------------------------
-- Contas sem pessoa ligada: sem o guard_signup, entram sem bloqueio.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000b1b1', 'Bia@Example.com'),
  ('00000000-0000-0000-0000-00000000e1e1', 'edu@example.com');

-- Gatilhos e funções do cadastro fechado foram removidos.
do $$
begin
  if exists (select 1 from pg_trigger where tgname in ('guard_signup', 'link_person_on_signup')) then
    raise exception 'gatilhos do cadastro fechado ainda existem';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public'
                and p.proname in ('guard_signup', 'first_access', 'link_person_on_signup')) then
    raise exception 'funções do cadastro fechado ainda existem';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'people'
                and column_name = 'email' and is_nullable = 'NO') then
    raise exception 'people.email deveria aceitar nulo';
  end if;
  if has_function_privilege('anon', 'public.create_space(public.space_kind, text, text, text, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.create_space(public.space_kind, text, text, text, text)', 'execute') then
    raise exception 'create_space: execute só para authenticated';
  end if;
end;
$$;

-- a, b) Bia monta um espaço casal -------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b1b1","email":"Bia@Example.com"}';
do $$
declare
  v_space uuid;
  v_n int;
begin
  -- a) cria e devolve o id
  v_space := public.create_space('couple', 'Bia', 'green', 'Cris', 'purple');
  if v_space is null then raise exception 'a) create_space devolveu nulo'; end if;

  select count(*) into v_n from public.people;
  if v_n <> 2 then raise exception 'a) Bia: people esperado 2, veio %', v_n; end if;
  if not exists (select 1 from public.people
                  where name = 'Bia' and color = 'green' and position = 0 and space_id = v_space
                    and user_id = '00000000-0000-0000-0000-00000000b1b1'
                    and email is null
                    and starts_on = public.current_ref_month()) then
    raise exception 'a) pessoa da Bia errada';
  end if;
  if not exists (select 1 from public.people
                  where name = 'Cris' and color = 'purple' and position = 1 and space_id = v_space
                    and user_id is null and email is null
                    and starts_on = public.current_ref_month()) then
    raise exception 'a) pessoa Cris errada';
  end if;
  if not exists (select 1 from public.spaces
                  where id = v_space and kind = 'couple'
                    and created_by = '00000000-0000-0000-0000-00000000b1b1') then
    raise exception 'a) espaço da Bia errado';
  end if;

  -- b) segunda chamada (clique duplo) -> conflito, e continua 1 espaço
  begin
    perform public.create_space('couple', 'Bia', 'green', 'Cris', 'purple');
    raise exception 'b) segundo create_space deveria ter falhado';
  exception when unique_violation then null;
  end;
end;
$$;
commit;

do $$ begin
  if (select count(*) from public.spaces where created_by = '00000000-0000-0000-0000-00000000b1b1') <> 1 then
    raise exception 'b) Bia deveria ter 1 espaço só';
  end if;
end $$;

-- c, d, e, f) Edu --------------------------------------------------------------
-- Claims sem e-mail (o create_space nunca grava e-mail).
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000e1e1"}';
do $$
declare
  v_space uuid;
  v_n int;
begin
  -- c) cores iguais
  begin
    perform public.create_space('couple', 'Edu', 'blue', 'Fê', 'blue');
    raise exception 'c) cores iguais deveria ter falhado';
  exception when invalid_parameter_value then
    if sqlerrm <> 'As duas pessoas precisam de cores diferentes' then
      raise exception 'c) mensagem errada: %', sqlerrm;
    end if;
  end;
  if exists (select 1 from public.spaces) then
    raise exception 'c) não deveria ter criado espaço';
  end if;

  -- d) nome em branco
  begin
    perform public.create_space('solo', '  ', 'blue');
    raise exception 'd) nome em branco deveria ter falhado';
  exception when invalid_parameter_value then
    if sqlerrm <> 'Nome precisa ter de 1 a 40 letras' then
      raise exception 'd) mensagem errada: %', sqlerrm;
    end if;
  end;

  -- d2) nome do parceiro com 41 letras
  begin
    perform public.create_space('couple', 'Edu', 'blue', repeat('x', 41), 'pink');
    raise exception 'd2) nome longo deveria ter falhado';
  exception when invalid_parameter_value then
    if sqlerrm <> 'Nome precisa ter de 1 a 40 letras' then
      raise exception 'd2) mensagem errada: %', sqlerrm;
    end if;
  end;

  -- d3) sem cor (a própria, ou a do parceiro no casal)
  begin
    perform public.create_space('solo', 'Edu', null);
    raise exception 'd3) sem cor deveria ter falhado';
  exception when invalid_parameter_value then
    if sqlerrm <> 'Escolha uma cor' then
      raise exception 'd3) mensagem errada: %', sqlerrm;
    end if;
  end;
  begin
    perform public.create_space('couple', 'Edu', 'blue', 'Fê', null);
    raise exception 'd4) parceiro sem cor deveria ter falhado';
  exception when invalid_parameter_value then
    if sqlerrm <> 'Escolha uma cor' then
      raise exception 'd4) mensagem errada: %', sqlerrm;
    end if;
  end;

  -- e) sozinho com parceiro
  begin
    perform public.create_space('solo', 'Edu', 'blue', 'Fê', 'pink');
    raise exception 'e) sozinho com parceiro deveria ter falhado';
  exception when invalid_parameter_value then
    if sqlerrm <> 'Dados do casal incompletos' then
      raise exception 'e) mensagem errada: %', sqlerrm;
    end if;
  end;

  -- e2) casal sem parceiro
  begin
    perform public.create_space('couple', 'Edu', 'blue');
    raise exception 'e2) casal sem parceiro deveria ter falhado';
  exception when invalid_parameter_value then
    if sqlerrm <> 'Dados do casal incompletos' then
      raise exception 'e2) mensagem errada: %', sqlerrm;
    end if;
  end;

  -- e3) cor fora da paleta -> check de people
  begin
    perform public.create_space('solo', 'Edu', 'red');
    raise exception 'e3) cor fora da paleta deveria ter falhado';
  exception when check_violation then null;
  end;
  if exists (select 1 from public.spaces) then
    raise exception 'c-e) nenhuma tentativa deveria ter deixado espaço';
  end if;

  -- f) sozinho funciona (nome com espaços nas pontas é aparado); a cor só precisa
  --    ser única dentro do espaço
  v_space := public.create_space('solo', ' Edu ', 'blue');
  select count(*) into v_n from public.people;
  if v_n <> 1 then raise exception 'f) Edu: people esperado 1, veio %', v_n; end if;
  if not exists (select 1 from public.people
                  where name = 'Edu' and color = 'blue' and space_id = v_space
                    and user_id = '00000000-0000-0000-0000-00000000e1e1' and email is null) then
    raise exception 'f) pessoa do Edu errada';
  end if;
  if (select kind from public.spaces where id = v_space) <> 'solo' then
    raise exception 'f) espaço do Edu deveria ser solo';
  end if;
end;
$$;
commit;

-- c-e) as tentativas recusadas não deixaram espaço: o Edu tem só o de f).
do $$ begin
  if (select count(*) from public.spaces where created_by = '00000000-0000-0000-0000-00000000e1e1') <> 1 then
    raise exception 'c-e) Edu deveria ter 1 espaço só';
  end if;
end $$;

-- Ids lidos como superusuário.
select set_config('teste.bia_person', id::text, false) from public.people where name = 'Bia';
select set_config('teste.cris_person', id::text, false) from public.people where name = 'Cris';

-- g, h, i) Bia edita nome e cor -----------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b1b1","email":"bia@example.com"}';
do $$
declare v_n int;
begin
  -- g) renomeia a Cris (sem conta)
  update public.people set name = 'Cristina' where name = 'Cris';
  get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'g) renomear Cris: esperado 1 linha, veio %', v_n; end if;

  -- g2) a própria cor
  update public.people set color = 'orange' where id = current_setting('teste.bia_person')::uuid;
  get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'g2) trocar a própria cor: esperado 1 linha, veio %', v_n; end if;

  -- h) cor repetida no espaço
  begin
    update public.people set color = 'orange' where id = current_setting('teste.cris_person')::uuid;
    raise exception 'h) cor repetida deveria ter falhado';
  exception when unique_violation then null;
  end;

  -- h2) nome em branco barrado pelo check
  begin
    update public.people set name = '   ' where id = current_setting('teste.cris_person')::uuid;
    raise exception 'h2) nome em branco deveria ter falhado';
  exception when check_violation then null;
  end;

  -- i) coluna sem permissão
  begin
    update public.people set starts_on = '2020-01-01' where id = current_setting('teste.cris_person')::uuid;
    raise exception 'i) starts_on deveria ter falhado';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.people set user_id = '00000000-0000-0000-0000-00000000b1b1'
     where id = current_setting('teste.cris_person')::uuid;
    raise exception 'i2) user_id deveria ter falhado';
  exception when insufficient_privilege then null;
  end;

  -- n) inserir ou apagar pessoas continua impossível
  begin
    insert into public.people (name, color, space_id, starts_on)
    values ('Intrusa', 'yellow', public.current_space_id(), public.current_ref_month());
    raise exception 'n) insert em people deveria ter falhado';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.people where id = current_setting('teste.cris_person')::uuid;
    raise exception 'n2) delete em people deveria ter falhado';
  exception when insufficient_privilege then null;
  end;
end;
$$;
commit;

-- j) Edu não altera a pessoa da Bia ---------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000e1e1"}';
do $$
declare v_n int;
begin
  update public.people set name = 'x' where id = current_setting('teste.bia_person')::uuid;
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'j) Edu alterou a Bia: % linhas', v_n; end if;
  update public.people set name = 'x' where id = current_setting('teste.cris_person')::uuid;
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'j) Edu alterou a Cris: % linhas', v_n; end if;
end;
$$;
commit;

-- k) Cris ganha conta: a Bia não a renomeia mais -------------------------------
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000c2c2', 'cris@example.com');
update public.people set user_id = '00000000-0000-0000-0000-00000000c2c2'
 where id = current_setting('teste.cris_person')::uuid;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b1b1","email":"bia@example.com"}';
do $$
declare v_n int;
begin
  update public.people set name = 'y' where id = current_setting('teste.cris_person')::uuid;
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'k) Bia renomeou a Cris com conta: % linhas', v_n; end if;
end;
$$;
commit;

do $$ begin
  if (select name from public.people where id = current_setting('teste.cris_person')::uuid) <> 'Cristina'
     or (select name from public.people where id = current_setting('teste.bia_person')::uuid) <> 'Bia' then
    raise exception 'j/k) nomes não deveriam ter mudado';
  end if;
end $$;

-- l) first_access não existe mais ---------------------------------------------
do $$
begin
  perform public.first_access('a@b.c', '12345678');
  raise exception 'l) first_access deveria não existir';
exception when undefined_function then null;
end;
$$;

-- m) anon não chama create_space; sem login também não ---------------------------
begin;
set local role anon;
do $$
begin
  perform public.create_space('solo', 'Zé', 'blue');
  raise exception 'm) anon deveria ter sido barrado';
exception when insufficient_privilege then null;
end;
$$;
commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{}';
do $$
begin
  perform public.create_space('solo', 'Zé', 'blue');
  raise exception 'm2) sem auth.uid() deveria ter sido barrado';
exception when insufficient_privilege then null;
end;
$$;
commit;

select 'signup OK' as resultado;

-- o) E-mail do login igual ao de uma pessoa antiga sem conta: monta o espaço mesmo
--    assim (o create_space não grava e-mail, então não esbarra no unique).
insert into public.spaces (id, kind) values ('00000000-0000-0000-0000-00000000005b', 'solo');
insert into public.people (name, color, email, position, space_id, starts_on)
values ('Antiga', 'pink', 'gil@example.com', 0, '00000000-0000-0000-0000-00000000005b', '2026-12-01');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000a1a1', 'gil@example.com');

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a1a1","email":"Gil@Example.com"}';
do $$
declare v_space uuid;
begin
  v_space := public.create_space('solo', 'Gil', 'blue');
  if not exists (select 1 from public.people
                  where space_id = v_space and user_id = '00000000-0000-0000-0000-00000000a1a1'
                    and email is null) then
    raise exception 'o) pessoa do Gil errada';
  end if;
end;
$$;
commit;

do $$ begin
  if (select user_id from public.people where email = 'gil@example.com') is not null then
    raise exception 'o) a pessoa antiga não deveria ter sido ligada';
  end if;
end $$;

-- p) Sem TRUNCATE, TRIGGER nem REFERENCES para os papéis da API (o TRUNCATE ignora
--    a RLS), inclusive em tabelas criadas depois.
create table public.tabela_nova_teste (id int);
do $$
declare
  v_tab text;
  v_papel text;
  v_priv text;
begin
  foreach v_tab in array array['month_items', 'spaces', 'people', 'months', 'tabela_nova_teste'] loop
    foreach v_papel in array array['anon', 'authenticated'] loop
      foreach v_priv in array array['truncate', 'trigger', 'references'] loop
        if has_table_privilege(v_papel, 'public.' || v_tab, v_priv) then
          raise exception 'p) % tem % em %', v_papel, v_priv, v_tab;
        end if;
      end loop;
    end loop;
  end loop;
end;
$$;
drop table public.tabela_nova_teste;

-- q) Nome sem espaços nas pontas: update direto com enchimento ou espaço no começo
--    é recusado pelo check (e create_space guarda o nome já aparado).
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b1b1"}';
do $$
begin
  begin
    update public.people set name = 'Cris' || repeat(' ', 50000) where user_id = auth.uid();
    raise exception 'q) nome com enchimento deveria ter falhado';
  exception when check_violation then null;
  end;
  begin
    update public.people set name = ' Bia' where user_id = auth.uid();
    raise exception 'q) nome com espaço no começo deveria ter falhado';
  exception when check_violation then null;
  end;
  update public.people set name = 'Bia B' where user_id = auth.uid();
end;
$$;
commit;

-- r) create_space apara os nomes
do $$ begin
  if exists (select 1 from public.people where name <> btrim(name)) then
    raise exception 'r) há nome com espaço nas pontas';
  end if;
end $$;

-- s) Esquema FINAL: quem tem token mas não tem espaço não vê nada; quem tem um
--    espaço solo vê só as próprias linhas (10_spaces está fixado na 0008).
--    Os espaços da Bia e do Edu (e o antigo) são os "de fora" que não podem vazar.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000050a0', 'sem-espaco@example.com'),
  ('00000000-0000-0000-0000-0000000050b0', 'solo@example.com');

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000050b0"}';
do $$
declare
  v_space  uuid := public.create_space('solo', 'Solo', 'blue');
  v_person uuid;
begin
  select id into v_person from public.people where space_id = v_space;
  insert into public.template_items (person_id, kind, description, amount_cents, position)
    values (v_person, 'income', 'Salário', 100000, 0);
  insert into public.template_allocations (label, amount_cents, color) values ('Reserva', 1000, 'blue');
  perform public.ensure_month(public.current_ref_month());
  insert into public.shopping_items (label, position) values ('Item', 0);
  insert into public.achievements (title) values ('Meta');
end;
$$;
commit;

-- sem espaço: 0 linhas em cada tabela
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000050a0"}';
do $$
declare
  v_tab text;
  v_n int;
begin
  foreach v_tab in array array['people','spaces','months','month_items','month_allocations',
                               'template_items','template_allocations','shopping_items','achievements'] loop
    execute format('select count(*) from public.%I', v_tab) into v_n;
    if v_n <> 0 then raise exception 's) sem espaço vê % linhas em %', v_n, v_tab; end if;
  end loop;
end;
$$;
commit;

-- com espaço solo: só as linhas do próprio espaço
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000050b0"}';
do $$
declare
  v_tab text;
  v_total int;
  v_own int;
  v_space uuid := public.current_space_id();
  v_col text;
begin
  if v_space is null then raise exception 's) solo sem espaço'; end if;
  foreach v_tab in array array['people','spaces','months','month_items','month_allocations',
                               'template_items','template_allocations','shopping_items','achievements'] loop
    v_col := case when v_tab = 'spaces' then 'id' else 'space_id' end;
    execute format('select count(*) from public.%I', v_tab) into v_total;
    execute format('select count(*) from public.%I where %I = $1', v_tab, v_col) into v_own using v_space;
    if v_total <> v_own then raise exception 's) solo vê % linhas em %, só % são dele', v_total, v_tab, v_own; end if;
  end loop;
  -- e vê de fato os próprios dados nas tabelas que ele preencheu
  foreach v_tab in array array['people','spaces','months','template_items','shopping_items','achievements'] loop
    execute format('select count(*) from public.%I', v_tab) into v_total;
    if v_total = 0 then raise exception 's) solo não vê as próprias linhas em %', v_tab; end if;
  end loop;
end;
$$;
commit;

-- A conferência de RLS também passa depois da 0009 (com a política nova).
\ir conferencia_rls.sql
