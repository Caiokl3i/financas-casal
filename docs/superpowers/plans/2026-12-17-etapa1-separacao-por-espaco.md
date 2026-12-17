# Etapa 1 — Separação por espaço: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (ou superpowers:executing-plans) para executar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Objetivo:** todo dado do CaJu passa a pertencer a um espaço, o banco só mostra a cada usuário o próprio espaço, e os dados do Caio e da Júlia viram o primeiro espaço, sem mudar nada do que eles veem.

**Arquitetura:** uma migração nova (`0007_spaces.sql`) cria `spaces`, liga `people` a `auth.users` por `user_id`, coloca `space_id` em toda tabela de dados com **default `current_space_id()`** (assim a API não precisa mandar `space_id` nos inserts) e troca todas as regras RLS para "só o meu espaço". Uma segunda migração (`0008_space_months.sql`) adapta `ensure_month` e os gatilhos de sincronização do modelo ao espaço e ao `starts_on`. A API só muda o `AuthGuard` (acha a pessoa por `user_id`) e passa a filtrar as pessoas ativas no mês. Tudo é testado num Postgres 16 local, com um esboço do schema `auth` do Supabase.

**Tecnologias:** Postgres 16 (local, `/usr/lib/postgresql/16/bin`), SQL/plpgsql, NestJS + supabase-js, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-16-espacos-sozinho-e-casal-design.md` (seções 6, 7 e 9.1).

## Restrições globais

- Nenhuma chave *service role* na Vercel; a API continua só com a publishable key + token do usuário. Poder extra só via funções `security definer` com `set search_path = ''`.
- Valores em centavos (`int`); meses sempre no dia 1; fuso `America/Sao_Paulo` (`public.current_ref_month()`).
- Migrações já aplicadas (`0001`–`0006`) **não são editadas**. Tudo novo vai em `0007` e `0008`.
- Paleta de cores (valores guardados no banco, `text` com `check`): `blue #2B50FF`, `pink #FF5CA3`, `green #00B37E`, `orange #FF7A1A`, `purple #7B4DFF`, `yellow #FFC400`. Destinos da sobra: a paleta + `ink`.
- Nesta etapa a tela não muda: só `blue`, `pink` e `ink` estão em uso. O CSS das cores novas fica para a etapa 2.
- `guard_signup` e `first_access` continuam existindo nesta etapa (saem na etapa 2).
- Textos de erro em português, como os atuais.

## Foco da revisão

1. Usuário de outro espaço altera ou apaga uma linha do Caio pelo id (`PATCH /items/:id`) → nada muda, a API responde 404. *(teste na Tarefa 2)*
2. Dois espaços abrem o mesmo mês (dez/2026) → cada um ganha o seu mês, com o próprio modelo. *(teste na Tarefa 3)*
3. Insert forjando o `space_id` de outro espaço → recusado pelo banco. *(teste na Tarefa 2)*
4. Usuário logado sem espaço (conta sem pessoa ligada) → não lê nada e não consegue inserir. *(teste na Tarefa 2)*
5. Item novo no modelo de uma pessoa com `starts_on` no futuro → não aparece em meses abertos antes do início dela. *(teste na Tarefa 3)*

---

### Task 1 (Tarefa 1): Banco de teste local

**Arquivos:**
- Criar: `supabase/tests/auth_stub.sql`: esboço do que o Supabase fornece.
- Criar: `supabase/tests/run.sh`: sobe um Postgres temporário, aplica esboço + migrações + testes, derruba no fim.
- Criar: `supabase/tests/00_baseline_test.sql`
- Modificar: `docs/CONTEXTO.md` (seção 0, linha "Testes:") para citar `bash supabase/tests/run.sh`.

