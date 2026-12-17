-- Etapa 2 — cadastro aberto: qualquer pessoa cria conta e monta o próprio espaço
-- com create_space(). Cada pessoa edita só nome e cor (a própria ou a do casal que
-- ainda não tem conta), por política RLS + permissão por coluna.

begin;

-- 1) Fim do cadastro fechado (0002 e 0007, item 6) ------------------------------

drop trigger guard_signup on auth.users;
drop function public.guard_signup();

drop function public.first_access(text, text);

drop trigger link_person_on_signup on auth.users;
drop function public.link_person_on_signup();

-- 2) Pessoas: e-mail opcional, nome de 1 a 40 letras sem espaços nas pontas -------------------------------
-- O e-mail continua único e em minúsculas (a API da etapa 1 ainda o lê).
alter table public.people alter column email drop not null;

-- O nome já vem sem espaços nas pontas (create_space e a API tiram); o check exige
-- isso, senão um update direto poderia passar de 40 letras com espaços de enchimento.
alter table public.people
  add constraint people_name_length check (name = btrim(name) and char_length(name) between 1 and 40) not valid;
alter table public.people validate constraint people_name_length;

-- 3) Montar o espaço ----------------------------------------------------------------
create or replace function public.create_space(
  p_kind          public.space_kind,
  p_my_name       text,
  p_my_color      text,
  p_partner_name  text default null,
  p_partner_color text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_my      text := btrim(p_my_name);
  v_partner text := btrim(p_partner_name);
  v_inicio  date := public.current_ref_month();
  v_space   uuid;
begin
  if v_uid is null then
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  -- Checagem explícita para a mensagem; num clique duplo simultâneo o unique(user_id)
  -- de people barra a segunda chamada com o mesmo 23505.
  if exists (select 1 from public.people p where p.user_id = v_uid) then
    raise exception 'Você já tem um espaço' using errcode = '23505';
  end if;
  if v_my is null or char_length(v_my) not between 1 and 40 then
    raise exception 'Nome precisa ter de 1 a 40 letras' using errcode = '22023';
  end if;
  if p_kind is null
     or (p_kind = 'couple' and p_partner_name is null)
     or (p_kind = 'solo' and (p_partner_name is not null or p_partner_color is not null)) then
    raise exception 'Dados do casal incompletos' using errcode = '22023';
  end if;
  if p_kind = 'couple' and char_length(v_partner) not between 1 and 40 then
    raise exception 'Nome precisa ter de 1 a 40 letras' using errcode = '22023';
  end if;
  if p_my_color is null or (p_kind = 'couple' and p_partner_color is null) then
    raise exception 'Escolha uma cor' using errcode = '22023';
  end if;
  if p_kind = 'couple' then
    if p_my_color = p_partner_color then
      raise exception 'As duas pessoas precisam de cores diferentes' using errcode = '22023';
    end if;
  end if;

  insert into public.spaces (kind, created_by)
  values (p_kind, v_uid)
  returning id into v_space;

  -- Cor fora da paleta: barrada pelo check people_color_check (23514).
  -- E-mail sempre nulo: a conta é ligada por user_id. Gravar o e-mail do login
  -- esbarraria no unique de people.email se uma pessoa antiga, sem conta, tivesse o
  -- mesmo endereço (o 23505 pareceria "Você já tem um espaço" e travaria o e-mail).
  insert into public.people (space_id, name, color, email, position, user_id, starts_on)
  values (v_space, v_my, p_my_color, null, 0, v_uid, v_inicio);

  if p_kind = 'couple' then
    insert into public.people (space_id, name, color, email, position, user_id, starts_on)
    values (v_space, v_partner, p_partner_color, null, 1, null, v_inicio);
  end if;

  return v_space;
end;
$$;

revoke execute on function public.create_space(public.space_kind, text, text, text, text) from public, anon;
grant execute on function public.create_space(public.space_kind, text, text, text, text) to authenticated;

-- 4) Editar nome e cor ----------------------------------------------------------------
-- Só as colunas name e color; inserir e apagar pessoas fica só com create_space.
revoke insert, update, delete, truncate on public.people from authenticated;
grant update (name, color) on public.people to authenticated;

-- A própria pessoa ou a do casal sem conta, sempre no meu espaço.
create policy people_edit_self_or_pending on public.people
  for update to authenticated
  using (space_id = (select public.current_space_id())
         and (user_id = (select auth.uid()) or user_id is null))
  with check (space_id = (select public.current_space_id())
              and (user_id = (select auth.uid()) or user_id is null));

-- 5) Defesa extra: agora qualquer pessoa ganha um token ----------------------------
-- TRUNCATE ignora a RLS; TRIGGER e REFERENCES não servem à API. Tira dos papéis da
-- API em todas as tabelas de public, e também nas que forem criadas depois (pelo
-- papel que roda as migrações, o postgres no Supabase).
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

commit;
