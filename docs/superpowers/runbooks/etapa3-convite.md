# Etapa 3: roteiro do convite por link (migração 0010)

A 0010 só **acrescenta** coisas: a tabela `invites` e funções novas. Ela não mexe em dado nenhum que já existe.

## Ordem

A mesma da etapa 2:
1. 0010 na produção;
2. juntar o branch ao `main` (a Vercel publica a API e o site juntos);
3. conferir.

O site e a API que estão no ar hoje não usam nada da 0010, então podem conviver com ela.

## Passos

1. `conferencia.sql` antes da 0010.
2. Aplicar a `0010_invites.sql`. Ela tem `begin; … commit;`.
3. `conferencia.sql` depois: tem de dar **idêntica**.
4. `conferencia_rls.sql`: tem de dar `RLS OK`.
5. Conferir que só `invite_info` pode ser chamada sem login e que ninguém da API tem acesso direto à tabela.
   Esta consulta tem de voltar **vazia**:
   ```sql
   select 'tabela' from information_schema.role_table_grants
    where table_name = 'invites' and grantee in ('anon','authenticated')
   union all
   select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('create_invite','revoke_invite','pending_invites','accept_invite','my_space_if_creator')
      and has_function_privilege('anon', p.oid, 'execute');
   ```
6. Juntar ao `main` e conferir:
   - `/health` responde;
   - o Caio entra;
   - um casal de teste gera o convite, aceita, e depois é apagado:
     ```sql
     delete from public.spaces where id = …;
     delete from auth.users where email like 'teste+%@example.com';
     ```

O ensaio no `caju-teste` foi feito em 17/12/2026:
- conferência `RLS OK`;
- um casal criou o convite e a convidada entrou com a própria senha e outra cor;
- o link usado não abre de novo;
- quem convidou passou a ver a outra pessoa só para leitura.

## Freio

Para tirar o convite do ar sem mexer em dados, revogue a execução das funções de convite:
```sql
revoke execute on function public.create_invite(uuid), public.accept_invite(text,text,text) from authenticated;
```
Para desfazer a 0010 inteira, rode `drop table public.invites cascade` e os `drop function` das 6 funções.
A 0010 não liga pessoas a espaços sozinha: quem já entrou por convite continua no espaço.
