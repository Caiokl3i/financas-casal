-- Convite por link (0010).
--   Lia (cria o casal, reserva a coluna de "Mel") · Mel (aceita) · Rui (estranho)
--   Lia 00000000-0000-0000-0000-0000000011a1 · Mel 00000000-0000-0000-0000-0000000033e1
--   Rui 00000000-0000-0000-0000-0000000044c1

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000011a1', 'lia@example.com'),
  ('00000000-0000-0000-0000-0000000033e1', 'mel@example.com'),
  ('00000000-0000-0000-0000-0000000044c1', 'rui@example.com');

create table public._t (k text primary key, v text);
grant all on public._t to authenticated, anon;

-- Sem acesso direto à tabela de convites.
do $$
begin
  if has_table_privilege('authenticated', 'public.invites', 'select')
     or has_table_privilege('anon', 'public.invites', 'select')
     or has_table_privilege('authenticated', 'public.invites', 'insert') then
    raise exception 'invites não pode ter acesso direto';
  end if;
  if has_function_privilege('anon', 'public.create_invite(uuid)', 'execute')
     or has_function_privilege('anon', 'public.accept_invite(text, text, text)', 'execute')
     or not has_function_privilege('anon', 'public.invite_info(text)', 'execute') then
    raise exception 'grants das funções de convite errados';
  end if;
end;
$$;

-- Lia monta o casal e convida Mel; Rui monta um espaço sozinho.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000011a1"}';
do $$
declare
  v_mel uuid; v_t1 text; v_t2 text; v_n int;
begin
  perform public.create_space('couple', 'Lia', 'green', 'Mel', 'purple');
  select id into v_mel from public.people where name = 'Mel';
  v_t1 := public.create_invite(v_mel);
  v_t2 := public.create_invite(v_mel);           -- o segundo cancela o primeiro
  if v_t1 = v_t2 or char_length(v_t2) <> 64 then raise exception 'token ruim'; end if;
  select count(*) into v_n from public.pending_invites();
  if v_n <> 1 then raise exception 'esperava 1 convite pendente, veio %', v_n; end if;
  insert into public._t values ('velho', v_t1), ('novo', v_t2), ('mel', v_mel::text);
  -- a própria Lia (com conta) não pode ser convidada
  begin
    perform public.create_invite((select id from public.people where name = 'Lia'));
    raise exception 'convidou quem já tem conta';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000044c1"}';
do $$
begin
  perform public.create_space('solo', 'Rui', 'blue');
  -- estranho não convida nem cancela no espaço da Lia, nem vê os convites dela
  begin
    perform public.create_invite((select v::uuid from public._t where k = 'mel'));
    raise exception 'estranho convidou';
  exception when invalid_parameter_value then null;   -- Rui é criador, mas Mel não é do espaço dele
  end;
  begin
    perform public.revoke_invite((select v::uuid from public._t where k = 'mel'));
    raise exception 'estranho cancelou';
  exception when no_data_found then null;   -- nada no espaço dele para cancelar
  end;
  if exists (select 1 from public.pending_invites()) then raise exception 'estranho vê convites'; end if;
  -- quem já tem espaço não aceita
  begin
    perform public.accept_invite((select v from public._t where k = 'novo'), 'Rui', 'yellow');
    raise exception 'aceitou com espaço';
  exception when unique_violation then null;
  end;
end;
$$;
commit;

-- O cancelamento do Rui não afetou o convite da Lia; info pública sem login.
begin;
set local role anon;
do $$
declare j json;
begin
  j := public.invite_info((select v from public._t where k = 'novo'));
  if j->>'status' <> 'ok' or j->>'inviter' <> 'Lia' or j->>'name' <> 'Mel'
     or j->>'color' <> 'purple' or j->>'takenColor' <> 'green' then
    raise exception 'invite_info errado: %', j;
  end if;
  if public.invite_info((select v from public._t where k = 'velho'))->>'status' <> 'invalid'
     or public.invite_info('lixo')->>'status' <> 'invalid'
     or public.invite_info(null)->>'status' <> 'invalid' then
    raise exception 'token velho/inválido deveria dar invalid';
  end if;
end;
$$;
commit;

-- Mel aceita.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000033e1"}';
do $$
declare v_n int;
begin
  begin
    perform public.accept_invite((select v from public._t where k = 'velho'), 'Mel', 'purple');
    raise exception 'aceitou token cancelado';
  exception when no_data_found then null;
  end;
  begin
    perform public.accept_invite((select v from public._t where k = 'novo'), 'Mel', 'green');
    raise exception 'aceitou cor repetida';
  exception when invalid_parameter_value then null;
  end;
  perform public.accept_invite((select v from public._t where k = 'novo'), '  Melissa ', 'orange');
  select count(*) into v_n from public.people
   where name = 'Melissa' and color = 'orange' and user_id = '00000000-0000-0000-0000-0000000033e1';
  if v_n <> 1 then raise exception 'Mel não ficou ligada'; end if;
  select count(*) into v_n from public.people;
  if v_n <> 2 then raise exception 'Mel deveria ver as 2 pessoas do espaço, viu %', v_n; end if;
  -- Mel não é criadora: não convida
  begin
    perform public.create_invite((select id from public.people where name = 'Lia'));
    raise exception 'não criador convidou';
  exception when insufficient_privilege then null;
  end;
end;
$$;
commit;

-- Link usado não vale de novo, nem para outra conta.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000055d1', 'ivo@example.com');
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000055d1"}';
do $$
begin
  if public.invite_info((select v from public._t where k = 'novo'))->>'status' <> 'invalid' then
    raise exception 'convite usado ainda aparece';
  end if;
  begin
    perform public.accept_invite((select v from public._t where k = 'novo'), 'Ivo', 'yellow');
    raise exception 'aceitou convite usado';
  exception when no_data_found then null;
  end;
end;
$$;
commit;

-- Só um convite por pessoa fica guardado (o anterior é apagado).
do $$
begin
  if (select count(*) from public.invites where used_at is null) > 1 then
    raise exception 'convites antigos acumulando';
  end if;
end;
$$;

-- Vencido: 7 dias depois não vale.
do $$
declare v_t text; v_mel uuid;
begin
  -- recria a situação de uma pessoa sem conta para testar o vencimento
  update public.people set user_id = null where name = 'Melissa';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000011a1"}', true);
  select id into v_mel from public.people where name = 'Melissa';
  v_t := public.create_invite(v_mel);
  update public.invites set expires_at = now() - interval '1 second' where used_at is null;
  if public.invite_info(v_t)->>'status' <> 'invalid' then raise exception 'convite vencido aparece'; end if;
end;
$$;

drop table public._t;
