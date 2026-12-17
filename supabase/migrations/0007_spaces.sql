-- CaJu — espaços: todo dado pertence a um espaço (sozinho ou casal) e cada
-- usuário só enxerga e altera o próprio espaço (RLS). Os dados do Caio e da
-- Júlia viram o primeiro espaço, do tipo casal.
--
-- Atenção: esta migração vai para produção junto com a 0008, que adapta o
-- ensure_month (o antigo usa `on conflict (ref_month)`, que deixa de existir).

begin;

-- 1) Espaços -----------------------------------------------------------------

create type public.space_kind as enum ('solo', 'couple');

create table public.spaces (
  id          uuid primary key default gen_random_uuid(),
  kind        public.space_kind not null,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index spaces_created_by_idx on public.spaces (created_by);

-- 2) Pessoas ganham espaço, usuário e mês de início (ainda opcionais) ----------

alter table public.people
  add column space_id  uuid references public.spaces(id) on delete cascade,
  add column user_id   uuid unique references auth.users(id) on delete set null,
  add column starts_on date;

-- 3) space_id nas tabelas de dados (ainda opcional) ---------------------------

alter table public.template_items       add column space_id uuid references public.spaces(id) on delete cascade;
alter table public.template_allocations add column space_id uuid references public.spaces(id) on delete cascade;
alter table public.months               add column space_id uuid references public.spaces(id) on delete cascade;
alter table public.month_items          add column space_id uuid references public.spaces(id) on delete cascade;
alter table public.month_allocations    add column space_id uuid references public.spaces(id) on delete cascade;
alter table public.shopping_items       add column space_id uuid references public.spaces(id) on delete cascade;
alter table public.achievements         add column space_id uuid references public.spaces(id) on delete cascade;

-- 4) Preenchimento dos dados existentes ---------------------------------------
-- 4.0) O preenchimento não pode disparar os gatilhos de usuário (auditoria troca
--      updated_at; sincronização do modelo reescreve meses futuros já editados).
alter table public.template_items disable trigger user;
alter table public.template_allocations disable trigger user;
alter table public.months disable trigger user;
alter table public.month_items disable trigger user;
alter table public.month_allocations disable trigger user;
alter table public.shopping_items disable trigger user;
alter table public.achievements disable trigger user;

do $$
declare
  v_space uuid;
  v_first date := coalesce((select min(m.ref_month) from public.months m), public.current_ref_month());
begin
  -- 4.1) O espaço casal do Caio e da Júlia (criado pelo usuário do Caio, se existir).
  insert into public.spaces (kind, created_by)
  values ('couple', (select u.id from auth.users u
                      where lower(u.email) = 'caio.victor.santos12@gmail.com'
                      limit 1))
  returning id into v_space;

  -- 4.2) Todas as linhas existentes vão para ele.
  update public.people               set space_id = v_space;
  update public.template_items       set space_id = v_space;
  update public.template_allocations set space_id = v_space;
  update public.months               set space_id = v_space;
  update public.month_items          set space_id = v_space;
  update public.month_allocations    set space_id = v_space;
  update public.shopping_items       set space_id = v_space;
  update public.achievements         set space_id = v_space;

  -- 4.3) Liga cada pessoa ao próprio usuário pelo e-mail.
  update public.people p
     set user_id = u.id
    from auth.users u
   where lower(u.email) = p.email and p.user_id is null;

  -- 4.4) Os fundadores aparecem desde o primeiro mês aberto (ou o atual).
  update public.people set starts_on = v_first;
end;
$$;

-- 4.5) Gatilhos de volta.
alter table public.template_items enable trigger user;
alter table public.template_allocations enable trigger user;
alter table public.months enable trigger user;
alter table public.month_items enable trigger user;
alter table public.month_allocations enable trigger user;
alter table public.shopping_items enable trigger user;
alter table public.achievements enable trigger user;

-- 5) Só agora: obrigatoriedade, defaults, uniques e índices ---------------------

