# Etapa 2 — Cadastro aberto, "Montar meu espaço" e cores: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (ou superpowers:executing-plans) para executar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Objetivo:** qualquer pessoa cria conta com e-mail e senha, monta o próprio espaço (sozinho ou casal, com nomes e cores) e usa o CaJu com 1 ou 2 colunas, sem ver dados de ninguém.

**Arquitetura:**
- **Banco:** uma migração nova (`0009_signup.sql`) abre o cadastro (remove `guard_signup`, `first_access` e `link_person_on_signup`). Ela cria a função `create_space()` (`security definer`) e deixa cada pessoa editar só nome e cor, por regra RLS + permissão por coluna.
- **API:** o `AuthGuard` passa a aceitar usuário logado sem espaço só nas rotas de "montar espaço". `GET /me` diz se o usuário tem espaço. Rotas novas: `POST /spaces` e `PATCH /people/:id`.
- **Site:** login novo (Entrar / Criar conta), tela "Montar meu espaço", tela "Ajustes", paleta de 6 cores via variáveis CSS e textos no singular para quem está sozinho.

**Tecnologias:** Postgres (Supabase), NestJS + supabase-js + class-validator, React 19 + TanStack Query + react-router, Vitest. Teste de banco com `bash supabase/tests/run.sh`.

**Spec:** `docs/superpowers/specs/2026-12-16-espacos-sozinho-e-casal-design.md` (seções 5.1, 5.4, 5.5, 6, 8 e 9.2).

## Restrições globais

- **Sem confirmação de e-mail por enquanto.** O "Confirm email" do Supabase fica desligado: quem cria a conta entra na hora.
- **Nenhuma chave *service role*** na Vercel. Poder extra só via funções `security definer` com `set search_path = ''`.
- **Migrações:** `0001`–`0008` já estão em produção e **não são editadas**. Tudo novo vai em `0009`.
- **`people.email` não é removida nesta etapa,** porque a API da etapa 1 ainda a lê. Ela vira opcional e deixa de ser usada pelo código novo.
- **Paleta** (valor no banco → cor, cor suave, texto sobre a cor):
  - `blue` → `#2B50FF`, `#DCE3FF`, `#FFFFFF`
  - `pink` → `#FF5CA3`, `#FFE0EE`, `#0A0A0A`
  - `green` → `#00B37E`, `#D6F5EA`, `#0A0A0A`
  - `orange` → `#FF7A1A`, `#FFE6D4`, `#0A0A0A`
  - `purple` → `#7B4DFF`, `#E6DDFF`, `#FFFFFF`
  - `yellow` → `#FFC400`, `#FFF3CC`, `#0A0A0A`
  - Destinos da sobra usam a paleta + `ink` (`#0A0A0A`, texto `#F4F3EE`).
- **Duas pessoas do mesmo espaço nunca têm a mesma cor.**
- **Nomes de pessoa:** 1 a 40 caracteres depois de tirar espaços das pontas.
- **Senha:** mínimo de 8 caracteres.
- **Visual de quem já usa (Caio e Júlia, azul e rosa):** tem de ficar idêntico ao de hoje.
- **Textos:** em português, sem citar "Caio" ou "Júlia" em nenhum lugar do código ou da tela.

## Foco da revisão

1. **Clique duplo em "Criar meu espaço":** a segunda chamada falha com conflito, e o site ainda leva a pessoa ao espaço criado, sem mostrar erro. *(testes nas Tarefas 1, 2 e 5)*
2. **Mesma cor para as duas pessoas:** recusado com a mensagem "As duas pessoas precisam de cores diferentes". *(testes nas Tarefas 1 e 5)*
3. **Conta criada sem espaço abrindo `/m/AAAA-MM` ou chamando `/months/...`:** a API responde 403 "Monte seu espaço primeiro" e o site leva a pessoa a `/montar`. *(testes nas Tarefas 2 e 5)*
4. **Tentar renomear a outra pessoa do casal quando ela já tem conta:** nada muda. *(teste na Tarefa 1)*
5. **Criar conta com um e-mail que já existe:** mensagem "Este e-mail já tem conta. Use Entrar." *(teste na Tarefa 5)*

---

