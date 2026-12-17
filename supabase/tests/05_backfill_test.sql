-- ate-migracao: 0006
-- O preenchimento da 0007 não pode mexer em dados já existentes: nem reescrever o
-- mês futuro editado (gatilhos de sincronização do modelo) nem trocar updated_at (auditoria).

-- Dados de antes da 0007 (banco em 0006) --------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'caio.victor.santos12@gmail.com');
-- (o seed 0003 já criou Caio, Júlia e o modelo)

insert into public.months (id, ref_month)
values ('00000000-0000-0000-0000-0000000000f1', (public.current_ref_month() + interval '1 month')::date);

insert into public.month_items (id, month_id, person_id, kind, description, amount_cents, position, template_item_id)
select '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f1',
       t.person_id, t.kind, 'Editado no mês', 12345, t.position, t.id
from public.template_items t where t.description = 'Gasolina';

insert into public.shopping_items (id, label) values ('00000000-0000-0000-0000-0000000000f3', 'Sofá');
insert into public.achievements (id, title) values ('00000000-0000-0000-0000-0000000000f4', 'Meta');

-- Datas antigas (com os gatilhos desligados para o preparo).
alter table public.month_items       disable trigger user;
alter table public.shopping_items    disable trigger user;
alter table public.achievements      disable trigger user;
alter table public.template_items    disable trigger user;
update public.month_items    set updated_at = '2020-01-01 10:00+00' where id = '00000000-0000-0000-0000-0000000000f2';
update public.shopping_items set updated_at = '2020-01-01 10:00+00';
update public.achievements   set updated_at = '2020-01-01 10:00+00';
update public.template_items set updated_at = '2020-01-01 10:00+00';
alter table public.month_items       enable trigger user;
alter table public.shopping_items    enable trigger user;
alter table public.achievements      enable trigger user;
alter table public.template_items    enable trigger user;

-- Conferência "antes" (banco em 0006), guardada num arquivo.
\set pasta `mktemp -d`
\o :pasta/antes.txt
\ir conferencia.sql
\o

-- Migrações novas -------------------------------------------------------------
\ir ../migrations/0007_spaces.sql
\ir ../migrations/0008_space_months.sql

-- Conferência "depois": idêntica à de antes (inclusive os md5 de cada tabela).
\o :pasta/depois.txt
\ir conferencia.sql
\o
\set iguais `cmp -s :pasta/antes.txt :pasta/depois.txt && echo 1 || echo 0`
\set limpeza `rm -rf :pasta`
\if :iguais
\else
  do $$ begin raise exception 'conferência mudou com a migração'; end $$;
\endif

-- Segurança por linha como esperado.
\ir conferencia_rls.sql

do $$
declare r record;
begin
  select description, amount_cents into r from public.month_items where id = '00000000-0000-0000-0000-0000000000f2';
  if r.description <> 'Editado no mês' or r.amount_cents <> 12345 then
    raise exception 'o mês futuro editado foi reescrito: % / %', r.description, r.amount_cents;
  end if;
  if (select updated_at from public.month_items where id = '00000000-0000-0000-0000-0000000000f2') <> '2020-01-01 10:00+00' then
    raise exception 'updated_at de month_items mudou';
  end if;
  if exists (select 1 from public.shopping_items where updated_at <> '2020-01-01 10:00+00') then
    raise exception 'updated_at de shopping_items mudou';
  end if;
  if exists (select 1 from public.achievements where updated_at <> '2020-01-01 10:00+00') then
    raise exception 'updated_at de achievements mudou';
  end if;
  if exists (select 1 from public.template_items where updated_at <> '2020-01-01 10:00+00') then
    raise exception 'updated_at de template_items mudou';
  end if;
  -- Os gatilhos voltaram.
  if (select count(*) from pg_trigger where tgrelid in ('public.month_items'::regclass,'public.template_items'::regclass,'public.shopping_items'::regclass)
        and not tgisinternal and tgenabled <> 'O') <> 0 then
    raise exception 'há gatilho de usuário desligado depois da 0007';
  end if;
  -- space_id foi preenchido.
  if exists (select 1 from public.month_items where space_id is null) then
    raise exception 'space_id nulo';
  end if;
end;
$$;
