-- Sozinho vira casal (0011).
--   Ana (sozinha, depois casal com Téo a partir do mês seguinte) · Zé (estranho, casal)
--   Ana 00000000-0000-0000-0000-00000000a5a5 · Zé 00000000-0000-0000-0000-00000000c5c5

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a5a5', 'ana5@example.com'),
  ('00000000-0000-0000-0000-00000000c5c5', 'ze5@example.com');

do $$
begin
  if has_function_privilege('anon', 'public.add_person(text, text, date)', 'execute') then
    raise exception 'anon não pode chamar add_person';
  end if;
end;
$$;

-- Zé tem um espaço de casal: não pode adicionar ninguém.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000c5c5"}';
do $$
begin
  perform public.create_space('couple', 'Zé', 'blue', 'Lu', 'pink');
  begin
    perform public.add_person('Outro', 'green', public.current_ref_month());
    raise exception 'casal ganhou terceira pessoa';
  exception when unique_violation then null;
  end;
end;
$$;
commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a5a5"}';
do $$
declare
  v_ana uuid; v_teo uuid; v_agora date := public.current_ref_month();
  v_prox date := (public.current_ref_month() + interval '1 month')::date;
  v_n int;
begin
  perform public.create_space('solo', 'Ana', 'yellow');
  select id into v_ana from public.people where name = 'Ana';
  insert into public.template_items (person_id, kind, description, amount_cents) values (v_ana, 'income', 'Salário', 500000);
  perform public.ensure_month(v_agora);
  perform public.ensure_month(v_prox);

  -- validações
  begin perform public.add_person('Téo', 'yellow', v_prox); raise exception 'cor repetida passou';
  exception when invalid_parameter_value then null; end;
  begin perform public.add_person('   ', 'pink', v_prox); raise exception 'nome vazio passou';
  exception when invalid_parameter_value then null; end;
  begin perform public.add_person('Téo', 'pink', (v_agora - interval '1 month')::date); raise exception 'mês antes do espaço passou';
  exception when invalid_parameter_value then null; end;
  begin perform public.add_person('Téo', 'pink', (v_agora + interval '30 months')::date); raise exception 'mês muito longe passou';
  exception when invalid_parameter_value then null; end;

  -- Téo entra a partir do mês seguinte (dia qualquer vira dia 1)
  v_teo := public.add_person(' Téo ', 'pink', (v_prox + 9)::date);
  if (select kind from public.spaces) <> 'couple' then raise exception 'espaço não virou casal'; end if;
  if (select starts_on from public.people where id = v_teo) <> v_prox then raise exception 'starts_on errado'; end if;
  if (select name from public.people where id = v_teo) <> 'Téo' then raise exception 'nome sem trim'; end if;

  -- segunda vez: já é casal
  begin perform public.add_person('Mais', 'green', v_prox); raise exception 'adicionou duas vezes';
  exception when unique_violation then null; end;

  -- o modelo do Téo começa vazio; um item novo dele vai só para meses >= início dele
  insert into public.template_items (person_id, kind, description, amount_cents) values (v_teo, 'income', 'Bolsa', 100000);
  select count(*) into v_n from public.month_items mi join public.months m on m.id = mi.month_id
   where mi.person_id = v_teo and m.ref_month = v_agora;
  if v_n <> 0 then raise exception 'Téo apareceu no mês antes de entrar'; end if;
  select count(*) into v_n from public.month_items mi join public.months m on m.id = mi.month_id
   where mi.person_id = v_teo and m.ref_month = v_prox;
  if v_n <> 1 then raise exception 'item do Téo não foi para o mês dele (%)', v_n; end if;
  -- os itens da Ana continuam nos dois meses
  select count(*) into v_n from public.month_items where person_id = v_ana;
  if v_n <> 2 then raise exception 'itens da Ana mudaram (%)', v_n; end if;
  -- o mês do início do Téo tem as duas pessoas; o anterior, só a Ana
  select count(distinct mi.person_id) into v_n from public.month_items mi join public.months m on m.id = mi.month_id
   where m.ref_month = v_prox;
  if v_n <> 2 then raise exception 'mês do Téo sem as duas pessoas (%)', v_n; end if;

  -- e o convite funciona para o Téo
  if public.create_invite(v_teo) is null then raise exception 'sem convite'; end if;
end;
$$;
commit;