### Task 1 (Tarefa 1): Banco — cadastro aberto e `create_space` (`0009_signup.sql`)

**Arquivos:**
- Criar: `supabase/migrations/0009_signup.sql`, `supabase/tests/30_signup_test.sql`
- Modificar: `supabase/tests/conferencia_rls.sql`, para incluir a política nova de `people` no conjunto esperado.

**Interfaces:**
- **Consome:** `spaces`, `people` (`space_id`, `user_id`, `starts_on`, `color`), `current_space_id()` e `current_ref_month()`, todos da etapa 1.
- **Remove:**
  - gatilho e função `guard_signup`;
  - função `first_access(text, text)`;
  - gatilho e função `link_person_on_signup`.
- **Altera `people.email`:** vira `drop not null`. O `unique` e o `check (email = lower(email))` continuam.
- **Produz `public.create_space(p_kind public.space_kind, p_my_name text, p_my_color text, p_partner_name text default null, p_partner_color text default null) returns uuid`:**
  - `security definer`, com `execute` só para `authenticated`.
  - Erros (`22023`): `auth.uid()` nulo → `42501` "não autorizado"; usuário já ligado a uma pessoa → `23505` "Você já tem um espaço"; nomes fora de 1–40 após `btrim` → "Nome precisa ter de 1 a 40 letras"; casal sem parceiro, ou sozinho com parceiro → "Dados do casal incompletos"; cores iguais → "As duas pessoas precisam de cores diferentes"; cor fora da paleta → erro do `check` já existente (`23514`).
  - Cria:
    - `spaces(kind, created_by = auth.uid())`;
    - a pessoa da própria conta: `position 0`, `user_id = auth.uid()`, `email = lower(auth.jwt()->>'email')`, `starts_on = current_ref_month()`;
    - se for casal, a outra pessoa: `position 1`, `user_id null`, `email null`, mesmo `starts_on`.
  - Devolve o id do espaço.
- **Produz permissão de edição em `people`:**
  - `revoke update on public.people from authenticated; grant update (name, color) on public.people to authenticated;`
  - Política `people_edit_self_or_pending`, `for update to authenticated`: `using` e `with check` = `space_id = (select public.current_space_id()) and (user_id = (select auth.uid()) or user_id is null)`.
  - Check novo em `people`: `char_length(btrim(name)) between 1 and 40`, com `not valid` + `validate`.

- [ ] **Passo 1: Escrever `30_signup_test.sql`.**
  - Usuários sem pessoa ligada: "Bia" (`…b1b1`) e "Edu" (`…e1e1`), inseridos em `auth.users`. Isso agora tem de funcionar sem bloqueio, o que prova que o cadastro está aberto.

  Asserções, agindo como cada usuário:
  - **a)** Bia: `create_space('couple','Bia','green','Cris','purple')` devolve um id. Ela vê 2 pessoas: Bia, com `user_id` dela e `starts_on = current_ref_month()`, e Cris, com `user_id` nulo.
  - **b)** Bia chama `create_space` de novo → `23505`, e continua com 1 espaço só.
  - **c)** Edu: `create_space('couple','Edu','blue','Fê','blue')` → `22023`, e não cria espaço.
  - **d)** Edu: `create_space('solo','  ','blue')` → `22023`.
  - **e)** Edu: `create_space('solo','Edu','blue','Fê','pink')` → `22023`.
  - **f)** Edu: `create_space('solo','Edu','blue')` funciona e cria 1 pessoa, de cor `blue`. A cor só precisa ser única dentro do espaço.
  - **g)** Bia: `update people set name='Cristina' where name='Cris'` → 1 linha.
  - **h)** Bia: `update people set color='green'` na Cris → `23505` (cor repetida).
  - **i)** Bia: `update people set starts_on='2020-01-01'` → `42501` (coluna sem permissão).
  - **j)** Edu: `update people set name='x'` na pessoa da Bia → 0 linhas.
  - **k)** Como superusuário, ligar a Cris a um usuário novo. Depois disso, a Bia tenta `update people set name='y'` na Cris → 0 linhas.
  - **l)** `select public.first_access('a@b.c','12345678')` → função inexistente (`42883`).
  - **m)** Anon: `select public.create_space(...)` → `42501`.
