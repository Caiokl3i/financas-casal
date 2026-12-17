-- Linha de base: ensure_month abre dez/2026 com os totais do seed 0003.
-- Convenção: agir como usuário = role authenticated + request.jwt.claims.

-- Usuário do Caio em auth.users (id fixo; e-mail do seed 0003).
insert into auth.users (id, email)
values ('00000000-0000-0000-0000-0000000000c1', 'caio.victor.santos12@gmail.com');
-- Liga as pessoas do seed às contas pelo e-mail (como já está na produção; sem
-- o gatilho link_person_on_signup, removido na 0009).
update public.people p set user_id = u.id
  from auth.users u
 where lower(u.email) = p.email and p.user_id is null;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"caio.victor.santos12@gmail.com"}';
select public.ensure_month(date '2026-12-01');
commit;

do $$
declare
  v_income  bigint;
  v_expense bigint;
begin
  select coalesce(sum(i.amount_cents) filter (where i.kind = 'income'), 0),
         coalesce(sum(i.amount_cents) filter (where i.kind = 'expense'), 0)
    into v_income, v_expense
  from public.month_items i
  join public.months m on m.id = i.month_id
  where m.ref_month = date '2026-12-01';

  if v_income <> 655000 then
    raise exception 'entradas de dez/2026 esperadas 655000, veio %', v_income;
  end if;
  if v_expense <> 366189 then
    raise exception 'saídas de dez/2026 esperadas 366189, veio %', v_expense;
  end if;
end;
$$;
