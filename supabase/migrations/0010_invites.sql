-- 0010: convite por link para a segunda pessoa do casal (etapa 3).
-- O token só aparece uma vez (na criação); o banco guarda o sha256 dele.
-- A conta de quem é convidado nasce pelo cadastro normal (signUp); depois,
-- já logada, ela chama accept_invite e fica ligada à coluna reservada.
begin;

create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.spaces (id) on delete cascade,
  person_id   uuid not null,
  token_hash  bytea not null unique,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  revoked_at  timestamptz,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  foreign key (person_id, space_id) references public.people (id, space_id) on delete cascade
);
create index invites_person_idx on public.invites (person_id);

-- Sem acesso direto: tudo passa pelas funções abaixo.
alter table public.invites enable row level security;
revoke all on public.invites from public, anon, authenticated;

-- Quem criou o espaço do usuário logado (null se não for o criador).
create or replace function public.my_space_if_creator()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id from public.spaces s
   where s.id = public.current_space_id() and s.created_by = auth.uid();
$$;
revoke execute on function public.my_space_if_creator() from public, anon;
grant execute on function public.my_space_if_creator() to authenticated;

-- Gera o convite de uma pessoa sem conta do meu espaço; cancela os anteriores.
create or replace function public.create_invite(p_person_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.my_space_if_creator();
  v_token text;
begin
  if v_space is null then
    raise exception 'Só quem criou o espaço pode convidar' using errcode = '42501';
  end if;
  if not exists (select 1 from public.people p
                  where p.id = p_person_id and p.space_id = v_space and p.user_id is null) then
    raise exception 'Essa pessoa já tem login ou não é do seu espaço' using errcode = '22023';
  end if;

  -- Trava a pessoa: dois cliques em "Gerar novo link" ao mesmo tempo não deixam dois links valendo.
  perform 1 from public.people where id = p_person_id for update;
  -- O link anterior deixa de valer (apagado: sem acumular linhas mortas).
  delete from public.invites where person_id = p_person_id and used_at is null;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.invites (space_id, person_id, token_hash, expires_at, created_by)
  values (v_space, p_person_id, sha256(convert_to(v_token, 'UTF8')), now() + interval '7 days', auth.uid());
  return v_token;
end;
$$;

create or replace function public.revoke_invite(p_person_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.my_space_if_creator();
  v_n     int;
begin
  if v_space is null then
    raise exception 'Só quem criou o espaço pode cancelar o convite' using errcode = '42501';
  end if;
  delete from public.invites
   where space_id = v_space and person_id = p_person_id and used_at is null;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    raise exception 'Não há convite para cancelar (talvez já tenha sido aceito)' using errcode = 'P0002';
  end if;
end;
$$;

-- Convites ainda válidos do meu espaço (para a tela de Ajustes).
create or replace function public.pending_invites()
returns table (person_id uuid, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.person_id, i.expires_at from public.invites i
   where i.space_id = public.current_space_id()
     and i.used_at is null and i.revoked_at is null and i.expires_at > now();
$$;

-- O que a página do convite mostra. Nada financeiro; sem login.
create or replace function public.invite_info(p_token text)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select json_build_object(
              'status', 'ok',
              'inviter', (select o.name from public.people o
                           where o.space_id = i.space_id and o.user_id = s.created_by),
              'name', p.name,
              'color', p.color,
              'takenColor', (select o.color from public.people o
                              where o.space_id = i.space_id and o.id <> p.id
                              order by o.position limit 1))
       from public.invites i
       join public.people p on p.id = i.person_id
       join public.spaces s on s.id = i.space_id
      where i.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
        and i.used_at is null and i.revoked_at is null and i.expires_at > now()
        and p.user_id is null),
    json_build_object('status', 'invalid'));
$$;

-- Liga o usuário logado (ainda sem espaço) à coluna reservada pelo convite.
create or replace function public.accept_invite(p_token text, p_name text, p_color text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_name   text := btrim(p_name);
  v_invite public.invites%rowtype;
begin
  if v_uid is null then
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  if exists (select 1 from public.people p where p.user_id = v_uid) then
    raise exception 'Você já tem um espaço' using errcode = '23505';
  end if;
  if v_name is null or char_length(v_name) not between 1 and 40 then
    raise exception 'Nome precisa ter de 1 a 40 letras' using errcode = '22023';
  end if;
  if p_color is null then
    raise exception 'Escolha uma cor' using errcode = '22023';
  end if;

  select * into v_invite from public.invites i
   where i.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
     and i.used_at is null and i.revoked_at is null and i.expires_at > now()
   for update;
  if not found then
    raise exception 'Esse convite não vale mais. Peça um link novo.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.people o
              where o.space_id = v_invite.space_id and o.id <> v_invite.person_id and o.color = p_color) then
    raise exception 'As duas pessoas precisam de cores diferentes' using errcode = '22023';
  end if;

  update public.people
     set user_id = v_uid, name = v_name, color = p_color
   where id = v_invite.person_id and user_id is null;
  if not found then
    raise exception 'Esse convite não vale mais. Peça um link novo.' using errcode = 'P0002';
  end if;

  update public.invites set used_at = now() where id = v_invite.id;
  return v_invite.space_id;
end;
$$;

revoke execute on function public.create_invite(uuid), public.revoke_invite(uuid),
  public.pending_invites(), public.accept_invite(text, text, text) from public, anon;
grant execute on function public.create_invite(uuid), public.revoke_invite(uuid),
  public.pending_invites(), public.accept_invite(text, text, text) to authenticated;
revoke execute on function public.invite_info(text) from public;
grant execute on function public.invite_info(text) to anon, authenticated;

commit;
