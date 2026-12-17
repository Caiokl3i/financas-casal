# Etapa 1 — Roteiro da migração para "espaços"

Para quem vai rodar: o Caio, no **SQL Editor** do Supabase (Dashboard → SQL Editor → New query) e no terminal
(`psql` e `pg_dump`).
O que muda: todo dado passa a pertencer a um espaço e o banco só mostra a cada pessoa o próprio espaço.
O que **não** muda: nada do que o Caio e a Júlia veem no site.

Arquivos que você vai usar (todos no repositório):

| Arquivo | Para quê |
|---|---|
| `supabase/migrations/0001` … `0006` | já aplicadas em produção; no teste, aplicar na ordem |
| `supabase/migrations/0007_spaces.sql` e `0008_space_months.sql` | a migração da etapa 1 (**as duas juntas**) |
| `supabase/tests/conferencia.sql` | só leitura; mostra os totais e a "impressão digital" (md5) de cada tabela, para comparar antes × depois |
| `supabase/tests/conferencia_rls.sql` | só leitura; depois da migração, confere as regras de segurança. Mostra `RLS OK` ou para com erro dizendo o que está errado |
| `supabase/tests/carregar_dados_teste.sql` | carrega no **projeto de teste** os dados copiados de produção (Passo 3). Nunca em produção |
| `supabase/rollback/0007_0008_rollback.sql` | desfaz a etapa 1 se algo der errado |

> **Regra de ouro:** `0007` e `0008` sempre juntas, uma logo depois da outra. Só a `0007` quebra a
> abertura de mês (o `ensure_month` antigo não funciona sem a `0008`). Com as duas aplicadas, a API antiga
> continua funcionando (o banco liga cada pessoa ao próprio usuário); mesmo assim, faça o **deploy da API**
> (branch com a Tarefa 4) logo depois, no mesmo horário — sem correria, mas sem deixar para outro dia.

Para colar um arquivo no SQL Editor: abra o arquivo, copie tudo, cole na tela e clique **Run**.
Cada migração tem o seu `begin; … commit;`, então ou roda inteira ou não muda nada.

---

## Passo 0 — Preparar o terminal

Precisa do `psql` e do `pg_dump` (pacote `postgresql-client`, versão 15 ou mais nova; use os dois **da mesma
instalação**, para terem a mesma versão).

1. Crie uma pasta de trabalho **fora do repositório** (os arquivos dela têm dados pessoais e não vão para o git):
   ```bash
   mkdir -p ~/caju-migracao
   cd ~/caju-migracao
   ```
   Todos os comandos deste roteiro rodam **dentro dessa pasta**.
2. Diga ao terminal onde está o repositório (troque pelo caminho certo na sua máquina):
   ```bash
   REPO=~/caminho/para/financas-casal
   ls "$REPO/supabase/tests/conferencia.sql"   # tem de mostrar o arquivo
   ```
3. As strings de conexão ficam **sem a senha**: o `psql` e o `pg_dump` perguntam a senha na hora
   (`Password:`), e ela não fica gravada no histórico do terminal. Você vai montar duas, `TESTE` (Passo 1)
   e `PROD` (Passo 3). Se fechar o terminal, rode de novo os comandos `REPO=...`, `TESTE=...` e `PROD=...`.

## Passo 1 — Projeto de teste

1. No Supabase, crie um projeto gratuito novo (por exemplo `caju-teste`). Anote a senha do banco.
2. Em *Project Settings → API*, copie a **URL** do projeto e a **publishable key** (`sb_publishable_...`).
3. Passe a URL e a publishable key para quem está com você nesta sessão, que libera o host do projeto no ambiente.
   (Nunca passe a *secret key* / service role.)
4. No Dashboard do teste: botão **Connect** → *Session pooler* → copie a string. Ela tem a forma
   `postgresql://postgres.<ref>:[YOUR-PASSWORD]@aws-0-<regiao>.pooler.supabase.com:5432/postgres`.
   **Apague o trecho `:[YOUR-PASSWORD]`** (os dois-pontos inclusive) e guarde no terminal:
   ```bash
   TESTE="postgresql://postgres.<ref-do-teste>@aws-0-<regiao>.pooler.supabase.com:5432/postgres"
   psql "$TESTE" -c "select 'conectou'"   # pede a senha do teste e mostra "conectou"
   ```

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