- [ ] **Passo 2: Rodar `bash supabase/tests/run.sh supabase/tests/30_signup_test.sql`.** Esperado: falha, porque `create_space` ainda não existe.
- [ ] **Passo 3: Escrever `0009_signup.sql`** em `begin; … commit;` e atualizar `conferencia_rls.sql`, que passa a esperar 10 políticas, incluindo `people|people_edit_self_or_pending|UPDATE`.
- [ ] **Passo 4: Rodar `bash supabase/tests/run.sh`.** Esperado: todos `OK`. Se um teste antigo usar `first_access` ou `guard_signup`, ajustar a preparação dele (inserir direto em `auth.users`) sem mudar o que ele verifica.
- [ ] **Passo 5: Commit**: "Cadastro aberto: create_space e edição de nome e cor".

---

### Task 2 (Tarefa 2): API — usuário sem espaço, `/me`, `POST /spaces`, `PATCH /people/:id`

**Arquivos:**
- Criar: `apps/api/src/common/space.ts`, `apps/api/src/common/space.spec.ts`, `apps/api/src/dto.spec.ts`
- Modificar: `apps/api/src/auth.ts`, `apps/api/src/controllers.ts`, `apps/api/src/dto.ts`, `apps/api/src/budget.service.ts` (ou um `space.service.ts` novo, se ficar mais limpo), `apps/api/src/app.module.ts`

**Interfaces:**
- **Consome:** `create_space` e a regra de edição de `people` (Tarefa 1); `PersonColor` e `DestColor` de `common/people.ts` (etapa 1).
- **Produz em `common/people.ts`:** `export const PERSON_COLORS: readonly PersonColor[] = ['blue','pink','green','orange','purple','yellow']` e `DEST_COLORS = [...PERSON_COLORS, 'ink']`.
- **Produz em `auth.ts`:**
  - `export const NoSpace = () => SetMetadata('noSpace', true)`.
  - O `AuthGuard` busca a pessoa por `user_id`. Sem pessoa:
    - rota com `@NoSpace()` → passa, com `req.person = null`;
    - senão → `403 'Monte seu espaço primeiro'`.
  - O cache só guarda resultado com pessoa.
  - `export function forgetToken(token: string): void`, que limpa o cache daquele token.
  - `Ctx.person` passa a ser `Person | null`. As rotas sem `@NoSpace` continuam recebendo `Person`.
- **Produz em `common/space.ts`:** `export function meView(user: { id: string; email: string | null }, person: Person | null, space: { id: string; kind: 'solo' | 'couple' } | null): MeView` e a interface `MeView = { email: string | null; person: { id; name; color } | null; space: { id; kind } | null }`.
- **Rotas:**
  - `GET /me` (`@NoSpace`) → `MeView`. O espaço vem de `spaces` (RLS: só o próprio).
  - `POST /spaces` (`@NoSpace`), corpo `CreateSpaceDto { kind: 'solo'|'couple'; me: PersonInputDto; partner?: PersonInputDto }`, com `PersonInputDto { name: string (trim, 1–40); color: PersonColor }` → chama `rpc('create_space', …)`, faz `forgetToken` e responde `201 { spaceId }`. Erro `23505` → `409 'Você já tem um espaço'` (o `raise()` já mapeia `23505` para 409).
  - `PATCH /people/:id`, corpo `UpdatePersonDto { name?; color? }` → `update` com `.select()`. Sem linhas → `404 'Pessoa não encontrada'`. Cor repetida → 409 com a mensagem "Essa cor já é da outra pessoa".
  - `GET /people` continua.
  - **Removidos:** `POST /auth/first-access` e `FirstAccessDto`.
  - `CreateAllocationDto` e `UpdateAllocationDto` aceitam `DEST_COLORS`.

- [ ] **Passo 1: Escrever os testes.**
  - **`space.spec.ts`:** `meView` com pessoa e espaço monta o objeto; sem pessoa → `{ email, person: null, space: null }`.
  - **`dto.spec.ts`** (com `plainToInstance` + `validate`):
    - `CreateSpaceDto` `couple` sem `partner` → inválido;
    - `me.name` com `'  '` → inválido;
    - `me.name` com 41 letras → inválido;
    - `color: 'red'` → inválido;
    - `solo` com `partner` → inválido;
    - `couple` válido → sem erros;
    - `CreateAllocationDto` com `color: 'green'` → válido, com `color: 'ink'` → válido.
