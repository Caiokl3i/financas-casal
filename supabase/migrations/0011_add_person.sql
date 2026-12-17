-- 0011: espaço sozinho vira casal, a partir de um mês escolhido (etapa 4).
-- Meses antes de starts_on continuam com uma coluna; dali em diante a nova pessoa
-- aparece com a coluna vazia (ensure_month e a sincronização do modelo já respeitam
-- starts_on desde a 0008). Depois, o convite (0010) funciona igual.
begin;

create or replace function public.add_person(p_name text, p_color text, p_starts_on date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space  uuid := public.my_space_if_creator();
  v_name   text := btrim(p_name);
  v_first  date;
  v_inicio date := date_trunc('month', p_starts_on)::date;
  v_id     uuid;
begin
  if v_space is null then
    raise exception 'Só quem criou o espaço pode adicionar outra pessoa' using errcode = '42501';
  end if;
  -- Trava o espaço: dois cliques ao mesmo tempo não criam duas pessoas.
  perform 1 from public.spaces where id = v_space and kind = 'solo' for update;
  if not found then
    raise exception 'Seu espaço já é de casal' using errcode = '23505';
  end if;
  if v_name is null or char_length(v_name) not between 1 and 40 then
    raise exception 'Nome precisa ter de 1 a 40 letras' using errcode = '22023';
  end if;
  if p_color is null then
    raise exception 'Escolha uma cor' using errcode = '22023';
  end if;
  if exists (select 1 from public.people where space_id = v_space and color = p_color) then
    raise exception 'As duas pessoas precisam de cores diferentes' using errcode = '22023';
  end if;
  select min(starts_on) into v_first from public.people where space_id = v_space;
  if v_inicio is null or v_inicio < v_first then
    raise exception 'Escolha um mês a partir do início do seu espaço' using errcode = '22023';
  end if;
  if v_inicio > (public.current_ref_month() + interval '24 months')::date then
    raise exception 'Escolha um mês nos próximos dois anos' using errcode = '22023';
  end if;

  insert into public.people (space_id, name, color, email, position, user_id, starts_on)
  values (v_space, v_name, p_color, null, 1, null, v_inicio)
  returning id into v_id;

  update public.spaces set kind = 'couple' where id = v_space;
  return v_id;
end;
$$;

revoke execute on function public.add_person(text, text, date) from public, anon;
grant execute on function public.add_person(text, text, date) to authenticated;

commit;