**3.1 — Exportar de produção** (produção só é lida):

No Dashboard de **produção**: botão **Connect** → *Session pooler* → copie a string, apague o trecho
`:[YOUR-PASSWORD]` e guarde no terminal:

```bash
PROD="postgresql://postgres.<ref-de-producao>@aws-0-<regiao>.pooler.supabase.com:5432/postgres"
```

Você vai precisar da senha do banco de produção. Se não lembrar, **pare aqui** e fale com quem está com você
antes de qualquer coisa (não troque a senha do banco de produção no meio da migração).

```bash
pg_dump "$PROD" \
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

**3.2 — Importar no teste** (pelo terminal, **não** pelo SQL Editor: o arquivo do `pg_dump` tem linhas
como `\restrict` que só o `psql` entende).

1. Tire a linha `SET transaction_timeout`, que o `pg_dump` novo escreve e alguns bancos não aceitam
   (se ela não existir, o comando só copia o arquivo):
   ```bash
   grep -v '^SET transaction_timeout' dados-producao.sql > dados-producao-carga.sql
   ```
2. Carregue no **teste** (confira que é `$TESTE`, nunca `$PROD`):
   ```bash
   psql "$TESTE" -v ON_ERROR_STOP=1 -1 -f "$REPO/supabase/tests/carregar_dados_teste.sql"
   ```
   O `carregar_dados_teste.sql` apaga o que o `0003_seed` criou, desliga os gatilhos de auditoria durante a
   carga (senão eles trocariam `updated_at` e `paid_at` pelo horário de hoje), lê o
   `dados-producao-carga.sql` e religa os gatilhos. O `-1` faz tudo numa transação só: se der erro, nada muda
   — corrija e rode o mesmo comando de novo. No fim ele mostra quantas linhas chegaram em cada tabela.

## Passo 4 — Conferência "antes"

O `conferencia.sql` é uma única consulta. Rode pelo `psql` (assim a saída vai direto para um arquivo e a
comparação é exata):

```bash
psql "$TESTE" -At -F '|' -f "$REPO/supabase/tests/conferencia.sql" > antes.txt
```

Ela mostra, por mês, receitas, despesas, itens pagos e destinos, mais os totais do modelo, compras, conquistas,
a contagem de linhas de cada tabela e, no bloco `md5`, uma "impressão digital" do conteúdo de cada tabela
(se qualquer valor mudar, a impressão digital muda).

Confira também que o teste ficou igual à produção:

```bash
psql "$PROD" -At -F '|' -f "$REPO/supabase/tests/conferencia.sql" > prod-hoje.txt
diff prod-hoje.txt antes.txt && echo IDENTICO
```

**Esperado:** `IDENTICO`. (Se alguém usou o site de produção entre o Passo 3 e agora, refaça o Passo 3.)

## Passo 4.1 — A estrutura do teste é igual à de produção?

O ensaio só vale se o banco de teste for igual ao de produção também por dentro (tabelas, regras de segurança,
gatilhos, donos). Exporte só a estrutura de `public` dos dois e compare:

```bash
pg_dump "$PROD"  --schema-only --schema=public --file=esquema-producao.sql
pg_dump "$TESTE" --schema-only --schema=public --file=esquema-teste.sql
grep -v -e '^--' -e '^SET ' -e '^\\restrict' -e '^\\unrestrict' esquema-producao.sql > esquema-producao.txt
grep -v -e '^--' -e '^SET ' -e '^\\restrict' -e '^\\unrestrict' esquema-teste.sql    > esquema-teste.txt
diff esquema-producao.txt esquema-teste.txt && echo ESTRUTURA IGUAL
```

(O `grep` tira só comentários, linhas `SET` de configuração da exportação e as linhas `\restrict`, que mudam a
cada exportação.)

**Esperado:** `ESTRUTURA IGUAL`. Se aparecer qualquer diferença (uma política, gatilho ou coluna a mais em
produção, por exemplo criada pelo Dashboard), **pare** e mande a saída do `diff` para quem está com você:
a migração foi testada para a estrutura do repositório, não para a que está diferente.
Guarde o `esquema-producao.txt`: ele é usado de novo no Passo 7.

## Passo 5 — Aplicar 0007 e 0008 no teste

**Antes de aplicar**, faça um teste de armadilha: no site local (versão antiga), abra o **mês seguinte ao atual**
e **edite o valor de um item** (por exemplo, mude a Gasolina para um valor diferente do modelo). Rode a conferência
**depois** dessa edição e guarde como `antes.txt` (refaça o primeiro comando do Passo 4). Assim, se a migração
sobrescrevesse meses futuros já editados, a conferência acusaria a diferença.

1. SQL Editor do teste: cole e rode `0007_spaces.sql`. Tem de terminar em *Success* (sem erro).
2. Logo em seguida, cole e rode `0008_space_months.sql`.
3. Rode a conferência de novo (a edição do mês seguinte tem de continuar lá), guardando em **`depois.txt`**, e compare:
   ```bash
   psql "$TESTE" -At -F '|' -f "$REPO/supabase/tests/conferencia.sql" > depois.txt
   diff antes.txt depois.txt && echo IDENTICO
   ```
   **Esperado: nenhuma diferença** (`IDENTICO`). Qualquer diferença = parar e avisar; não vá para produção.
4. Confira as regras de segurança:
   ```bash
   psql "$TESTE" -v ON_ERROR_STOP=1 -f "$REPO/supabase/tests/conferencia_rls.sql"
   ```
   (ou cole o arquivo no SQL Editor do teste). **Esperado:** uma linha `RLS OK`. Se aparecer `ERROR: RLS: ...`,
   pare e avise: a mensagem diz o que falta ou o que sobra.
5. Confira que o espaço nasceu: `select kind, count(*) from public.spaces group by kind;` → `couple | 1`.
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

Escolha um horário calmo. Tenha à mão: este roteiro, o terminal na pasta `~/caju-migracao` (com `REPO` e `PROD`
definidos, veja o Passo 0), o rollback e o botão de deploy da API.

1. **Backup obrigatório (não pule).** O plano gratuito do Supabase **não tem backup automático**, e o script de
   rollback **não recupera dados sobrescritos** (ele só desfaz regras e funções). Faça agora, imediatamente antes
   de aplicar, os dois arquivos (cada comando pede a senha de produção):
   ```bash
   # Estrutura + dados de public
   pg_dump "$PROD" --schema=public --no-owner --no-privileges --file=backup-producao-antes-etapa1.sql
   # Só os dados, no mesmo formato do Passo 3.1 (é o que se carrega de volta se for preciso)
   pg_dump "$PROD" \
     --data-only --column-inserts --rows-per-insert=100 --no-owner --no-privileges \
     --table=public.people --table=public.template_items --table=public.template_allocations \
     --table=public.months --table=public.month_items --table=public.month_allocations \
     --table=public.shopping_items --table=public.achievements \
     --file=dados-producao-antes-etapa1.sql
   ls -l backup-producao-antes-etapa1.sql dados-producao-antes-etapa1.sql   # os dois maiores que zero
   grep -c "^INSERT" dados-producao-antes-etapa1.sql                        # maior que zero
   ```
   O `auth` (contas e senhas) o Supabase já preserva e a migração não o altera; por isso fica fora do backup.
   Guarde os dois arquivos fora do git. **Só siga para o item 2 com os dois backups feitos e conferidos.**
2. **Estrutura ainda igual à do ensaio:**
   ```bash
   pg_dump "$PROD" --schema-only --schema=public --file=esquema-producao-agora.sql
   grep -v -e '^--' -e '^SET ' -e '^\\restrict' -e '^\\unrestrict' esquema-producao-agora.sql > esquema-producao-agora.txt
   diff esquema-producao.txt esquema-producao-agora.txt && echo ESTRUTURA IGUAL
   ```
   **Esperado:** `ESTRUTURA IGUAL` (compara com o arquivo do Passo 4.1). Se mudou, pare e avise.
3. **Conferência antes:**
   ```bash
   psql "$PROD" -At -F '|' -f "$REPO/supabase/tests/conferencia.sql" > prod-antes.txt
   ```
4. **Aplicar:** no SQL Editor de produção, cole e rode `0007_spaces.sql`; **imediatamente** cole e rode
   `0008_space_months.sql`. As duas têm de dar *Success*.
5. **Depois:**
   ```bash
   psql "$PROD" -At -F '|' -f "$REPO/supabase/tests/conferencia.sql" > prod-depois.txt
   diff prod-antes.txt prod-depois.txt && echo IDENTICO
   psql "$PROD" -v ON_ERROR_STOP=1 -f "$REPO/supabase/tests/conferencia_rls.sql"
   ```
   **Esperado:** `IDENTICO` e `RLS OK`.
   Cheque também `select name, user_id is not null as ligada from public.people;` → as duas `true`
   (se alguma estiver `false`, a pessoa não consegue entrar — resolva ou faça o rollback).
6. **Deploy da API** (branch com a Tarefa 4) em seguida. O site (web) não muda nesta etapa.
7. Abra o site em produção como Caio: meses e totais iguais aos de antes; a Júlia também confirma o dela.

Entre o item 4 e o deploy da API, a API antiga continua funcionando com o banco novo: com as pessoas ligadas às
contas (item 5), ela abre mês, lê e grava normalmente. Não é preciso correr, mas faça o deploy no mesmo horário,
para não deixar a produção com a API antiga por dias.

## Se algo der errado

O arquivo `supabase/rollback/0007_0008_rollback.sql` devolve o banco ao comportamento anterior:
remove as políticas novas, recria as antigas (de `0001` e `0005`), restaura `current_person_id()` por e-mail,
`ensure_month` e os gatilhos do modelo (de `0004`) e o `unique (ref_month)` em `months`.
As colunas e tabelas novas (`spaces`, `space_id`, `user_id`, `starts_on`) **ficam** — não atrapalham a API antiga.
Também ficam as ligações por espaço entre tabelas (com um espaço só, elas não mudam nada).
As cores continuam como texto (a API antiga só usa `blue`, `pink` e `ink`).

**Quando vale:** só logo depois de aplicar em produção, enquanto só existe o espaço do casal (na etapa 1 não dá para
criar outro). Se já existisse outro espaço com mês repetido, o rollback falharia (sem mudar nada) por causa do `unique (ref_month)`.

Como usar:
1. Cole todo o `0007_0008_rollback.sql` no SQL Editor de produção e rode. Tem de dar *Success*.
2. Volte o deploy da API para a versão anterior (Vercel → Deployments → versão antiga → *Promote to Production* / *Redeploy*).
3. Rode `conferencia.sql` de novo e compare com `prod-antes.txt`: tem de ser idêntico.
   ```bash
   psql "$PROD" -At -F '|' -f "$REPO/supabase/tests/conferencia.sql" > prod-rollback.txt
   diff prod-antes.txt prod-rollback.txt && echo IDENTICO
   ```
4. Abra o site como Caio e abra um mês novo para confirmar que tudo voltou.

**Se a conferência mostrar dados diferentes** (no item 5 do Passo 7 ou depois do rollback): o rollback não
devolve dados. Não use o site, não tente consertar à mão e fale com quem está com você, levando os dois
arquivos do item 1 do Passo 7 (`backup-producao-antes-etapa1.sql` e `dados-producao-antes-etapa1.sql`) e
os `.txt` da conferência.

O rollback foi testado no Postgres local (`supabase/tests/90_rollback_test.sql`): depois dele o `ensure_month`
volta a funcionar por e-mail, os totais do modelo fecham (receitas 6.550,00 · despesas 3.661,89), as compras
continuam legíveis e a conferência sai idêntica à de antes do rollback.

Ao terminar (deu certo ou não), apague a pasta `~/caju-migracao` só depois de ter certeza de que não vai mais
precisar dos backups.