- [ ] **Passo 2: Rodar `cd apps/api && npm test`.** Esperado: falha (módulos inexistentes).
- [ ] **Passo 3: Implementar** conforme as interfaces. Regra cruzada do DTO: `couple` exige `partner`, `solo` proíbe. Usar `@ValidateIf` / `@IsDefined` / `@IsEmpty` do class-validator. Cores iguais ficam para o banco (Tarefa 1), e a mensagem do banco chega ao site.
- [ ] **Passo 4: Rodar `cd apps/api && npm test && npm run build`.** Esperado: tudo passa.
- [ ] **Passo 5: Commit**: "API: montar espaço, /me com espaço e edição de nome e cor".

---

### Task 3 (Tarefa 3): Site — paleta de cores e colunas para 1 ou 2 pessoas

**Arquivos:**
- Criar: `apps/web/src/lib/palette.ts`, `apps/web/src/lib/palette.test.ts`, `apps/web/src/components/ColorPicker.tsx`
- Modificar: `apps/web/src/styles/global.css`, `apps/web/src/components/Board.tsx`, `apps/web/src/components/MonthOverview.tsx`, `apps/web/src/lib/api.ts` (tipos)

**Interfaces:**
- **Produz em `palette.ts`:**
  - `export type PersonColor = 'blue'|'pink'|'green'|'orange'|'purple'|'yellow'`;
  - `export type DestColor = PersonColor | 'ink'`;
  - `export const PALETTE: Record<DestColor, { name: string; hex: string; soft: string; on: string }>`, com os valores das Restrições globais e os nomes "Azul", "Rosa", "Verde", "Laranja", "Roxo", "Amarelo" e "Preto";
  - `export const PERSON_COLORS: PersonColor[]` (na ordem acima);
  - `export function contrast(a: string, b: string): number` (razão WCAG).
- **CSS:** cada classe de cor (`.blue`, `.pink`, `.green`, `.orange`, `.purple`, `.yellow`, `.ink`) só define as variáveis `--c`, `--c-soft` e `--c-on`. As regras que hoje repetem `.blue`/`.pink` passam a usar essas variáveis. Exemplos:
  - `.card.person { box-shadow: 6px 6px 0 var(--c) }`;
  - `.person header { background: var(--c); color: var(--c-on) }`;
  - linha clicável, checkbox marcado, `.pill.<cor>`, `.tile`, `.dot`, `.sw`, `.split` e `.dest`.

  As classes de destino `p/b/k` são trocadas pelo próprio nome da cor. `.big.in` e `.big.out` (resumo do mês) não mudam: são cores do app, não das pessoas.
- **`.pair.solo`:** uma coluna só, com `max-width: 560px`. Fica em `Board.tsx` quando `people.length === 1`. A frase "Juntos entram/saem" vira "Entram"/"Saem" quando há só uma pessoa.
- **`ColorPicker`:** `props { value: PersonColor; onChange(c: PersonColor): void; taken?: PersonColor[]; label: string }`. Grupo de bolinhas `role="radiogroup"`, uma por cor. Cor em `taken` fica desabilitada, com `aria-label` "Verde (já escolhida)".
- O seletor de cor dos destinos em `Board.tsx` passa a mostrar a paleta inteira + preto. O placeholder vira "Nome (ex.: Reserva)". Somem os comentários com nomes de pessoas.

- [ ] **Passo 1: Escrever `palette.test.ts`.**
  - Para cada cor, `contrast(hex, on) >= 4.5`, com uma exceção: `pink` e `blue` mantêm os pares atuais, que já estão em produção. Para eles basta `>= 3`, e o teste registra isso num comentário.
  - `PERSON_COLORS` tem 6 itens, sem `ink`.
  - `PALETTE.blue.hex === '#2B50FF'` e `PALETTE.pink.hex === '#FF5CA3'`.
