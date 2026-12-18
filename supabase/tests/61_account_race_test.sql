-- Os dois do casal excluem a conta ao mesmo tempo (0012): o espaço não pode ficar órfão.
--   Bia …b7b7 (criadora) · Caio …c7c7 (aceitou o convite)
create extension if not exists dblink;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000b7b7', 'bia7@example.com'),
  ('00000000-0000-0000-0000-00000000c7c7', 'caio7@example.com');

create table public._t (k text primary key, v text);
grant all on public._t to authenticated;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b7b7"}';
do $$
declare v_space uuid;
begin
  v_space := public.create_space('couple', 'Bia', 'pink', 'Caio', 'blue');
  insert into public._t values ('space', v_space::text),
    ('convite', public.create_invite((select id from public.people where name = 'Caio')));
end;
$$;
commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c7c7"}';
select public.accept_invite((select v from public._t where k = 'convite'), 'Caio', 'blue');
commit;

-- Duas conexões: A (Bia) exclui e segura a transação aberta; B (Caio) exclui em seguida.
select format('dbname=%s host=%s port=%s user=postgres', current_database(),
              split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')) as conn \gset
select dblink_connect('a', :'conn'), dblink_connect('b', :'conn');

select dblink_exec('a', $q$begin; set local role authenticated;
  set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000b7b7"}';
  do $d$ begin perform public.delete_my_account(); end $d$;$q$);

select dblink_send_query('b', $q$begin; set local role authenticated;
  set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c7c7"}';
  do $d$ begin perform public.delete_my_account(); end $d$; commit;$q$);

select pg_sleep(0.5);
select dblink_exec('a', 'commit');
select * from dblink_get_result('b') as r(x text);
select dblink_disconnect('a'), dblink_disconnect('b');

do $$
begin
  if exists (select 1 from public.spaces where id = (select v::uuid from public._t where k = 'space')) then
    raise exception 'espaço ficou órfão depois das duas exclusões';
  end if;
  if exists (select 1 from auth.users where id in ('00000000-0000-0000-0000-00000000b7b7', '00000000-0000-0000-0000-00000000c7c7')) then
    raise exception 'alguma conta ficou';
  end if;
end;
$$;

drop table public._t;