**Interfaces:**
- Produz: `bash supabase/tests/run.sh [arquivo_de_teste...]`. Sem argumentos roda todos os `supabase/tests/*_test.sql` em ordem. Cada arquivo de teste roda num banco novo com `auth_stub.sql` + **todas** as migrações de `supabase/migrations` em ordem. Sai com código ≠ 0 se algum teste levantar exceção, e imprime `OK <arquivo>` para cada sucesso.
- Produz (em `auth_stub.sql`):
  - papéis `anon`, `authenticated`;
  - schema `extensions` com `pgcrypto`;
  - `auth.users` com as colunas que `0002_auth.sql` usa e `auth.identities`;
  - `auth.uid()`, que retorna `(current_setting('request.jwt.claims', true)::jsonb ->> 'sub')::uuid`, e `auth.jwt()`, que retorna o jsonb inteiro;
  - `grant usage on schema public, auth to anon, authenticated`.
- Produz, convenção dos testes: para agir como um usuário, `set local role authenticated; set local request.jwt.claims = '{"sub":"<uuid>","email":"<email>"}';` dentro de uma transação. As asserções são blocos `do $$ ... if <falhou> then raise exception '<o que falhou>'; end if; $$;`.

- [ ] **Passo 1: Escrever `00_baseline_test.sql`**: como `authenticated` com o e-mail do Caio, `select public.ensure_month(date '2026-12-01')`. Depois, como superusuário, conferir que `month_items` desse mês somam `income = 655000` e `expense = 366189` (totais do seed `0003`).
- [ ] **Passo 2: Rodar `bash supabase/tests/run.sh`.** Esperado: falha (o script não existe).
- [ ] **Passo 3: Escrever `auth_stub.sql` e `run.sh`.** Usar `initdb`/`pg_ctl` de `/usr/lib/postgresql/16/bin` num diretório em `mktemp -d`, com socket local e porta livre. Quando rodar como root, executar os binários com `runuser -u postgres --`. Usar `psql -v ON_ERROR_STOP=1`. Fazer `trap` para derrubar o servidor.
- [ ] **Passo 4: Rodar `bash supabase/tests/run.sh`.** Esperado: `OK 00_baseline_test.sql`, código 0.
- [ ] **Passo 5: Commit** (`supabase/tests/`, `docs/CONTEXTO.md`): "Banco de teste local para as migrações".

---

### Task 2 (Tarefa 2): Espaços, ligação por usuário e RLS por espaço (`0007_spaces.sql`)

**Arquivos:**
- Criar: `supabase/migrations/0007_spaces.sql`
- Criar: `supabase/tests/10_spaces_test.sql`

**Interfaces:**
- Consome: `run.sh` e a convenção de testes da Tarefa 1.
- Produz (banco):
  - `public.space_kind` enum `('solo','couple')`; tabela `public.spaces(id uuid pk default gen_random_uuid(), kind space_kind not null, created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now())`.
  - `public.people`: `+ space_id uuid not null references spaces(id) on delete cascade`, `+ user_id uuid unique references auth.users(id) on delete set null`, `+ starts_on date not null check (extract(day from starts_on) = 1)`. `color` vira `text not null check (color in ('blue','pink','green','orange','purple','yellow'))` e é **única por espaço**: `unique (space_id, color)`. `email` fica como está (sai na etapa 2).
  - `space_id uuid not null default public.current_space_id() references spaces(id) on delete cascade` + índice em: `template_items`, `template_allocations`, `months`, `month_items`, `month_allocations`, `shopping_items`, `achievements`.
  - `months`: sai `unique (ref_month)`, entra `unique (space_id, ref_month)`.
  - `color` de `template_allocations` e `month_allocations` vira `text not null default 'pink' check (color in (<paleta>, 'ink'))`. Os tipos `person_color` e `dest_color` são removidos.
  - `public.current_space_id() returns uuid`: `security definer`, `stable`, devolve o `space_id` de `people where user_id = auth.uid()`. Grant só para `authenticated`.
  - `public.current_person_id()` reescrita: `people where user_id = auth.uid()`.
  - Gatilho `after insert on auth.users` → `public.link_person_on_signup()` (`security definer`), que faz `update people set user_id = new.id where email = lower(new.email) and user_id is null`. Serve para a `first_access` continuar funcionando nesta etapa.
  - RLS: em todas as tabelas de dados, uma política `for all to authenticated` com `space_id = (select public.current_space_id())` em `using` e `with check`. Em `template_items` e `month_items`, o `with check` também exige `person_id in (select id from public.people)`; como a RLS de `people` só mostra o próprio espaço, isso barra pessoa de outro espaço. `people` e `spaces` ficam só com `select` no próprio espaço (`spaces.id = current_space_id()`). As políticas antigas (`*_all`, `people_read`) são removidas.
