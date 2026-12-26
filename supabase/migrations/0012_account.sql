-- 0012 (etapa 5): a pessoa exclui a própria conta, e as permissões das funções são revistas.
--
-- Sobre os avisos do painel de segurança do Supabase:
-- * "authenticated pode executar função SECURITY DEFINER" (create_space, add_person, convites,
--   current_*_id, delete_my_account…) é intencional: essas funções são a porta de entrada das
--   regras e cada uma confere auth.uid() por dentro.
-- * invite_info continua aberta para anon: o link de convite abre sem login e só mostra o nome
--   e a cor reservados para um token válido.
-- * invites com RLS e sem política é intencional: ninguém lê a tabela direto, só pelas funções.
begin;

-- Exclui a conta de quem está logado.
-- * Sem mais ninguém com login no espaço: o espaço inteiro some (cascade em tudo).
-- * Com outra pessoa logada no espaço: a coluna fica sem login e, se quem sai criou o
--   espaço, a outra pessoa passa a ser a criadora (e pode convidar).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_person uuid;
  v_space  uuid;
  v_other  uuid;
begin
  if v_uid is null then
    raise exception 'não autorizado' using errcode = '42501';
  end if;

  select p.id, p.space_id into v_person, v_space
    from public.people p where p.user_id = v_uid;

  if v_person is not null then
    -- Trava o espaço: se os dois do casal saírem ao mesmo tempo, o segundo espera o
    -- primeiro terminar e então vê que não sobrou ninguém (senão o espaço ficaria órfão).
    perform 1 from public.spaces where id = v_space for update;
    select p.user_id into v_other
      from public.people p
     where p.space_id = v_space and p.id <> v_person and p.user_id is not null
     limit 1;

    if v_other is null then
      delete from public.spaces where id = v_space;
    else
      update public.people set user_id = null, email = null where id = v_person;
      update public.spaces set created_by = v_other
       where id = v_space and created_by = v_uid;
    end if;
  end if;

  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Revisão: nenhuma função interna pode ser chamada sem login (idempotente).
revoke execute on function
  public.current_person_id(),
  public.current_space_id(),
  public.my_space_if_creator(),
  public.create_space(public.space_kind, text, text, text, text),
  public.add_person(text, text, date),
  public.create_invite(uuid),
  public.revoke_invite(uuid),
  public.pending_invites(),
  public.accept_invite(text, text, text)
from public, anon;

commit;
