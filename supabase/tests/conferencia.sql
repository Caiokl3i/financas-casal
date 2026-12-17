-- Conferência de dados da migração da etapa 1.
-- Só leitura, uma única consulta (roda no SQL Editor e no psql). Não usa space_id
-- nem spaces: roda igual ANTES e DEPOIS de 0007/0008, e a saída tem de ser idêntica.
-- Rode como administrador (SQL Editor), que não é filtrado pela segurança por linha.
-- Colunas: bloco · chave · v1 · v2 · v3 · v4 · v5 (o significado está em "legenda").

select * from (
  select 1 as o, 'legenda'::text as bloco, 'mes: receitas, despesas, pagos, destinos soma, destinos qtd' as chave,
         null::bigint as v1, null::bigint as v2, null::bigint as v3, null::bigint as v4, null::bigint as v5
  union all
  select 2, 'mes', to_char(m.ref_month, 'YYYY-MM-DD'),
         coalesce(sum(mi.amount_cents) filter (where mi.kind = 'income'),  0),
         coalesce(sum(mi.amount_cents) filter (where mi.kind = 'expense'), 0),
         count(mi.id) filter (where mi.paid),
         (select coalesce(sum(a.amount_cents), 0) from public.month_allocations a where a.month_id = m.id),
         (select count(*)                          from public.month_allocations a where a.month_id = m.id)
  from public.months m
  left join public.month_items mi on mi.month_id = m.id
  group by m.id, m.ref_month
  union all
  select 3, 'modelo', 'receitas (qtd, soma)', count(*), coalesce(sum(amount_cents), 0), null, null, null
    from public.template_items where kind = 'income'
  union all
  select 3, 'modelo', 'despesas (qtd, soma)', count(*), coalesce(sum(amount_cents), 0), null, null, null
    from public.template_items where kind = 'expense'
  union all
  select 3, 'modelo', 'destinos (qtd, soma)', count(*), coalesce(sum(amount_cents), 0), null, null, null
    from public.template_allocations
  union all
  select 4, 'compras', case when done then 'comprado (qtd, soma)' else 'pendente (qtd, soma)' end,
         count(*), coalesce(sum(amount_cents), 0), null, null, null
    from public.shopping_items group by done
  union all
  select 5, 'conquistas', case when achieved then 'conquistada (qtd, soma)' else 'meta (qtd, soma)' end,
         count(*), coalesce(sum(amount_cents), 0), null, null, null
    from public.achievements group by achieved
  union all
  select 6, 'linhas', t.nome, t.n, null, null, null, null from (
    select 'people' as nome, count(*) as n from public.people
    union all select 'template_items',       count(*) from public.template_items
    union all select 'template_allocations', count(*) from public.template_allocations
    union all select 'months',               count(*) from public.months
    union all select 'month_items',          count(*) from public.month_items
    union all select 'month_allocations',    count(*) from public.month_allocations
    union all select 'shopping_items',       count(*) from public.shopping_items
    union all select 'achievements',         count(*) from public.achievements
  ) t
) r
order by o, chave;