- Preenchimento dos dados existentes, nesta ordem e dentro da migração:
  1. Criar um espaço `couple` (`created_by` = usuário do Caio, se existir).
  2. Preencher `space_id` de todas as linhas existentes com ele.
  3. Ligar `user_id` por e-mail (`lower(auth.users.email) = people.email`).
  4. `starts_on = coalesce((select min(ref_month) from months), public.current_ref_month())`.
  5. Só então aplicar `not null`, os defaults, os uniques e as políticas.

- [ ] **Passo 1: Escrever `10_spaces_test.sql`.** Preparação, antes de a migração rodar (o `run.sh` aplica todas; o teste prepara os dados como superusuário depois, o que basta, porque testa o estado final):
  - criar em `auth.users` os usuários do Caio e da Júlia, com e-mails do seed;
  - criar um espaço `solo` da "Ana", com `people` (`color 'green'`, `user_id` dela, `starts_on '2026-12-01'`);
  - criar um usuário "Sem espaço".

  Asserções:
  - **a)** como Caio, `select count(*) from people` = 2 e `from template_items` = 20 (seed);
  - **b)** como Ana, `template_items` = 0, `people` = 1, `spaces` = 1;
  - **c)** como Ana, `update template_items set amount_cents = 1` → 0 linhas afetadas; como superusuário, os valores do Caio continuam iguais;
  - **d)** como Ana, `delete from shopping_items` → 0 linhas, mesmo com um item do Caio criado antes;
  - **e)** como Ana, `insert into shopping_items (label, space_id) values ('x', <espaço do Caio>)` → erro `42501` (violação de RLS);
  - **f)** como Ana, `insert into shopping_items (label) values ('x')` funciona e grava `space_id` = espaço da Ana;
  - **g)** como "Sem espaço", `select count(*) from template_items` = 0 e `insert into shopping_items(label) values('x')` falha;
  - **h)** como Ana, `insert into template_items (person_id, kind, amount_cents)` com a pessoa do Caio → erro `42501`;
  - **i)** como superusuário, inserir uma segunda pessoa no espaço da Ana com `color 'green'` → erro `23505`;
  - **j)** a Júlia, cujo usuário foi criado em `auth.users` depois da migração, fica com `people.user_id` = id desse usuário (`link_person_on_signup`).
- [ ] **Passo 2: Rodar `bash supabase/tests/run.sh supabase/tests/10_spaces_test.sql`.** Esperado: falha (`spaces` não existe).
- [ ] **Passo 3: Escrever `0007_spaces.sql`** conforme as interfaces acima, numa transação (`begin; … commit;`).
- [ ] **Passo 4: Rodar `bash supabase/tests/run.sh supabase/tests/10_spaces_test.sql`.** Esperado: `OK`. O `00_baseline` **vai falhar até a Tarefa 3**, porque o `ensure_month` antigo usa `on conflict (ref_month)`, que não existe mais. Por isso, `0007` e `0008` sempre vão juntas para produção.
- [ ] **Passo 5: Commit**: "Espaços: dados separados por espaço no banco (RLS)".

---

### Task 3 (Tarefa 3): Mês e modelo fixo por espaço (`0008_space_months.sql`)

