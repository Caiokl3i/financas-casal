# Etapa 1 — Roteiro da migração para "espaços"

Para quem vai rodar: o Caio, no **SQL Editor** do Supabase (Dashboard → SQL Editor → New query).
O que muda: todo dado passa a pertencer a um espaço e o banco só mostra a cada pessoa o próprio espaço.
O que **não** muda: nada do que o Caio e a Júlia veem no site.

Arquivos que você vai usar (todos no repositório):

| Arquivo | Para quê |
|---|---|
| `supabase/migrations/0001` … `0006` | já aplicadas em produção; no teste, aplicar na ordem |
| `supabase/migrations/0007_spaces.sql` e `0008_space_months.sql` | a migração da etapa 1 (**as duas juntas**) |
| `supabase/tests/conferencia.sql` | só leitura; mostra os totais para comparar antes × depois |
| `supabase/rollback/0007_0008_rollback.sql` | desfaz a etapa 1 se algo der errado |

> **Regra de ouro:** `0007` e `0008` sempre juntas, uma logo depois da outra. Só a `0007` quebra a
> abertura de mês (o `ensure_month` antigo não funciona sem a `0008`). E o **deploy da API** (branch com
> a Tarefa 4) tem de sair logo em seguida: a API antiga acha a pessoa pelo e-mail e a nova, pelo usuário.

Para colar um arquivo no SQL Editor: abra o arquivo, copie tudo, cole na tela e clique **Run**.
Cada migração tem o seu `begin; … commit;`, então ou roda inteira ou não muda nada.

---

## Passo 1 — Projeto de teste

1. No Supabase, crie um projeto gratuito novo (por exemplo `caju-teste`). Anote a senha do banco.
2. Em *Project Settings → API*, copie a **URL** do projeto e a **publishable key** (`sb_publishable_...`).
3. Passe a URL e a publishable key para quem está com você nesta sessão, que libera o host do projeto no ambiente.
   (Nunca passe a *secret key* / service role.)

## Passo 2 — Estrutura e contas no teste

1. No SQL Editor **do projeto de teste**, rode, na ordem, o conteúdo de `0001_init.sql`, `0002_auth.sql`,
   `0003_seed.sql`, `0004_template_sync.sql`, `0005_lists.sql`, `0006_goals.sql`.
2. Aponte uma cópia local do site para o teste. Em `apps/web/.env.local`:
   ```
   VITE_SUPABASE_URL=<URL do projeto de teste>
   VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key do teste>
   VITE_API_URL=http://localhost:3000
   ```
   e em `apps/api/.env`:
   ```
   SUPABASE_URL=<URL do projeto de teste>
   SUPABASE_PUBLISHABLE_KEY=<publishable key do teste>
   ALLOWED_ORIGIN=http://localhost:5173
   PORT=3000
   ```
3. Suba os dois (`npm run dev` em `apps/api` e em `apps/web`), abra `http://localhost:5173`,
   use **Primeiro acesso** e crie a conta do Caio (`caio.victor.santos12@gmail.com`) e a da Júlia
   (`juliaandradecamera@gmail.com`), com senhas de teste.

> Neste passo o site é o **da versão antiga** (antes da Tarefa 4): o banco ainda está em `0001`–`0006`.
> Use a branch/commit anterior à Tarefa 4 para o `apps/api`. O site novo só entra no Passo 6.

## Passo 3 — Copiar os dados de produção para o teste

Só as tabelas de `public` (nunca `auth`). Os ids ficam iguais aos de produção.
Precisa do `pg_dump` (pacote `postgresql-client`, versão 15 ou mais nova, de preferência igual à do Supabase).

**3.1 — Exportar de produção** (produção só é lida):

No Dashboard de produção: botão **Connect** → *Session pooler* → copie a string, que tem a forma
`postgresql://postgres.<ref>:[SENHA]@aws-0-<regiao>.pooler.supabase.com:5432/postgres`
(troque `[SENHA]` pela senha do banco; se não lembra, *Project Settings → Database → Reset database password*
— isso **não** afeta o site). Depois, no terminal:

```bash
pg_dump "postgresql://postgres.<ref>:<SENHA>@aws-0-<regiao>.pooler.supabase.com:5432/postgres" \
  --data-only --column-inserts --rows-per-insert=100 --no-owner --no-privileges \
  --table=public.people \
  --table=public.template_items \
  --table=public.template_allocations \
  --table=public.months \
  --table=public.month_items \
  --table=public.month_allocations \
  --table=public.shopping_items \
  --table=public.achievements \
  --file=dados-producao.sql
```

