-- ate-migracao: 0008
-- Reversão de 0007/0008: depois dela, o código antigo da API (identificação por
-- e-mail, ensure_month e RLS de 0001/0004/0005) tem de voltar a funcionar.
-- Caio: 00000000-0000-0000-0000-0000000000c1

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'caio.victor.santos12@gmail.com');

insert into public.shopping_items (label, amount_cents, space_id)
select 'Sofá', 100000, space_id from public.people where email = 'caio.victor.santos12@gmail.com';

-- Conferência com as migrações aplicadas (antes da reversão), guardada num arquivo.
\set pasta `mktemp -d`
\o :pasta/antes.txt
\ir conferencia.sql
\o

\ir ../rollback/0007_0008_rollback.sql

-- Conferência depois da reversão: tem de sair idêntica (a reversão não mexe em dados).
\o :pasta/depois.txt
\ir conferencia.sql
\o
\set iguais `cmp -s :pasta/antes.txt :pasta/depois.txt && echo 1 || echo 0`
\set linhas `grep -c md5 :pasta/depois.txt`
\set limpeza `rm -rf :pasta`
\if :iguais
\else
  do $$ begin raise exception 'conferência mudou com a reversão'; end $$;
\endif
select :linhas = 8 as tem_md5 \gset
\if :tem_md5
\else
  do $$ begin raise exception 'conferência sem as 8 linhas de md5'; end $$;
\endif

begin;
set local role authenticated;
-- A pessoa é achada pelo e-mail (código antigo); o sub é o usuário ligado em people.user_id.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"caio.victor.santos12@gmail.com"}';
select public.ensure_month('2026-12-01') as m \gset
select set_config('teste.mes', :'m', false);
-- Segunda chamada devolve o mesmo mês.
select public.ensure_month('2026-12-01') = :'m'::uuid as mesmo \gset
\if :mesmo
\else
  do $$ begin raise exception 'ensure_month não devolveu o mesmo mês'; end $$;
\endif
do $$
declare v_in bigint; v_out bigint; v_n int;
begin
  select coalesce(sum(amount_cents) filter (where kind='income'),0),
         coalesce(sum(amount_cents) filter (where kind='expense'),0)
    into v_in, v_out
    from public.month_items where month_id = current_setting('teste.mes')::uuid;
  if v_in <> 655000 then raise exception 'receitas esperadas 655000, veio %', v_in; end if;
  if v_out <> 366189 then raise exception 'despesas esperadas 366189, veio %', v_out; end if;
  select count(*) into v_n from public.shopping_items;
  if v_n <> 1 then raise exception 'Caio deveria ler 1 item de compras, leu %', v_n; end if;
  select count(*) into v_n from public.months;
  if v_n <> 1 then raise exception 'esperado 1 mês, veio %', v_n; end if;
end;
$$;
commit;

-- Quem não é do casal continua sem ver nada.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000ee","email":"estranho@example.com"}';
do $$
begin
  if (select count(*) from public.month_items) <> 0 or (select count(*) from public.shopping_items) <> 0 then
    raise exception 'estranho não deveria ver dados';
  end if;
end;
$$;
commit;

-- A constraint antiga voltou.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'months_ref_month_key') then
    raise exception 'unique (ref_month) não foi restaurado';
  end if;
end;
$$;