**Arquivos:**
- Criar: `supabase/migrations/0008_space_months.sql`
- Criar: `supabase/tests/20_space_months_test.sql`

**Interfaces:**
- Consome: `current_space_id()`, `people.starts_on`, o default de `space_id` (Tarefa 2).
- Produz:
  - `public.ensure_month(p_ref date) returns uuid`, com a mesma assinatura, mas:
    - `on conflict (space_id, ref_month)`;
    - procura o mês existente com `space_id = current_space_id()`;
    - copia `template_items` só das pessoas do espaço com `starts_on <= p_ref`;
    - copia `template_allocations` do espaço.
  - `public.sync_template_item()`: no INSERT e no UPDATE, só mexe em meses do mesmo espaço com `ref_month > current_ref_month()` **e** `ref_month >= starts_on` da pessoa. O DELETE continua igual (RLS já limita ao espaço).
  - `public.sync_template_allocation()`: limitada a meses do mesmo espaço.

- [ ] **Passo 1: Escrever `20_space_months_test.sql`** (preparação como na Tarefa 2: Caio/Júlia + Ana solo).
  - **a)** Caio e Ana chamam `ensure_month('2026-12-01')`: são 2 linhas em `months` com esse `ref_month` e ids diferentes, e o mês da Ana não tem nenhum item do Caio.
  - **b)** Totais do mês do Caio: income `655000`, expense `366189`.
  - **c)** Ana: `insert into people` (como superusuário) de "Bia" com `starts_on = current_ref_month() + 2 meses`. Como Ana, abrir o mês +1 e o mês +2 e inserir um `template_items` da Bia. O item aparece só no mês +2, não no +1.
  - **d)** Chamar `ensure_month` duas vezes para o mesmo mês devolve o mesmo id.
  - **e)** Item de modelo novo da Ana não aparece nos meses futuros do Caio.
- [ ] **Passo 2: Rodar `bash supabase/tests/run.sh supabase/tests/20_space_months_test.sql`.** Esperado: falha em (a), porque o `on conflict (ref_month)` antigo não existe mais.
- [ ] **Passo 3: Escrever `0008_space_months.sql`** (`create or replace` das três funções; mesmos grants/revokes de `0001`/`0004`).
- [ ] **Passo 4: Rodar `bash supabase/tests/run.sh`.** Esperado: `OK` nos três arquivos.
- [ ] **Passo 5: Commit**: "Mês e modelo fixo por espaço, respeitando o mês de início de cada pessoa".

---

### Task 4 (Tarefa 4): API por usuário e pessoas ativas no mês

**Arquivos:**
- Criar: `apps/api/src/common/people.ts`, `apps/api/src/common/people.spec.ts`
- Modificar: `apps/api/src/auth.ts`, `apps/api/src/budget.service.ts`

**Interfaces:**
- Consome: `people.user_id`, `people.starts_on`, `people.color` como texto (Tarefa 2).
- Produz:
  - `export type PersonColor = 'blue' | 'pink' | 'green' | 'orange' | 'purple' | 'yellow'` e `export type DestColor = PersonColor | 'ink'` em `common/people.ts`.
  - `export function activeIn<T extends { startsOn: string }>(people: T[], ref: string | null): T[]`: com `ref` nulo (modelo fixo), devolve todos; senão, só `startsOn <= ref` (datas `AAAA-MM-01`, comparação de texto).
  - `Person` (`auth.ts`) e `PersonView` (`budget.service.ts`) passam a usar `color: PersonColor`. `PersonView` ganha `startsOn: string`. `AllocationView.color: DestColor`.
  - O `AuthGuard` busca `people` com `.eq('user_id', data.user.id)`. O comportamento de "sem pessoa → 403 'Este usuário não tem acesso'" se mantém nesta etapa.
  - `BudgetService.people(sb)` seleciona também `starts_on`. `board()` aplica `activeIn(people, scope.kind === 'month' ? \`${scope.ym}-01\` : null)` antes de calcular os totais e devolver.

