-- Excluir a própria conta (0012).
--   Ana (sozinha) · Bia (cria o casal) + Caio (aceita o convite) · Davi (casal com Eva, sem conta) · Fê (sem espaço)
--   Ana …a6a6 · Bia …b6b6 · Caio …c6c6 · Davi …d6d6 · Fê …f6f6

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a6a6', 'ana6@example.com'),
  ('00000000-0000-0000-0000-00000000b6b6', 'bia6@example.com'),
  ('00000000-0000-0000-0000-00000000c6c6', 'caio6@example.com'),
  ('00000000-0000-0000-0000-00000000d6d6', 'davi6@example.com'),
  ('00000000-0000-0000-0000-00000000f6f6', 'fe6@example.com');

create table public._t (k text primary key, v text);
grant all on public._t to authenticated, anon;

-- Permissões: anon não executa nada além de invite_info.
do $$
declare v_f text;
begin
  foreach v_f in array array[
    'public.delete_my_account()', 'public.current_person_id()', 'public.current_space_id()',
    'public.my_space_if_creator()', 'public.create_space(public.space_kind, text, text, text, text)',
    'public.add_person(text, text, date)', 'public.create_invite(uuid)', 'public.revoke_invite(uuid)',
    'public.pending_invites()', 'public.accept_invite(text, text, text)'
  ] loop
    if has_function_privilege('anon', v_f, 'execute') then
      raise exception 'anon não pode executar %', v_f;
    end if;
    if not has_function_privilege('authenticated', v_f, 'execute') then
      raise exception 'authenticated precisa executar %', v_f;
    end if;
  end loop;
  if not has_function_privilege('anon', 'public.invite_info(text)', 'execute') then
    raise exception 'invite_info precisa abrir sem login';
  end if;
end;
$$;

-- Sem login: recusa.
begin;
set local role authenticated;
set local request.jwt.claims = '{}';
do $$
begin
  perform public.delete_my_account();
  raise exception 'apagou sem login';
exception when insufficient_privilege then null;
end;
$$;
commit;

-- Ana, sozinha: espaço e tudo dele somem.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a6a6"}';
do $$
declare v_space uuid;
begin
  v_space := public.create_space('solo', 'Ana', 'blue');
  insert into public.shopping_items (label, space_id) values ('Sofá', v_space);
  insert into public._t values ('ana_space', v_space::text);
  perform public.delete_my_account();
end;
$$;
commit;

do $$
declare v_space uuid := (select v::uuid from public._t where k = 'ana_space');
begin
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000a6a6') then raise exception 'Ana ficou em auth.users'; end if;
  if exists (select 1 from public.spaces where id = v_space) then raise exception 'espaço da Ana ficou'; end if;
  if exists (select 1 from public.shopping_items where space_id = v_space) then raise exception 'compras da Ana ficaram'; end if;
  if exists (select 1 from public.people where space_id = v_space) then raise exception 'pessoa da Ana ficou'; end if;
end;
$$;

-- Bia cria o casal e convida Caio, que aceita.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b6b6"}';
do $$
declare v_space uuid; v_caio uuid;
begin
  v_space := public.create_space('couple', 'Bia', 'pink', 'Caio', 'blue');
  select id into v_caio from public.people where name = 'Caio';
  insert into public._t values ('bc_space', v_space::text), ('convite', public.create_invite(v_caio));
end;
$$;
commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c6c6"}';
select public.accept_invite((select v from public._t where k = 'convite'), 'Caio', 'blue');
commit;

-- Bia (criadora) exclui a conta: o espaço fica com o Caio.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b6b6"}';
select public.delete_my_account();
commit;

do $$
declare v_space uuid := (select v::uuid from public._t where k = 'bc_space');
begin
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000b6b6') then raise exception 'Bia ficou em auth.users'; end if;
  if not exists (select 1 from public.spaces where id = v_space) then raise exception 'espaço do casal sumiu'; end if;
  if not exists (select 1 from public.people where space_id = v_space and name = 'Bia' and user_id is null and email is null) then
    raise exception 'coluna da Bia devia ficar sem login';
  end if;
  if (select created_by from public.spaces where id = v_space) is distinct from '00000000-0000-0000-0000-00000000c6c6' then
    raise exception 'Caio devia virar o criador';
  end if;
end;
$$;

-- Caio agora pode convidar para a coluna da Bia.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c6c6"}';
do $$
begin
  if public.my_space_if_creator() is null then raise exception 'Caio não ficou criador'; end if;
  perform public.create_invite((select id from public.people where name = 'Bia'));
end;
$$;
commit;

-- Davi cria casal com Eva (sem conta), convida a Eva e exclui a conta:
-- ninguém mais tem login, então o espaço some junto com o convite.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000d6d6"}';
do $$
declare v_space uuid;
begin
  v_space := public.create_space('couple', 'Davi', 'green', 'Eva', 'purple');
  perform public.create_invite((select id from public.people where name = 'Eva'));
  insert into public._t values ('de_space', v_space::text);
  perform public.delete_my_account();
end;
$$;
commit;

do $$
declare v_space uuid := (select v::uuid from public._t where k = 'de_space');
begin
  if exists (select 1 from public.spaces where id = v_space) then raise exception 'espaço do Davi ficou'; end if;
  if exists (select 1 from public.invites where space_id = v_space) then raise exception 'convite do Davi ficou'; end if;
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000d6d6') then raise exception 'Davi ficou em auth.users'; end if;
end;
$$;

-- Fê, sem espaço: só a conta some.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000f6f6"}';
select public.delete_my_account();
commit;

do $$
begin
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000f6f6') then raise exception 'Fê ficou em auth.users'; end if;
end;
$$;

-- Caio, último com login no espaço (a coluna da Bia está sem conta), sai: o espaço some.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c6c6"}';
select public.delete_my_account();
commit;

do $$
begin
  if exists (select 1 from public.spaces where id = (select v::uuid from public._t where k = 'bc_space')) then
    raise exception 'espaço sem ninguém com login devia sumir';
  end if;
end;
$$;

drop table public._t;
