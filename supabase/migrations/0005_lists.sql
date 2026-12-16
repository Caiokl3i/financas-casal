-- CaJu — listas: compras (o que queremos comprar) e conquistas (o que conseguimos juntos).

create table public.shopping_items (
  id           uuid primary key default gen_random_uuid(),
  label        text not null check (char_length(label) between 1 and 80),
  amount_cents int  check (amount_cents is null or (amount_cents >= 0 and amount_cents <= 100000000)),
  done         boolean not null default false,
  done_at      timestamptz,
  position     int  not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.people(id) on delete set null
);
create index shopping_items_pending_idx on public.shopping_items (done, position);
create index shopping_items_done_idx on public.shopping_items (done, done_at desc);

create table public.achievements (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (char_length(title) between 1 and 80),
  amount_cents     int  check (amount_cents is null or (amount_cents >= 0 and amount_cents <= 100000000)),
  achieved_on      date not null default (now() at time zone 'America/Sao_Paulo')::date,
  shopping_item_id uuid references public.shopping_items(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  updated_by       uuid references public.people(id) on delete set null
);
create index achievements_order_idx on public.achievements (achieved_on desc, created_at desc);
create index achievements_shopping_idx on public.achievements (shopping_item_id);

create trigger shopping_items_audit before insert or update on public.shopping_items for each row execute function public.set_audit();
create trigger achievements_audit   before insert or update on public.achievements   for each row execute function public.set_audit();

alter table public.shopping_items enable row level security;
alter table public.achievements   enable row level security;

revoke all on public.shopping_items, public.achievements from anon;
grant select, insert, update, delete on public.shopping_items, public.achievements to authenticated;

create policy shopping_items_all on public.shopping_items
  for all to authenticated
  using ((select public.current_person_id()) is not null)
  with check ((select public.current_person_id()) is not null);

create policy achievements_all on public.achievements
  for all to authenticated
  using ((select public.current_person_id()) is not null)
  with check ((select public.current_person_id()) is not null);