-- 5.1) Quem está logado e em qual espaço (por user_id, não mais por e-mail).
create or replace function public.current_space_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.space_id from public.people p where p.user_id = auth.uid()
$$;

create or replace function public.current_person_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.people p where p.user_id = auth.uid()
$$;

revoke execute on function public.current_space_id() from public, anon;
grant execute on function public.current_space_id() to authenticated;
revoke execute on function public.current_person_id() from public, anon;
grant execute on function public.current_person_id() to authenticated;

-- 5.2) Pessoas: espaço e início obrigatórios; cor na paleta, única por espaço.
alter table public.people
  alter column space_id  set not null,
  alter column starts_on set not null,
  add constraint people_starts_on_day1 check (extract(day from starts_on) = 1),
  alter column color type text using color::text,
  add constraint people_color_check check (color in ('blue','pink','green','orange','purple','yellow')),
  add constraint people_space_color_key unique (space_id, color);

-- 5.3) Destinos da sobra: cor vira text (paleta + ink), default 'pink'.
alter table public.template_allocations alter column color drop default;
alter table public.template_allocations
  alter column color type text using color::text,
  alter column color set default 'pink',
  add constraint template_allocations_color_check
    check (color in ('blue','pink','green','orange','purple','yellow','ink'));

alter table public.month_allocations alter column color drop default;
alter table public.month_allocations
  alter column color type text using color::text,
  alter column color set default 'pink',
  add constraint month_allocations_color_check
    check (color in ('blue','pink','green','orange','purple','yellow','ink'));

drop type public.person_color;
drop type public.dest_color;

-- 5.4) space_id obrigatório, preenchido sozinho com o espaço de quem insere.
alter table public.template_items       alter column space_id set not null, alter column space_id set default public.current_space_id();
alter table public.template_allocations alter column space_id set not null, alter column space_id set default public.current_space_id();
alter table public.months               alter column space_id set not null, alter column space_id set default public.current_space_id();
alter table public.month_items          alter column space_id set not null, alter column space_id set default public.current_space_id();
alter table public.month_allocations    alter column space_id set not null, alter column space_id set default public.current_space_id();
alter table public.shopping_items       alter column space_id set not null, alter column space_id set default public.current_space_id();
alter table public.achievements         alter column space_id set not null, alter column space_id set default public.current_space_id();

create index template_items_space_idx       on public.template_items (space_id);
create index template_allocations_space_idx on public.template_allocations (space_id);
create index month_items_space_idx          on public.month_items (space_id);
create index month_allocations_space_idx    on public.month_allocations (space_id);
create index shopping_items_space_idx       on public.shopping_items (space_id);
create index achievements_space_idx         on public.achievements (space_id);

-- 5.5) Um mês por espaço (o índice do unique também serve ao space_id).
alter table public.months drop constraint months_ref_month_key;
alter table public.months add constraint months_space_ref_month_key unique (space_id, ref_month);

-- 5.6) Ligações só dentro do mesmo espaço. A checagem de chave estrangeira ignora
--      a RLS: sem isto, alguém poderia gravar um item no SEU espaço apontando para o
--      mês (ou a compra, ou o item do modelo) de outro espaço. Cada ligação passa a
--      ser (coluna, space_id) -> (id, space_id) do pai, com o mesmo "ao apagar" de
--      antes. O "set null (coluna)" (Postgres 15+) zera só a ligação, nunca o space_id.
alter table public.people               add constraint people_id_space_key               unique (id, space_id);
alter table public.months               add constraint months_id_space_key               unique (id, space_id);
alter table public.template_items       add constraint template_items_id_space_key       unique (id, space_id);
alter table public.template_allocations add constraint template_allocations_id_space_key unique (id, space_id);
alter table public.shopping_items       add constraint shopping_items_id_space_key       unique (id, space_id);

alter table public.template_items
  drop constraint template_items_person_id_fkey,
  add constraint template_items_person_space_fkey
    foreign key (person_id, space_id) references public.people (id, space_id) on delete cascade;