- [ ] **Passo 2: Rodar `cd apps/web && npm test`.** Esperado: falha. Se o teste de listas falhar por falta de `VITE_SUPABASE_*` (problema antigo), rodar com essas variáveis apontando para valores falsos, por exemplo `VITE_SUPABASE_URL=http://x VITE_SUPABASE_PUBLISHABLE_KEY=x npm test`.
- [ ] **Passo 3: Implementar** `palette.ts`, o CSS, `ColorPicker`, `Board.tsx` e `MonthOverview.tsx`.
- [ ] **Passo 4: Conferir o visual.**
  - Rodar `npm run build`.
  - Tirar screenshot com Playwright de `vite preview` numa página de demonstração temporária: um `PersonCard` azul e um rosa, além dos destinos `blue`, `pink` e `ink`, antes e depois da mudança. Fazer o mesmo para as cores novas.
  - Para azul e rosa, comparar as imagens: elas têm de ser iguais em pixels.
  - Não commitar a página temporária. Anexar as imagens ao relatório.
- [ ] **Passo 5: Commit**: "Paleta de 6 cores e quadro com uma ou duas colunas".

---

### Task 4 (Tarefa 4): Site — textos para quem está sozinho ou em casal

**Arquivos:**
- Criar: `apps/web/src/lib/copy.ts`, `apps/web/src/lib/copy.test.ts`
- Modificar: `apps/web/src/pages/BoardPage.tsx`, `apps/web/src/pages/ListsPage.tsx`, `apps/web/src/styles/global.css` (só o comentário do topo e o comentário "Duas colunas"), `apps/web/src/lib/api.ts` e `apps/web/src/lib/lists.ts` (só comentários)

**Interfaces:**
- **Consome:** `useMe()` da Tarefa 5. Até ela existir, as páginas recebem `kind` por prop com padrão `'couple'`. A Tarefa 5 liga isso ao `useMe`.
- **Produz `export type SpaceKind = 'solo'|'couple'`** e `export function copy(kind: SpaceKind)`, que devolve um objeto com estas chaves. A forma "casal" é o texto atual, a forma "sozinho" é a nova:

  | Chave | Casal | Sozinho |
  |---|---|---|
  | `monthTitle` | "Nosso dinheiro do mês" | "Meu dinheiro do mês" |
  | `monthLede` | "Quanto entra, quanto sai e o que fazemos com o que sobra." | "Quanto entra, quanto sai e o que faço com o que sobra." |
  | `templateTitle` | "Nosso modelo fixo" | "Meu modelo fixo" |
  | `wantToBuy` | "Queremos comprar" | "Quero comprar" |
  | `bought` | "Já compramos" | "Já comprei" |
  | `wantToAchieve` | "Queremos conquistar" | "Quero conquistar" |
  | `achieved` | "Já conquistamos" | "Já conquistei" |
  | `achievedConfirm` | "Sim, conquistamos!" | "Sim, conquistei!" |
  | `achievedPlaceholder` | "O que conquistamos?" | "O que conquistei?" |
  | `goalPlaceholder` | "O que queremos conquistar?" | "O que quero conquistar?" |
  | `firstGoal` | "Anotem a primeira meta de vocês" | "Anote sua primeira meta" |

  Qualquer outro texto do site no plural "nós" que o implementador encontrar entra na mesma tabela, com as duas formas.

- [ ] **Passo 1: Escrever `copy.test.ts`.**
  - As duas formas têm as mesmas chaves.
  - `copy('solo').bought === 'Já comprei'`.
  - `copy('couple').bought === 'Já compramos'`.
  - Nenhum valor contém "Caio" ou "Júlia".
- [ ] **Passo 2: Rodar `npm test`.** Esperado: falha.
- [ ] **Passo 3: Implementar** `copy.ts` e trocar os textos fixos das páginas por `copy(kind)`.
- [ ] **Passo 4: Rodar `npm test && npm run build`** e `grep -rn "Caio\|Júlia" apps/web/src apps/api/src`. Esperado: o teste e o build passam, e o grep não encontra nada.
- [ ] **Passo 5: Commit**: "Textos no singular para quem usa sozinho".

---

### Task 5 (Tarefa 5): Site — Criar conta, Montar meu espaço e Ajustes

