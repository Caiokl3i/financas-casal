-- CaJu — metas em Conquistas: "Queremos conquistar" (achieved = false) e "Já conquistamos" (achieved = true).

alter table public.achievements
  add column achieved boolean not null default true,
  add column position int not null default 0;

alter table public.achievements alter column achieved_on drop not null;
alter table public.achievements
  add constraint achievements_achieved_has_date check (not achieved or achieved_on is not null);

create index achievements_goals_idx on public.achievements (achieved, position);