Confira: `grep -c "^INSERT" dados-producao.sql` deve dar um número maior que zero, e o arquivo não pode ter
`auth.` nem senhas. **Não** coloque `dados-producao.sql` no git (tem dados pessoais) e apague depois.

*(O SQL Editor sozinho não exporta dados em forma de `insert`; por isso o `pg_dump`.)*

**3.2 — Importar no teste** (SQL Editor **do projeto de teste**). Cole, nesta ordem, em **uma só execução**:

```sql
-- 1) Limpa o que o 0003_seed criou (os ids de pessoas do teste são diferentes dos de produção).
--    Não mexe em auth: as contas criadas no Passo 2 continuam valendo (a ligação é por e-mail).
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

-- 3) COLE AQUI O CONTEÚDO INTEIRO DE dados-producao.sql

-- 4) Religa os gatilhos.
alter table public.people               enable trigger user;
alter table public.template_items       enable trigger user;
alter table public.template_allocations enable trigger user;
alter table public.months               enable trigger user;
alter table public.month_items          enable trigger user;
alter table public.month_allocations    enable trigger user;
alter table public.shopping_items       enable trigger user;
alter table public.achievements         enable trigger user;
```

Se o arquivo for grande demais para colar, rode em blocos mantendo a ordem do arquivo, e só então os `enable trigger`.
Se der erro no meio, o SQL Editor desfaz tudo; rode de novo do começo.

## Passo 4 — Conferência "antes"

O `conferencia.sql` é uma única consulta: pode ser colada no SQL Editor (e o resultado, copiado) ou rodada no `psql`
com a string de conexão do projeto de teste (assim a saída vai direto para um arquivo e o `diff` é exato):

```bash
psql "<string do teste>" -At -F '|' -f supabase/tests/conferencia.sql > antes.txt
```

Guarde a saída como **`antes.txt`**. Ela mostra, por mês, receitas, despesas, itens pagos e destinos, mais os
totais do modelo, compras, conquistas e a contagem de linhas de cada tabela.

## Passo 5 — Aplicar 0007 e 0008 no teste

**Antes de aplicar**, faça um teste de armadilha: no site local (versão antiga), abra o **mês seguinte ao atual**
e **edite o valor de um item** (por exemplo, mude a Gasolina para um valor diferente do modelo). Rode a conferência
**depois** dessa edição e guarde como `antes.txt` (refaça o Passo 4 se já tinha guardado). Assim, se a migração
sobrescrevesse meses futuros já editados, a conferência acusaria a diferença.

1. SQL Editor do teste: cole e rode `0007_spaces.sql`. Tem de terminar em *Success* (sem erro).
2. Logo em seguida, cole e rode `0008_space_months.sql`.
3. Rode a conferência de novo (a edição do mês seguinte tem de continuar lá), guardando em **`depois.txt`**, e compare:
   ```bash
   psql "<string do teste>" -At -F '|' -f supabase/tests/conferencia.sql > depois.txt
   diff antes.txt depois.txt && echo IDENTICO
   ```
   **Esperado: nenhuma diferença** (`IDENTICO`). Qualquer diferença = parar e avisar; não vá para produção.
4. Confira que o espaço nasceu: `select kind, count(*) from public.spaces group by kind;` → `couple | 1`.
   E que as duas pessoas foram ligadas às contas: `select name, user_id is not null as ligada from public.people;`
   → as duas `true`.

## Passo 6 — Teste pelo site (apontando para o teste)

Agora use o `apps/api` e o `apps/web` **da branch com a Tarefa 4**, ainda apontados para o projeto de teste.

1. Entre como Caio e como Júlia: os meses, valores, compras e conquistas têm de estar como em produção.
2. Abra o mês seguinte ao atual: tem de abrir e vir com o modelo fixo.
3. Terceiro usuário num espaço `solo`, vazio. Primeiro crie o espaço e a pessoa (o cadastro só aceita e-mail que esteja em `people`):
   ```sql
   with s as (insert into public.spaces (kind) values ('solo') returning id)
   insert into public.people (name, color, email, position, space_id, starts_on)
   select 'Teste Solo', 'green', 'teste.solo@example.com', 0, s.id,
          public.current_ref_month()
   from s;
   ```
   Depois crie a conta: no site local, **Primeiro acesso** com `teste.solo@example.com` (o gatilho liga a conta
   à pessoa sozinho). Entre com ela: tem de ver **tudo vazio** (nenhum mês, compra ou conquista do casal).
   Abrir o mês atual deve criar um mês vazio, só dele.