**Arquivos:**
- Criar: `apps/web/src/pages/SetupPage.tsx`, `apps/web/src/pages/SettingsPage.tsx`, `apps/web/src/lib/account.ts`, `apps/web/src/lib/account.test.ts`
- Modificar: `apps/web/src/pages/LoginPage.tsx`, `apps/web/src/App.tsx`, `apps/web/src/lib/hooks.ts`, `apps/web/src/lib/api.ts`, `apps/web/src/components/TopBar.tsx`, e as páginas que recebem `kind` (Tarefa 4)

**Interfaces:**
- **Consome:** `GET /me` → `MeView`, `POST /spaces` e `PATCH /people/:id` (Tarefa 2); `ColorPicker`, `PALETTE` e `PERSON_COLORS` (Tarefa 3); `copy(kind)` (Tarefa 4).
- **Produz em `account.ts`:**
  - `export function authErrorMessage(err: { message: string; code?: string } ): string`. Mensagens:
    - `user_already_exists` ou mensagem com "already registered" → "Este e-mail já tem conta. Use Entrar.";
    - credenciais inválidas → "E-mail ou senha errados.";
    - senha fraca → "A senha precisa ter pelo menos 8 caracteres.";
    - qualquer outro erro → a própria mensagem.
  - `export interface SetupForm { kind: 'solo'|'couple'; myName: string; myColor: PersonColor; partnerName: string; partnerColor: PersonColor }`.
  - `export function validateSetup(f: SetupForm): string | null`, que devolve a primeira mensagem de erro ou `null`. Mensagens:
    - "Escreva seu nome";
    - "Escreva o nome da outra pessoa";
    - "Nome precisa ter de 1 a 40 letras";
    - "As duas pessoas precisam de cores diferentes".
- **Produz em `hooks.ts`:** `useMe()`, um `useQuery(['me'])` em `/me`.
- **`App.tsx`:**
  - Com sessão e `me.space === null` → só existe a rota `/montar`, e qualquer outra redireciona para lá.
  - Com espaço → as rotas atuais, mais `/ajustes`, e `/montar` redireciona para o mês atual.
  - Enquanto o `/me` carrega → "Carregando…".
- **`LoginPage`:**
  - Abas "Entrar" e "Criar conta". Somem os botões com nomes de pessoas e a aba "Primeiro acesso".
  - Título "Seu dinheiro do mês".
  - "Criar conta": e-mail, senha e repetir senha, com validação local (8+ caracteres, as duas iguais) → `supabase.auth.signUp`.
    - Se a resposta não trouxer sessão (confirmação ligada por engano), mostrar "Confira seu e-mail para confirmar a conta".
- **`SetupPage`** (`/montar`): é o modelo abaixo. Ao enviar, chama `validateSetup` e depois `POST /spaces`.
  - Resposta 201 ou 409 → `invalidateQueries(['me'])` e ir para `/m/<mês atual>`.
  - Ter "Sair" disponível.

  ```
  Vamos montar seu espaço
  ( Só eu )  ( Eu e mais alguém )
  Seu nome  [________]   Sua cor  ● ● ● ● ● ●
  — se casal —
  Nome da outra pessoa [________]   Cor  ● ● ● ● ● ●  (a sua aparece desabilitada)
  Depois você poderá convidar essa pessoa para entrar com o próprio login.
  [ Criar meu espaço ]
  ```

  A sugestão inicial é azul para quem cria e rosa para a outra pessoa.
- **`SettingsPage`** (`/ajustes`):
  - Para cada pessoa do espaço, nome e cor, editáveis se for a própria pessoa ou se for a outra pessoa sem conta. Uma pessoa com conta que não é você aparece só para leitura, com "Já entra com o próprio login".
  - Salvar → `PATCH /people/:id` → invalida `['me']` e `['board']`.
  - O `ColorPicker` desabilita a cor da outra pessoa.
- **`TopBar` / `AccountLinks`:** ganha o link "Ajustes" ao lado de "Modelo fixo".

- [ ] **Passo 1: Escrever `account.test.ts`.**
  - `authErrorMessage({ message: 'User already registered', code: 'user_already_exists' })` → "Este e-mail já tem conta. Use Entrar.".
  - `validateSetup` com `kind: 'couple'`, `myColor` e `partnerColor` `'green'` → "As duas pessoas precisam de cores diferentes".
  - `validateSetup` com `kind: 'solo'` e `partnerName` vazio → `null`.
  - `validateSetup` com `myName: '  '` → "Escreva seu nome".
  - `validateSetup` com casal e `partnerName: ''` → "Escreva o nome da outra pessoa".
  - `validateSetup` com nome de 41 letras → "Nome precisa ter de 1 a 40 letras".