- [ ] **Passo 1: Escrever `people.spec.ts`.**
  - `activeIn` com pessoas de `startsOn` `2026-01-01` e `2027-02-01`: `ref = '2026-12-01'` → só a primeira; `ref = '2027-02-01'` → as duas; `ref = null` → as duas.
- [ ] **Passo 2: Rodar `cd apps/api && npm test`.** Esperado: falha (`activeIn` não existe).
- [ ] **Passo 3: Implementar `common/people.ts`** e as mudanças em `auth.ts` e `budget.service.ts`.
- [ ] **Passo 4: Rodar `cd apps/api && npm test && npm run build`.** Esperado: testes passam e o build não tem erros de tipo.
- [ ] **Passo 5: Rodar `cd apps/web && npm test && npm run build`.** Esperado: passa sem mudanças no front (as cores continuam `blue`/`pink`).
- [ ] **Passo 6: Commit**: "API acha a pessoa pelo usuário e mostra só quem está ativo no mês".

---

### Task 5 (Tarefa 5): Ensaio no projeto de teste e roteiro de produção

Tarefa feita **junto com o Caio**. Precisa de um projeto Supabase gratuito novo, criado por ele, e de liberar o acesso a esse projeto nesta sessão.

**Arquivos:**
- Criar: `docs/superpowers/runbooks/etapa1-migracao.md`
- Criar: `supabase/tests/conferencia.sql`: consultas de conferência (por mês: soma de `income` e `expense` dos `month_items` e de `month_allocations`; contagem e soma de `shopping_items` e `achievements`), rodadas antes e depois.

**Roteiro (conteúdo do runbook):**

- [ ] **Passo 1:** O Caio cria o projeto de teste e passa a URL e a publishable key. Liberar o host dele no ambiente desta sessão.
- [ ] **Passo 2:** Aplicar `0001`–`0006` no projeto de teste. Criar as contas do Caio e da Júlia pela tela "Primeiro acesso", apontando um `apps/web` local para o projeto de teste.
- [ ] **Passo 3:** Exportar os dados de produção. São só `insert`s das tabelas de `public`, sem `auth`: `months`, `month_items`, `month_allocations`, `template_*`, `shopping_items`, `achievements`, com os mesmos ids. Importar no projeto de teste.
- [ ] **Passo 4:** Rodar `conferencia.sql` e guardar a saída como "antes".
- [ ] **Passo 5:** Aplicar `0007` e `0008`. Rodar `conferencia.sql` de novo; a saída tem de ser **idêntica**.
- [ ] **Passo 6:** Testar pelo site local, ligado ao projeto de teste:
  - Caio e Júlia veem os meses como antes;
  - um terceiro usuário, criado e ligado à mão a um espaço `solo`, vê tudo vazio;
  - abrir o mês seguinte funciona.
- [ ] **Passo 7 (com o "pode ir" do Caio):** Em produção (Finance-lovers):
  1. rodar `conferencia.sql` ("antes");
  2. aplicar `0007` e `0008` no SQL Editor;
  3. rodar `conferencia.sql` ("depois");
  4. fazer o deploy da API.

  Como voltar atrás: o runbook traz o SQL de reversão, que remove as políticas novas, recria as antigas de `0001`/`0005` e restaura `ensure_month` de `0004`. As colunas novas podem ficar, porque não atrapalham o código antigo.
- [ ] **Passo 8: Commit** do runbook e de `conferencia.sql`: "Roteiro e conferência da migração da etapa 1".

---

## Fora desta etapa (vem nas próximas)

- Etapa 2: CSS e escolha das cores novas, cadastro aberto, "Montar meu espaço", login novo, `GET /me` com `space: null`, remoção de `guard_signup`/`first_access`/`people.email`, textos no singular.
- Etapa 3: convites. Etapa 4: sozinho → casal (`add_person`).
