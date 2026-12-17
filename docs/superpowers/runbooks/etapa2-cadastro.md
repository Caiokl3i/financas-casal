# Etapa 2: roteiro do cadastro aberto (migração 0009)

**O que muda:**
- Qualquer pessoa pode criar conta, montar o próprio espaço (sozinha ou em casal) e escolher nomes e cores.
- Cada espaço só enxerga os próprios dados. Isso já valia desde a etapa 1 e foi testado de novo com estranhos.

**O que não muda:** o que o Caio e a Júlia veem: as mesmas cores azul e rosa, os mesmos totais e os mesmos meses.

**Arquivos:**

| Arquivo | Para quê |
|---|---|
| `supabase/migrations/0009_signup.sql` | a migração; tem `begin; … commit;`, então roda inteira ou não muda nada |
| `supabase/tests/conferencia.sql` | só leitura: totais e md5 de cada tabela, para comparar antes e depois |
| `supabase/tests/conferencia_rls.sql` | só leitura: mostra `RLS OK` ou para com erro |

## A ordem importa

Na Vercel, os dois projetos (`financas-casal-api` e `financas-casal-web`) publicam **juntos** a cada push no
`main`. Por isso, a ordem é:

1. **0009 na produção primeiro.** A API e o site que estão no ar hoje continuam funcionando com a 0009:
   - o guard procura a pessoa por `user_id`;
   - os e-mails do Caio e da Júlia continuam na tabela;
   - só o "Primeiro acesso" deixa de existir, e ninguém mais precisa dele.
2. **Depois, juntar o branch ao `main`.** A API nova e o site novo sobem juntos.
3. **Depois, os ajustes de login no Supabase** (Passo 4).

Se fizer ao contrário (site novo antes da 0009), o botão "Criar conta" dá erro, porque o bloqueio de
cadastro ainda existe.

## Passo 1: ensaio no projeto de teste (`caju-teste`)

Já feito em 17/12/2026:
- `conferencia.sql` deu idêntica antes e depois da 0009, e `conferencia_rls.sql` deu `RLS OK`.
- Nenhuma tabela ficou com TRUNCATE, TRIGGER ou REFERENCES para `anon` ou `authenticated`.
- Ponta a ponta, com a API e o site locais:
  - conta de casal Verde/Roxo e conta sozinha Amarela, com uma coluna e textos no singular;
  - renomear a outra pessoa em Ajustes;
  - "Mês anterior" travado no primeiro mês;
  - o Caio do teste com os mesmos totais e com a Júlia só para leitura em Ajustes.

## Passo 2: 0009 na produção

1. `conferencia.sql` na produção. Guarde o resultado ("antes").
2. Rode a `0009_signup.sql` inteira.
3. Rode `conferencia.sql` de novo ("depois"). O resultado tem de ser **idêntico** ao "antes".
4. Rode `conferencia_rls.sql`. Tem de dar `RLS OK`.
5. Confira que nenhuma tabela ficou com permissões perigosas. Esta consulta tem de voltar **vazia**:
   ```sql
   select c.relname, r.rolname
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   cross join (values ('anon'), ('authenticated')) r(rolname)
   where n.nspname = 'public' and c.relkind in ('r','p')
     and (has_table_privilege(r.rolname, c.oid, 'truncate')
       or has_table_privilege(r.rolname, c.oid, 'trigger')
       or has_table_privilege(r.rolname, c.oid, 'references'));
   ```

## Passo 3: juntar ao `main` e publicar

Junte o branch ao `main`. A Vercel publica a API e o site. Depois confira:
- `GET https://financas-casal-api-two.vercel.app/health` responde `{"ok":true}`;
- o Caio entra no site e vê tudo como antes.

## Passo 4: ajustes de login no Supabase

Em Authentication → Sign In / Providers → Email, ou pela Management API com
`PATCH /v1/projects/{ref}/config/auth`:

| Ajuste | Valor |
|---|---|
| Confirm email (`mailer_autoconfirm`) | desligado (autoconfirm = `true`) |
| Allow new users to sign up (`disable_signup`) | `false` |
| Minimum password length (`password_min_length`) | `8` |
| Anonymous sign-ins | desligado |

## Passo 5: conferir na produção

1. Crie uma conta de teste, monte um espaço e confira que só ela aparece.
2. Apague a conta de teste por SQL (troque o e-mail):
   ```sql
   begin;
   delete from public.spaces where id = (
     select space_id from public.people where user_id = (select id from auth.users where email = 'EMAIL'));
   delete from auth.users where email = 'EMAIL';
   commit;
   ```
   Apagar o espaço apaga em cascata as pessoas, os meses e os itens dele. Isso foi ensaiado no `caju-teste`
   em 17/12/2026.

## Freio de emergência

A 0009 não tem script de volta: depois que estranhos criam espaços, voltar atrás apagaria dados deles. Se
algo der errado com o cadastro aberto:
- **Feche o cadastro** com `disable_signup = true` (Passo 4). Quem já tem conta continua entrando.
- **Volte o site e a API** pela Vercel (Instant Rollback do deploy anterior).