- [ ] **Passo 2: Rodar `npm test`.** Esperado: falha.
- [ ] **Passo 3: Implementar** as telas e as rotas, e ligar o `kind` do `useMe` às páginas da Tarefa 4.
- [ ] **Passo 4: Rodar `cd apps/web && npm test && npm run build` e `cd apps/api && npm test`.** Esperado: tudo passa.
- [ ] **Passo 5: Commit**: "Criar conta, montar espaço e ajustes de nome e cor".

---

### Task 6 (Tarefa 6): Ensaio no projeto de teste, produção e publicação (com o Caio)

Feita pelo controlador junto com o Caio, com as ferramentas da etapa 1:
- a Management API, com token salvo no ambiente;
- o projeto `caju-teste` (`rvwqwyllrdijcyyvcfjr`), liberado na rede.

**Arquivos:**
- Modificar: `docs/superpowers/runbooks/etapa1-migracao.md` → criar `docs/superpowers/runbooks/etapa2-cadastro.md` com o roteiro abaixo.
- Modificar: `docs/CONTEXTO.md` (seção 0: login, cadastro, rotas novas e 0009).

**Roteiro:**

- [ ] **Passo 1: Ensaio da migração.** No `caju-teste`:
  1. rodar `conferencia.sql` ("antes");
  2. aplicar `0009`;
  3. rodar `conferencia.sql` ("depois"), que tem de dar idêntica;
  4. rodar `conferencia_rls.sql`, que tem de dar "RLS OK".
- [ ] **Passo 2: Desligar a confirmação de e-mail no `caju-teste`.** Usar `PATCH /v1/projects/{ref}/config/auth` com `{"mailer_autoconfirm": true}` e conferir com um `GET`.
- [ ] **Passo 3: Ensaio ponta a ponta,** com a API local apontando para o teste e o site local em `vite preview` com Playwright:
  1. criar a conta "teste+casal@example.com";
  2. montar um espaço casal Verde/Roxo e lançar um item;
  3. renomear a outra pessoa em Ajustes;
  4. criar a conta "teste+solo@example.com" e montar um espaço sozinho Amarelo, confirmando 1 coluna e os textos no singular;
  5. entrar como o Caio do teste e confirmar o visual azul/rosa e os mesmos totais;
  6. salvar screenshots para o Caio ver.
- [ ] **Passo 4: Mesclar e publicar (com o "pode ir" do Caio).** Primeiro descobrir como a Vercel publica, pelas ferramentas da Vercel: qual branch vai para produção em cada projeto. Depois:
  1. juntar o branch ao `main`;
  2. publicar a **API**;
  3. conferir `GET /health` e o login dele no site atual;
  4. aplicar `0009` na produção, numa transação, com conferência antes e depois e `conferencia_rls`;
  5. desligar a confirmação de e-mail na produção;
  6. publicar o **site**.

  A ordem importa: a API nova funciona com o banco da etapa 1 até a `0009`, porque só as rotas novas dependem dela. O site novo precisa da `0009` e da API nova.
- [ ] **Passo 5: Conferir na produção.**
  1. o Caio entra e vê tudo como antes;
  2. criar e apagar uma conta de teste;
  3. o Caio conta para os amigos.

  Para apagar a conta de teste, remover o usuário e o espaço dele por SQL, com o "pode ir".
- [ ] **Passo 6: Commit** do roteiro e do `CONTEXTO.md`: "Roteiro da etapa 2 e contexto atualizado".

---

## Fora desta etapa

- **Etapa 3:** convite por link (`invites`, `create_invite`, `accept_invite`, `/convite/:token`). Até lá, a outra pessoa do casal não tem como entrar com o próprio login. O texto da tela "Montar meu espaço" já avisa que o convite vem depois.
- **Etapa 4:** sozinho → casal (`add_person` com mês de início).
- **Limpeza futura:** remover `people.email`. Religar a confirmação de e-mail com envio próprio antes de vender.