4. Volte a entrar como Caio: continua tudo igual (o mês do terceiro usuário não aparece).

Se algum item falhar, **pare** e avise antes de mexer em produção.

## Passo 7 — Produção (Finance-lovers) — só com o "pode ir" do Caio

Escolha um horário calmo. Tenha à mão: este roteiro, `conferencia.sql`, o backup, o rollback e o botão de deploy da API.

**Backup obrigatório (não pule):** o plano gratuito do Supabase **não tem backup automático**, e o script de
rollback **não recupera dados sobrescritos** (ele só desfaz regras e funções). Antes do passo 2, faça um `pg_dump`
completo do `public` (estrutura + dados), com a string do *Session pooler* de produção (veja o Passo 3.1):

```bash
pg_dump "postgresql://postgres.<ref>:<SENHA>@aws-0-<regiao>.pooler.supabase.com:5432/postgres" \
  --schema=public --no-owner --no-privileges --file=backup-producao-antes-etapa1.sql
ls -l backup-producao-antes-etapa1.sql   # tem de ter tamanho maior que zero
```

O `auth` (contas e senhas) o Supabase já preserva e a migração não o altera; por isso fica fora do backup.
Guarde o arquivo fora do git. **Só siga para o passo 2 com o backup feito e conferido.**

1. **Antes:** SQL Editor de produção (ou `psql -At -F '|' -f supabase/tests/conferencia.sql` com a string de produção) → rode `conferencia.sql` e guarde como `prod-antes.txt`.
2. **Aplicar:** cole e rode `0007_spaces.sql`; **imediatamente** cole e rode `0008_space_months.sql`. As duas têm de dar *Success*.
3. **Depois:** rode `conferencia.sql` de novo, guarde como `prod-depois.txt` e compare:
   `diff prod-antes.txt prod-depois.txt` → **sem diferença**.
   Cheque também `select name, user_id is not null as ligada from public.people;` → as duas `true`
   (se alguma estiver `false`, a pessoa não consegue entrar — resolva ou faça o rollback).
4. **Deploy da API** (branch com a Tarefa 4) logo em seguida. O site (web) não muda nesta etapa.
5. Abra o site em produção como Caio: meses e totais iguais aos de antes; a Júlia também confirma o dela.

Entre o passo 2 e o deploy da API, a API antiga pode dar erro ao abrir um mês novo. É normal e dura poucos minutos
— por isso o deploy tem de ser imediato.

## Se algo der errado

O arquivo `supabase/rollback/0007_0008_rollback.sql` devolve o banco ao comportamento anterior:
remove as políticas novas, recria as antigas (de `0001` e `0005`), restaura `current_person_id()` por e-mail,
`ensure_month` e os gatilhos do modelo (de `0004`) e o `unique (ref_month)` em `months`.
As colunas e tabelas novas (`spaces`, `space_id`, `user_id`, `starts_on`) **ficam** — não atrapalham a API antiga.
As cores continuam como texto (a API antiga só usa `blue`, `pink` e `ink`).

**Quando vale:** só logo depois de aplicar em produção, enquanto só existe o espaço do casal (na etapa 1 não dá para
criar outro). Se já existisse outro espaço com mês repetido, o rollback falharia (sem mudar nada) por causa do `unique (ref_month)`.

Como usar:
1. Cole todo o `0007_0008_rollback.sql` no SQL Editor de produção e rode. Tem de dar *Success*.
2. Volte o deploy da API para a versão anterior (Vercel → Deployments → versão antiga → *Promote to Production* / *Redeploy*).
3. Rode `conferencia.sql` de novo e compare com `prod-antes.txt`: tem de ser idêntico.
4. Abra o site como Caio e abra um mês novo para confirmar que tudo voltou.

O rollback foi testado no Postgres local (`supabase/tests/90_rollback_test.sql`): depois dele o `ensure_month`
volta a funcionar por e-mail, os totais do modelo fecham (receitas 6.550,00 · despesas 3.661,89) e as compras continuam legíveis.
