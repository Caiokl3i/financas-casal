# Etapa 4: de sozinho para casal (migração 0011)

## O que a 0011 faz

A 0011 só cria a função `add_person(nome, cor, mês de início)`. Ela não mexe em dados que já existem.

Quem pode usar: quem criou um espaço sozinho. A função:
- cria a segunda pessoa com `starts_on` no mês escolhido;
- passa o espaço para casal.

Por que os meses antigos ficam com uma coluna só: a abertura de mês e a cópia do modelo fixo já respeitam o `starts_on` de cada pessoa desde a 0008. Por isso, os meses antes do escolhido continuam com uma coluna.

## Ordem

A mesma das etapas anteriores:
1. 0011 na produção;
2. juntar o branch ao `main`;
3. conferir.

## Passos

1. `conferencia.sql` antes.
2. Aplicar a `0011_add_person.sql`.
3. `conferencia.sql` depois: tem de dar idêntica.
4. `conferencia_rls.sql` → `RLS OK`.
5. Conferir que `anon` não executa `add_person`:
   ```sql
   select has_function_privilege('anon', 'public.add_person(text, text, date)', 'execute');
   ```
   Tem de dar `false`.
6. Juntar ao `main` e testar com uma conta sozinha de teste:
   - adicionar uma pessoa a partir do mês seguinte;
   - o mês atual continua com 1 coluna;
   - o mês seguinte tem 2 colunas;
   - aparece "Convidar [nome]".

   Depois apague a conta de teste.

O ensaio no `caju-teste` foi feito em 17/12/2026 e saiu como descrito no passo 6.
