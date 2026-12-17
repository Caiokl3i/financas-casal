-- Carrega no PROJETO DE TESTE os dados exportados de produção (roteiro, Passo 3.2).
-- NUNCA rode isto em produção: a primeira coisa que ele faz é apagar as tabelas de `public`.
--
-- Uso (no terminal, dentro da pasta onde está o dados-producao-carga.sql):
--   psql "<string do teste>" -v ON_ERROR_STOP=1 -1 -f "$REPO/supabase/tests/carregar_dados_teste.sql"
-- O `-1` faz tudo numa transação só: se der erro em qualquer linha, nada muda.

\set ON_ERROR_STOP on

-- 1) Limpa o que o 0003_seed criou (os ids das pessoas do teste são diferentes dos de produção).
--    O "cascade" esvazia junto as 7 tabelas que apontam para people. Não mexe em auth.
truncate public.people cascade;

-- 2) Desliga os gatilhos de auditoria/sincronização só durante a carga
--    (senão eles trocariam updated_at e paid_at pelo horário de hoje).
alter table public.people               disable trigger user;
alter table public.template_items       disable trigger user;
alter table public.template_allocations disable trigger user;
alter table public.months               disable trigger user;
alter table public.month_items          disable trigger user;
alter table public.month_allocations    disable trigger user;
alter table public.shopping_items       disable trigger user;
alter table public.achievements         disable trigger user;

-- 3) Os dados de produção.
\i dados-producao-carga.sql

-- 4) Religa os gatilhos.
alter table public.people               enable trigger user;
alter table public.template_items       enable trigger user;
alter table public.template_allocations enable trigger user;
alter table public.months               enable trigger user;
alter table public.month_items          enable trigger user;
alter table public.month_allocations    enable trigger user;
alter table public.shopping_items       enable trigger user;
alter table public.achievements         enable trigger user;

-- 5) Quantas linhas chegaram (confira com a produção).
select 'people' as tabela, count(*) as linhas from public.people
union all select 'template_items',       count(*) from public.template_items
union all select 'template_allocations', count(*) from public.template_allocations
union all select 'months',               count(*) from public.months
union all select 'month_items',          count(*) from public.month_items
union all select 'month_allocations',    count(*) from public.month_allocations
union all select 'shopping_items',       count(*) from public.shopping_items
union all select 'achievements',         count(*) from public.achievements;