alter table public.month_items
  drop constraint month_items_month_id_fkey,
  drop constraint month_items_person_id_fkey,
  drop constraint month_items_template_item_id_fkey,
  add constraint month_items_month_space_fkey
    foreign key (month_id, space_id) references public.months (id, space_id) on delete cascade,
  add constraint month_items_person_space_fkey
    foreign key (person_id, space_id) references public.people (id, space_id) on delete cascade,
  add constraint month_items_template_item_space_fkey
    foreign key (template_item_id, space_id) references public.template_items (id, space_id)
    on delete set null (template_item_id);

alter table public.month_allocations
  drop constraint month_allocations_month_id_fkey,
  drop constraint month_allocations_template_allocation_id_fkey,
  add constraint month_allocations_month_space_fkey
    foreign key (month_id, space_id) references public.months (id, space_id) on delete cascade,
  add constraint month_allocations_template_allocation_space_fkey
    foreign key (template_allocation_id, space_id) references public.template_allocations (id, space_id)
    on delete set null (template_allocation_id);

alter table public.achievements
  drop constraint achievements_shopping_item_id_fkey,
  add constraint achievements_shopping_item_space_fkey
    foreign key (shopping_item_id, space_id) references public.shopping_items (id, space_id)
    on delete set null (shopping_item_id);

-- 6) Ligação automática no cadastro ---------------------------------------------
-- Enquanto existir o first_access (sai na etapa 2): quem cria a senha com um
-- e-mail de `people` fica ligado à pessoa.
create or replace function public.link_person_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.people
     set user_id = new.id
   where email = lower(new.email) and user_id is null;
  return new;
end;
$$;

create trigger link_person_on_signup
  after insert on auth.users
  for each row execute function public.link_person_on_signup();

revoke execute on function public.link_person_on_signup() from public, anon, authenticated;

-- 7) RLS: só o meu espaço ---------------------------------------------------------

alter table public.spaces enable row level security;
revoke all on public.spaces from anon, authenticated;
grant select on public.spaces to authenticated;

drop policy people_read               on public.people;
drop policy template_items_all        on public.template_items;
drop policy template_allocations_all  on public.template_allocations;
drop policy months_all                on public.months;
drop policy month_items_all           on public.month_items;
drop policy month_allocations_all     on public.month_allocations;
drop policy shopping_items_all        on public.shopping_items;
drop policy achievements_all          on public.achievements;

create policy spaces_space_read on public.spaces
  for select to authenticated
  using (id = (select public.current_space_id()));

create policy people_space_read on public.people
  for select to authenticated
  using (space_id = (select public.current_space_id()));

-- Itens: além do espaço, a pessoa precisa ser visível (a RLS de people só
-- mostra o próprio espaço), o que barra pessoa de outro espaço.
create policy template_items_space on public.template_items
  for all to authenticated
  using (space_id = (select public.current_space_id()))
  with check (space_id = (select public.current_space_id())
              and person_id in (select p.id from public.people p));

create policy month_items_space on public.month_items
  for all to authenticated
  using (space_id = (select public.current_space_id()))
  with check (space_id = (select public.current_space_id())
              and person_id in (select p.id from public.people p));

create policy template_allocations_space on public.template_allocations
  for all to authenticated
  using (space_id = (select public.current_space_id()))
  with check (space_id = (select public.current_space_id()));

create policy months_space on public.months
  for all to authenticated
  using (space_id = (select public.current_space_id()))
  with check (space_id = (select public.current_space_id()));

create policy month_allocations_space on public.month_allocations
  for all to authenticated
  using (space_id = (select public.current_space_id()))
  with check (space_id = (select public.current_space_id()));

create policy shopping_items_space on public.shopping_items
  for all to authenticated
  using (space_id = (select public.current_space_id()))
  with check (space_id = (select public.current_space_id()));

create policy achievements_space on public.achievements
  for all to authenticated
  using (space_id = (select public.current_space_id()))
  with check (space_id = (select public.current_space_id()));

commit;
