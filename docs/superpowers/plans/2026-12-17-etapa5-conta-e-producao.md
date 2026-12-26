# Etapa 5 — Conta completa e pronto para divulgar: plano de implementação

> **Para quem for implementar (pessoa ou agente):** use superpowers:subagent-driven-development ou superpowers:executing-plans para seguir este plano tarefa por tarefa. Os passos usam caixinhas (`- [ ]`) para marcar o progresso.

**Objetivo:** deixar o CaJu pronto para pessoas de fora. Isso inclui confirmação de e-mail, "esqueci minha senha", seção "Conta" nos Ajustes, captcha, termos e privacidade, configuração revisada, backup e uma lista de conferência. Tudo de graça.

**Arquitetura:** os links dos e-mails do Supabase Auth usam `token_hash` e caem numa tela do site (`/auth/confirmar`), que chama `supabase.auth.verifyOtp`. Isso funciona em qualquer aparelho. Os e-mails saem pelo SMTP do Gmail de uma conta só do CaJu. O captcha (Cloudflare Turnstile) é ligado no próprio Supabase Auth, e o site manda o `captchaToken`. Excluir a conta é uma função do banco (`delete_my_account`), como as outras, então a API continua sem segredos. A configuração do Auth fica versionada no repositório e é aplicada por um script com a API de gerenciamento do Supabase.

**Tecnologias:** React 19 + Vite + react-router 7 + TanStack Query (web), NestJS 11 (api), Supabase Auth/Postgres 16, Vitest, testes SQL em `supabase/tests/run.sh`, GitHub Actions.

**Design:** `docs/superpowers/specs/2026-12-17-conta-e-producao-design.md`

## Restrições gerais

- Custo zero: Gmail SMTP, Cloudflare Turnstile, GitHub Actions e os planos gratuitos da Vercel e do Supabase. Nada de domínio próprio nem de plano pago.
- A API **não** recebe segredo novo. Todo dado passa por RLS ou por função `security definer` com `set search_path = ''`.
- Textos em português, no tom do app (frases curtas, sem jargão). Quando um texto muda entre "só eu" e "casal", usar `apps/web/src/lib/copy.ts`.
- Senha mínima: **8** caracteres (igual a hoje).
- Projeto de produção: Supabase **Finance-lovers** (`pynxfpvelswhzdudfuhb`). Ensaio: `caju-teste`.
- Migração nova: `supabase/migrations/0012_account.sql`, com `begin; … commit;`, sem mexer em dado existente.
- Tipos de link aceitos em `/auth/confirmar`: `signup`, `email`, `recovery`, `email_change`. Qualquer outro valor é recusado.
- O parâmetro `next` só pode apontar para a **mesma origem** do site. Qualquer outra origem vira `/`, para ninguém usar o link como redirecionamento aberto.
- Segredos (senha de app do Gmail, chave secreta do Turnstile, URL do banco) **nunca** entram no repositório. Ficam em variável de ambiente local na hora de rodar o script, ou em segredo do GitHub.

## Pontos de atenção na revisão

1. **E-mail aberto em outro aparelho:** a pessoa cria a conta no computador e abre o e-mail no celular. Ela precisa entrar logada no celular (é por isso que o plano usa `verifyOtp` com `token_hash`, e não PKCE). Teste na Tarefa 4 e na lista de conferência.
2. **Link usado duas vezes ou vencido:** clicar de novo no link de confirmação, ou clicar depois de 1 hora, mostra "Este link já foi usado ou venceu", com o caminho para pedir outro. Nada de tela branca nem mensagem em inglês. Teste na Tarefa 4.
3. **Cadastro com e-mail que já tem conta:** com a confirmação ligada, o Supabase não devolve erro (`identities` vem vazio). A tela não pode afirmar "Mandamos um link" como se a conta fosse nova, nem revelar que o e-mail já existe. Teste na Tarefa 5.
4. **Excluir a conta num casal em que os dois têm login:** a outra pessoa continua com o espaço, os dados e o poder de convidar. Se só sobra quem não tem login, o espaço some inteiro. Teste na Tarefa 1.
5. **Captcha que não carrega** (bloqueador de anúncio, rede ruim): o botão continua desabilitado e aparece uma mensagem clara, em vez de mandar o pedido sem token e receber erro em inglês. Teste na Tarefa 8.

---

## Mapa de arquivos

| Arquivo | Papel |
|---|---|
| `supabase/migrations/0012_account.sql` | `delete_my_account()` + revisão de permissões das funções |
| `supabase/tests/60_account_test.sql` | testes da 0012 |
| `apps/api/src/account.service.ts` (+ `.spec.ts`) | exportar dados e excluir conta |
| `apps/api/src/controllers.ts` | `GET /me/export`, `DELETE /me` |
| `apps/web/src/lib/authLinks.ts` (+ `.test.ts`) | ler o link de confirmação, validar `next`, montar `emailRedirectTo` |
| `apps/web/src/lib/account.ts` (+ `.test.ts`) | novas mensagens de erro do Auth |
| `apps/web/src/lib/captcha.tsx` (+ `.test.ts`) | componente Turnstile + hook `useCaptcha` |
| `apps/web/src/pages/ConfirmPage.tsx` | `/auth/confirmar` |
| `apps/web/src/pages/NewPasswordPage.tsx` | `/nova-senha` |
| `apps/web/src/pages/LoginPage.tsx` | "Confira seu e-mail", reenviar, "Esqueci minha senha", captcha |
| `apps/web/src/pages/InvitePage.tsx` | convite com confirmação de e-mail |
| `apps/web/src/components/AccountCard.tsx` | Ajustes → Conta |
| `apps/web/src/pages/LegalPages.tsx` | `/termos` e `/privacidade` |
| `apps/web/src/App.tsx` | rotas públicas novas |
| `apps/web/vercel.json` | cabeçalhos de segurança |
| `supabase/auth/templates/*.html` | e-mails em português |
| `supabase/auth/apply-auth-config.mjs` (+ `.test.mjs`) | aplica a configuração do Auth pela API de gerenciamento |
| `.github/workflows/backup.yml` | backup semanal + sinal de vida |
| `docs/superpowers/runbooks/etapa5-conta-e-producao.md` | ordem de aplicação em produção e lista de conferência |
| `docs/CONTEXTO.md` | atualizar seção 0 |

---

### Tarefa 0: Contas externas (o Caio faz, antes de tudo)

Sem código. O Claude não consegue criar essas contas. Resultado: três valores anotados num lugar seguro, fora do repositório.

- [ ] **Passo 1: Conta do Gmail do CaJu.** Criar um Gmail novo (ex.: `caju.financas@gmail.com`), ligar a **verificação em duas etapas** e gerar uma **senha de app** (Conta Google → Segurança → Senhas de app, nome "Supabase"). Anotar o e-mail e a senha de app (16 letras).
- [ ] **Passo 2: Cloudflare Turnstile.** Criar uma conta gratuita na Cloudflare → Turnstile → Add widget, modo **Managed**. Em domínios, colocar o domínio do site em produção (ex.: `financas-web.vercel.app`) e `localhost`. Anotar a **site key** (pública) e a **secret key**.
- [ ] **Passo 3: Endereços de produção.** Na Vercel, conferir o endereço público do site e o da API (o CONTEXTO.md cita `financas-web.vercel.app` e `financas-casal-api-two.vercel.app`; confirmar quais estão valendo). Anotar os dois.
- [ ] **Passo 4: URL do banco para o backup.** Supabase → Project Settings → Database → Connection string → **Session pooler** (porta 5432). Anotar com a senha do banco preenchida.

---

### Tarefa 1: Migração 0012 — excluir conta e revisar permissões

**Arquivos:**
- Criar: `supabase/migrations/0012_account.sql`
- Teste: `supabase/tests/60_account_test.sql`

**Interfaces:**
- Produz: `public.delete_my_account() returns void`, executável só por `authenticated`.

Regras de `delete_my_account()` (`language plpgsql security definer set search_path = ''`):
1. `auth.uid()` nulo → `raise exception 'não autorizado' using errcode = '42501'`.
2. Sem pessoa ligada a `auth.uid()` → só apaga `auth.users`.
3. Se ninguém mais no espaço tem `user_id` → `delete from public.spaces where id = <meu espaço>`. O cascade leva pessoas, meses, itens, listas e convites.
4. Se outra pessoa do espaço tem login: a minha pessoa fica `user_id = null, email = null` (a coluna continua, sem login). Se `spaces.created_by = auth.uid()`, passa para o `user_id` da outra pessoa, para que ela possa convidar. Convites pendentes do espaço que eu criei ficam `revoked_at = now()`.
5. No fim, `delete from auth.users where id = auth.uid()`.

Revisão de permissões, na mesma migração:
- `revoke execute on function … from public, anon` em `current_person_id()`, `current_space_id()`, `my_space_if_creator()`, `create_space(...)`, `add_person(...)`, `create_invite(uuid)`, `revoke_invite(uuid)`, `pending_invites()`, `accept_invite(text,text,text)` e `delete_my_account()`. Isso é idempotente: as que já estão revogadas não mudam.
- `invite_info(text)` continua aberta para `anon` (o convite abre sem login), e isso fica num comentário. Os avisos do painel do Supabase sobre `authenticated` executar funções `security definer` são **intencionais** (elas são a porta de entrada das regras). Isso também fica num comentário no topo do arquivo.

- [ ] **Passo 1: Escrever o teste que falha** em `supabase/tests/60_account_test.sql`, no estilo de `50_add_person_test.sql`, com usuários `…a6a6` (Ana), `…b6b6` (Bia), `…c6c6` (Caio), `…d6d6` (Davi):
  - `anon` não pode executar `delete_my_account()` (`has_function_privilege` falso).
  - **Sozinho:** Ana cria um espaço `solo`, insere um item no mês e chama `delete_my_account()`. Depois disso: `auth.users` sem Ana, `spaces` sem o espaço, `month_items` sem os itens.
  - **Casal, os dois com login:** Bia cria `couple` com "Caio", gera o convite e Caio aceita (`accept_invite`). Bia chama `delete_my_account()`. Depois: o espaço existe; a pessoa "Bia" existe com `user_id is null`; `spaces.created_by` = id do Caio. Logado como Caio, `my_space_if_creator()` não é nulo e `create_invite(<pessoa Bia>)` funciona.
  - **Casal, só um com login:** Davi cria `couple` com "Eva" (sem conta), chama `delete_my_account()`, e o espaço some.
  - **Sem espaço:** usuário só em `auth.users` chama e some de `auth.users`.
  - Nenhuma das funções da lista de revisão pode ser executada por `anon`, exceto `invite_info`.
- [ ] **Passo 2: Rodar e ver falhar.** `bash supabase/tests/run.sh supabase/tests/60_account_test.sql` → `FALHOU 60_account_test.sql` (a função não existe).
- [ ] **Passo 3: Escrever `0012_account.sql`** com as regras acima.
- [ ] **Passo 4: Rodar tudo.** `bash supabase/tests/run.sh` → todas as linhas `OK`, inclusive `90_rollback_test.sql` e `95_conferencia_rls_test.sql`. Se o rollback testar a lista de migrações, criar `supabase/rollback/0012_rollback.sql` (`drop function public.delete_my_account();`) no mesmo formato de `0007_0008_rollback.sql`.
- [ ] **Passo 5: Commit.** `git add supabase/migrations/0012_account.sql supabase/tests/60_account_test.sql && git commit -m "Banco: excluir a própria conta (0012) e permissões revisadas"`

---

### Tarefa 2: API — exportar dados e excluir conta

**Arquivos:**
- Criar: `apps/api/src/account.service.ts`, `apps/api/src/account.service.spec.ts`
- Modificar: `apps/api/src/controllers.ts`, `apps/api/src/app.module.ts`

**Interfaces:**
- Consome: `public.delete_my_account()` (Tarefa 1); `forgetToken(token)` de `auth.ts`; `raise()` de `supabase.ts`.
- Produz:
  - `EXPORT_TABLES = ['spaces','people','template_items','template_allocations','months','month_items','month_allocations','shopping_items','achievements'] as const`
  - `exportSpace(sb: SupabaseClient, user: AuthUser): Promise<{ exportedAt: string; account: { email: string | null }; data: Record<typeof EXPORT_TABLES[number], unknown[]> }>`
  - `deleteAccount(sb: SupabaseClient): Promise<void>`
  - Rotas: `GET /me/export` (`@NoSpace()`; responde o objeto acima) e `DELETE /me` (`@NoSpace()`; chama `deleteAccount`, depois `forgetToken(ctx.token)`; responde `204`).

- [ ] **Passo 1: Testes que falham** em `account.service.spec.ts`, com um cliente falso que registra as chamadas a `from(t).select('*')` e `rpc(nome)`:
  - `exportSpace consulta todas as tabelas de EXPORT_TABLES e põe cada resultado na chave dela` (espera `Object.keys(r.data)` igual a `EXPORT_TABLES` e `r.account.email` igual ao e-mail recebido).
  - `exportSpace lança erro HTTP quando uma tabela falha` (o falso devolve `{ error: { code: '42501', message: 'x' } }` e espera rejeição com status 403).
  - `deleteAccount chama rpc('delete_my_account')`.
  - `deleteAccount converte erro do banco` (`42501` → 403).
- [ ] **Passo 2:** `cd apps/api && npx vitest run src/account.service.spec.ts` → FALHA (módulo não existe).
- [ ] **Passo 3: Implementar** `account.service.ts` (funções simples, como `common/*.ts`) e as duas rotas em `AppController`.
- [ ] **Passo 4:** `cd apps/api && npm test && npm run build` → tudo passa, sem erro de tipos.
- [ ] **Passo 5: Commit.** `git commit -m "API: baixar meus dados e excluir conta"` (adicionar os arquivos tocados).

---

### Tarefa 3: Web — ler os links dos e-mails e traduzir os erros do Auth

**Arquivos:**
- Criar: `apps/web/src/lib/authLinks.ts`, `apps/web/src/lib/authLinks.test.ts`
- Modificar: `apps/web/src/lib/account.ts`, `apps/web/src/lib/account.test.ts`

**Interfaces:**
- Produz:
  - `type LinkType = 'signup' | 'email' | 'recovery' | 'email_change'`
  - `parseConfirmLink(search: string): { tokenHash: string; type: LinkType; next: string | null } | null`. Devolve `null` se faltar `token_hash` ou se o `type` não for um dos quatro.
  - `safeNext(next: string | null, origin: string, hash: string, fallback: string): string`. Devolve um caminho relativo (`pathname + search + hash`) quando `next` é da mesma origem ou já é um caminho começando com `/` (e não `//`). Em qualquer outro caso, devolve `fallback`.
  - `signupRedirect(origin: string): string` → `${origin}/`
  - `inviteRedirect(origin: string, token: string): string` → `${origin}/convite#${token}`
  - `recoveryRedirect(origin: string): string` → `${origin}/nova-senha`
  - `PENDING_INVITE_KEY = 'caju:convite-pendente'` (cópia local do token, para quando o Supabase não devolver o `#` no redirecionamento)
- Novas mensagens em `authErrorMessage`:

| `code` | Mensagem |
|---|---|
| `email_not_confirmed` | `Confirme seu e-mail antes de entrar. Procure o link na sua caixa de entrada.` |
| `over_email_send_rate_limit` | `Muitos e-mails em pouco tempo. Espere alguns minutos e tente de novo.` |
| `captcha_failed` | `Não deu para confirmar que você não é um robô. Tente de novo.` |
| `same_password` | `A senha nova precisa ser diferente da atual.` |
| `email_address_invalid` | `Este e-mail não parece válido.` |
| `otp_expired` | `Este link já foi usado ou venceu.` |
| `email_exists` | `Este e-mail já está em uso em outra conta.` |

- [ ] **Passo 1: Testes que falham**, entre eles:
  - `parseConfirmLink('?token_hash=abc&type=recovery&next=%2Fnova-senha')` → `{ tokenHash: 'abc', type: 'recovery', next: '/nova-senha' }`
  - `parseConfirmLink('?token_hash=abc&type=magiclink')` → `null`; `parseConfirmLink('?type=signup')` → `null`
  - `safeNext('https://caju.vercel.app/convite', 'https://caju.vercel.app', '#tok', '/')` → `'/convite#tok'`
  - `safeNext('https://mal.com/x', 'https://caju.vercel.app', '', '/')` → `'/'`
  - `safeNext('//mal.com', …)` → `'/'`; `safeNext(null, …, '', '/montar')` → `'/montar'`
  - um teste por linha da tabela de mensagens
- [ ] **Passo 2:** `cd apps/web && npx vitest run src/lib/authLinks.test.ts src/lib/account.test.ts` → FALHA.
- [ ] **Passo 3: Implementar.** Usar `new URL(next, origin)` e comparar `url.origin === origin`.
- [ ] **Passo 4:** rodar de novo → PASSA.
- [ ] **Passo 5: Commit.** `git commit -m "Web: leitura segura dos links de e-mail e mensagens do login"`

---

### Tarefa 4: Tela `/auth/confirmar` e rotas públicas

**Arquivos:**
- Criar: `apps/web/src/pages/ConfirmPage.tsx`
- Modificar: `apps/web/src/App.tsx`

**Interfaces:**
- Consome: `parseConfirmLink`, `safeNext`, `PENDING_INVITE_KEY`, `authErrorMessage` (Tarefa 3).
- Produz: as rotas `/auth/confirmar`, `/nova-senha`, `/termos` e `/privacidade`, tratadas em `App.tsx` **antes** da checagem de sessão, como `/convite` já é hoje. As páginas `/nova-senha`, `/termos` e `/privacidade` são criadas nas Tarefas 6 e 10. Até lá, deixe um `<Navigate to="/" />` no lugar delas.

Comportamento da `ConfirmPage`:
1. Lê `parseConfirmLink(location.search)`. Se vier `null`: "Link incompleto. Abra de novo pelo e-mail.", com o botão **Ir para o login**.
2. Chama `supabase.auth.verifyOtp({ token_hash, type })` **uma vez só** (com uma `ref` que impede a segunda chamada do StrictMode, porque o token só vale uma vez).
3. Se der erro: mostra `authErrorMessage(err)`. Para `otp_expired`, mostra também o botão **Pedir outro link**, que leva a `/login`.
4. Se der certo:
   - `type === 'recovery'` → `/nova-senha`;
   - `type === 'email_change'` e `data.user?.new_email` ainda existe → mensagem "Falta confirmar pelo link que mandamos para o outro e-mail.", sem redirecionar;
   - `type === 'email_change'` concluído → `/ajustes`, com a mensagem "E-mail trocado";
   - signup/email → destino = `safeNext(next, origin, location.hash, '/')`. Se o destino não for `/convite…` e houver `localStorage[PENDING_INVITE_KEY]`, ir para `/convite#<token>`. Apagar a chave em qualquer caso.
5. Enquanto confirma, mostra o Logo e "Confirmando…".

- [ ] **Passo 1:** implementar a `ConfirmPage` e as rotas em `App.tsx`.
- [ ] **Passo 2: Conferir na prática** com `npm run dev` apontando para o projeto **caju-teste** (com a confirmação ligada lá). Fazer um cadastro, abrir o link do e-mail numa **janela anônima** (outro "aparelho") e ver que cai logado em `/montar`. Abrir o mesmo link de novo → "Este link já foi usado ou venceu." Abrir `/auth/confirmar?type=xyz` → "Link incompleto".
- [ ] **Passo 3:** `cd apps/web && npm test && npm run build` → passa.
- [ ] **Passo 4: Commit.** `git commit -m "Web: tela que confirma os links dos e-mails"`

---

### Tarefa 5: Login — confirmar e-mail, reenviar e "Esqueci minha senha"

**Arquivos:**
- Modificar: `apps/web/src/pages/LoginPage.tsx`, `apps/web/src/styles/global.css` (só se faltar algum estilo)

**Interfaces:**
- Consome: `signupRedirect`, `recoveryRedirect`, `authErrorMessage` (Tarefa 3).
- Produz: o estado `tab` passa a ser `'login' | 'signup' | 'forgot'`, mais um estado `sentTo: { email: string; kind: 'signup' | 'recovery' } | null`.

Comportamento:
- **Criar conta:** `signUp({ email, password, options: { emailRedirectTo: signupRedirect(origin) } })`.
  - Com sessão (confirmação desligada, ex.: em desenvolvimento) → igual a hoje.
  - Sem sessão (inclusive quando `data.user?.identities?.length === 0`, que é o e-mail já cadastrado) → tela **"Confira seu e-mail"**: "Se **{email}** ainda não tiver conta no CaJu, mandamos um link para confirmar. Ele vale por 1 hora. Já tem conta? Entre ou recupere a senha." Botões: **Reenviar e-mail** (`supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo } })`, desabilitado por 60 s depois de cada envio, mostrando a contagem) e **Voltar**.
- **Entrar** com erro `email_not_confirmed` → mostra a mensagem da Tarefa 3 e um botão **Reenviar e-mail de confirmação**. A senha **não** é jogada fora (`isPasswordError` continua só com credenciais/senha fraca).
- **Esqueci minha senha:** link discreto embaixo do botão Entrar → modo `forgot`, só com o campo de e-mail e o botão **Mandar link**. Chama `resetPasswordForEmail(email, { redirectTo: recoveryRedirect(origin) })` e **sempre** mostra "Se existir uma conta com **{email}**, mandamos um link para criar uma senha nova." (sem revelar se o e-mail existe). Tem o link **Voltar para Entrar**.
- Abaixo do formulário de Criar conta: "Ao criar a conta você concorda com os [Termos de uso](/termos) e a [Política de privacidade](/privacidade)."

- [ ] **Passo 1:** implementar.
- [ ] **Passo 2: Conferir no caju-teste:**
  - cadastro novo → tela "Confira seu e-mail" → o e-mail chega;
  - cadastro com e-mail já confirmado → **a mesma** tela, sem erro e sem dizer que a conta existe;
  - reenviar duas vezes seguidas → o segundo clique fica bloqueado pela contagem;
  - entrar sem confirmar → mensagem + reenviar;
  - "Esqueci minha senha" com e-mail inexistente → mesma mensagem neutra.
- [ ] **Passo 3:** `npm test && npm run build` → passa.
- [ ] **Passo 4: Commit.** `git commit -m "Login: confirmação de e-mail, reenviar e esqueci minha senha"`

---

### Tarefa 6: Tela `/nova-senha`

**Arquivos:**
- Criar: `apps/web/src/pages/NewPasswordPage.tsx`
- Modificar: `apps/web/src/App.tsx` (trocar o provisório da Tarefa 4)

Comportamento:
- Sem sessão → "Este link venceu. Peça outro em Esqueci minha senha.", com o botão para `/login`.
- Com sessão → campos **Senha nova** e **Repita a senha** (mesmas regras do cadastro: 8+ caracteres, iguais, animação `rejectPassword`/`acceptPassword` de `passwordFx.ts` quando não houver redução de movimento). Chama `supabase.auth.updateUser({ password })`. Se der certo → mensagem "Senha trocada" e vai para `/`. Erros passam por `authErrorMessage` (`same_password` inclusive).

- [ ] **Passo 1:** implementar.
- [ ] **Passo 2: Conferir no caju-teste:** Esqueci minha senha → e-mail → link → `/nova-senha` → trocar → sair → entrar com a senha nova funciona e com a antiga não. Abrir `/nova-senha` deslogado → mensagem de link vencido.
- [ ] **Passo 3:** `npm test && npm run build`.
- [ ] **Passo 4: Commit.** `git commit -m "Web: criar senha nova pelo link do e-mail"`

---

### Tarefa 7: Convite com confirmação de e-mail

**Arquivos:**
- Modificar: `apps/web/src/pages/InvitePage.tsx`

**Interfaces:**
- Consome: `inviteRedirect`, `PENDING_INVITE_KEY` (Tarefa 3); a `ConfirmPage` (Tarefa 4) traz a pessoa de volta a `/convite#<token>`.

Comportamento no `AcceptForm`, quando a pessoa ainda não tem login:
- Antes do `signUp`: `localStorage.setItem(PENDING_INVITE_KEY, token)`.
- `signUp({ email, password, options: { emailRedirectTo: inviteRedirect(origin, token) } })`.
- Sem sessão → troca o formulário por "Mandamos um link para **{email}**. Abra-o, de preferência neste aparelho, e você volta aqui para aceitar o convite." Tem o botão **Reenviar e-mail**, com a mesma regra dos 60 s da Tarefa 5.
- O nome e a cor que a pessoa escolheu se perdem no caminho. Quando ela volta logada, o formulário aparece de novo com nome e cor preenchidos a partir de `info` (como já é hoje para quem chega logado).
- Depois de `accept` com sucesso: `localStorage.removeItem(PENDING_INVITE_KEY)`.

- [ ] **Passo 1:** implementar.
- [ ] **Passo 2: Conferir no caju-teste** dos dois jeitos: (a) confirmar no mesmo navegador; (b) confirmar numa janela anônima. Nos dois, a pessoa precisa cair em `/convite`, aceitar e ver o quadro do casal. Se (b) cair em `/montar` (o Supabase cortou o `#`), anotar no runbook e ajustar a lista de URLs permitidas (Tarefa 11) até funcionar.
- [ ] **Passo 3:** `npm test && npm run build`.
- [ ] **Passo 4: Commit.** `git commit -m "Convite funciona com confirmação de e-mail"`

---

### Tarefa 8: Captcha (Cloudflare Turnstile)

**Arquivos:**
- Criar: `apps/web/src/lib/captcha.tsx`, `apps/web/src/lib/captcha.test.ts`
- Modificar: `LoginPage.tsx`, `InvitePage.tsx`, `apps/web/.env.example` (`VITE_TURNSTILE_SITE_KEY=`), `apps/web/src/vite-env.d.ts` se existir

**Interfaces:**
- Produz:
  - `captchaEnabled(siteKey: string | undefined): boolean` → `!!siteKey?.trim()`
  - `useCaptcha(): { token: string | null; failed: boolean; reset: () => void; widget: JSX.Element | null }`. Carrega `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` uma vez só e renderiza com `turnstile.render(el, { sitekey, callback, 'error-callback', 'expired-callback', language: 'pt-br', appearance: 'interaction-only' })`. Sem site key → `widget: null`, `token: null`, e os formulários seguem sem captcha (desenvolvimento).
- Uso: `captchaToken: token ?? undefined` em `signUp`, `signInWithPassword`, `resetPasswordForEmail` e `resend` (no campo `options`). Chamar `reset()` depois de **cada** tentativa, porque cada token vale uma vez só.
- Com captcha ativo e `token === null`: o botão de enviar fica desabilitado. Com `failed === true`: aparece "Não deu para carregar a verificação contra robôs. Desligue o bloqueador de anúncios ou recarregue a página.", com o botão **Tentar de novo** (que chama `reset`).

- [ ] **Passo 1: Testes que falham** em `captcha.test.ts`: `captchaEnabled(undefined) === false`, `captchaEnabled('  ') === false`, `captchaEnabled('0x4AAA') === true`.
- [ ] **Passo 2:** `npx vitest run src/lib/captcha.test.ts` → FALHA.
- [ ] **Passo 3:** implementar e ligar nos formulários.
- [ ] **Passo 4: Conferir** com a chave de teste do Turnstile que sempre passa (`1x00000000000000000000AA`) e com a que sempre falha (`2x00000000000000000000AB`). Com a que falha, aparece a mensagem e o botão fica desabilitado.
- [ ] **Passo 5:** `npm test && npm run build`.
- [ ] **Passo 6: Commit.** `git commit -m "Captcha invisível no cadastro, login e recuperação"`

---

### Tarefa 9: Ajustes → Conta

**Arquivos:**
- Criar: `apps/web/src/components/AccountCard.tsx`
- Modificar: `apps/web/src/pages/SettingsPage.tsx` (colocar `<AccountCard email={me.email} kind={me.space?.kind} />` antes do `AppearanceCard`), `apps/web/src/lib/copy.ts` (textos de exclusão para sozinho e casal), `apps/web/src/lib/copy.test.ts`

**Interfaces:**
- Consome: `GET /me/export` e `DELETE /me` (Tarefa 2); `authErrorMessage` (Tarefa 3).
- Produz em `copy.ts`: `deleteAccountWarning(kind: 'solo' | 'couple', partnerHasAccount: boolean): string`
  - solo, ou casal sem login da outra pessoa → `Isso apaga sua conta e todos os dados do espaço: meses, listas e conquistas. Não dá para desfazer.`
  - casal com login da outra pessoa → `Isso apaga sua conta. O espaço continua com a outra pessoa, e sua coluna fica sem login. Não dá para desfazer.`

Blocos do cartão "Conta" (cada um fecha/abre como os outros cartões de Ajustes):
1. **E-mail:** mostra o atual. **Trocar e-mail** → campo novo → `supabase.auth.updateUser({ email }, { emailRedirectTo: origin + '/ajustes' })` → "Mandamos um link para o e-mail atual e outro para o novo. A troca vale depois de confirmar os dois."
2. **Senha:** **Senha atual**, **Senha nova** e **Repita**. Primeiro confere a atual com `signInWithPassword({ email, password: atual })` (erro → "Senha atual errada"), depois `updateUser({ password: nova })` → "Senha trocada".
3. **Sair de todos os aparelhos:** `supabase.auth.signOut({ scope: 'global' })`, com confirmação no segundo toque (o mesmo padrão do ✕ das compras).
4. **Baixar meus dados:** chama `GET /me/export` e baixa `caju-dados-AAAA-MM-DD.json` (Blob + `<a download>`).
5. **Excluir conta:** mostra `deleteAccountWarning(...)` e um campo "Digite EXCLUIR para confirmar". O botão vermelho só habilita com o texto exato. Chama `DELETE /me` → `supabase.auth.signOut()` → `/login`, com o aviso "Conta excluída".

- [ ] **Passo 1: Teste que falha** em `copy.test.ts` para os 3 casos de `deleteAccountWarning`.
- [ ] **Passo 2:** `npx vitest run src/lib/copy.test.ts` → FALHA.
- [ ] **Passo 3:** implementar `deleteAccountWarning` e o `AccountCard`.
- [ ] **Passo 4: Conferir no caju-teste**, contra a API local apontando para ele:
  - trocar a senha (com a atual errada → mensagem; certa → funciona);
  - trocar o e-mail (os dois e-mails chegam; depois do primeiro clique, a `ConfirmPage` diz que falta o outro; depois do segundo, mostra "E-mail trocado");
  - baixar os dados (o JSON tem todas as tabelas);
  - sair de todos (outra janela logada cai no login na próxima ação);
  - excluir: (a) conta sozinha; (b) casal em que os dois têm login, onde a outra pessoa continua com tudo.
- [ ] **Passo 5:** `npm test && npm run build`.
- [ ] **Passo 6: Commit.** `git commit -m "Ajustes: conta (e-mail, senha, sair de todos, baixar dados, excluir)"`

---

### Tarefa 10: Termos de uso e Política de privacidade

**Arquivos:**
- Criar: `apps/web/src/pages/LegalPages.tsx` (exporta `TermsPage` e `PrivacyPage`)
- Modificar: `App.tsx` (trocar o provisório), `LoginPage.tsx` (rodapé com os dois links), `SettingsPage.tsx` (os dois links no fim)

Conteúdo, em linguagem simples, com a data "Atualizado em AAAA-MM-DD":
- **Termos:** o que é o CaJu; uso pessoal e gratuito, sem garantia de funcionamento contínuo; a pessoa é responsável pela própria senha; proibido abusar do sistema; a conta pode ser encerrada em caso de abuso; os termos podem mudar, com aviso no site; contato: o e-mail do Gmail do CaJu.
- **Privacidade (LGPD):** quem é o controlador (Caio, contato pelo e-mail do CaJu); quais dados ficam guardados (e-mail, nome, cor, valores e descrições do orçamento, listas); para quê (só para mostrar o próprio orçamento; nada de venda, anúncio ou compartilhamento); onde ficam (Supabase, servidores nos EUA, e Vercel), o que conta como transferência internacional; cookies (só os de login, sem rastreamento); quem vê (só as pessoas do próprio espaço); direitos (ver e baixar os dados em Ajustes → Conta → Baixar meus dados; corrigir; excluir em Ajustes → Conta → Excluir conta; dúvidas pelo e-mail); backups apagados em até 90 dias depois da exclusão.

- [ ] **Passo 1:** implementar as páginas, sem precisar de login, com o mesmo visual (Logo, `h1`, `main`).
- [ ] **Passo 2:** abrir `/termos` e `/privacidade` deslogado e logado; os links do login e de Ajustes funcionam.
- [ ] **Passo 3:** `npm run build`.
- [ ] **Passo 4: Commit.** `git commit -m "Termos de uso e política de privacidade"`

---

### Tarefa 11: Configuração do Auth versionada (e-mails, SMTP, URLs, captcha)

**Arquivos:**
- Criar: `supabase/auth/templates/confirmation.html`, `recovery.html`, `email_change.html`
- Criar: `supabase/auth/apply-auth-config.mjs`, `supabase/auth/apply-auth-config.test.mjs`

**Interfaces:**
- Produz: `buildAuthConfig(env: { SITE_URL: string; SMTP_USER: string; SMTP_PASS?: string; TURNSTILE_SECRET?: string; CONFIRM_EMAILS: '0' | '1' }, templates: Record<'confirmation'|'recovery'|'email_change', string>): object`. É o corpo do `PATCH https://api.supabase.com/v1/projects/{ref}/config/auth`.
- Uso: `node supabase/auth/apply-auth-config.mjs <project_ref> [--dry-run]`, lendo as variáveis de ambiente acima. O `--dry-run` imprime o JSON com os segredos trocados por `***`.

Valores que `buildAuthConfig` precisa gerar:

| Chave | Valor |
|---|---|
| `site_url` | `SITE_URL` |
| `uri_allow_list` | `${SITE_URL}/**,http://localhost:5173/**` |
| `mailer_autoconfirm` | `CONFIRM_EMAILS === '1' ? false : true` |
| `mailer_secure_email_change_enabled` | `true` |
| `mailer_otp_exp` | `3600` |
| `password_min_length` | `8` |
| `smtp_host` / `smtp_port` | `smtp.gmail.com` / `"465"` |
| `smtp_user` / `smtp_admin_email` | `SMTP_USER` |
| `smtp_pass` | `SMTP_PASS` (só entra no objeto se estiver definido) |
| `smtp_sender_name` | `CaJu` |
| `rate_limit_email_sent` | `60` |
| `security_captcha_enabled` | `!!TURNSTILE_SECRET` |
| `security_captcha_provider` / `security_captcha_secret` | `turnstile` / `TURNSTILE_SECRET` (só se definido) |
| `mailer_subjects_confirmation` | `Confirme seu e-mail no CaJu` |
| `mailer_subjects_recovery` | `Crie uma senha nova no CaJu` |
| `mailer_subjects_email_change` | `Confirme a troca de e-mail no CaJu` |
| `mailer_templates_*_content` | os arquivos `.html` |

Links dos modelos (exatamente assim):
- confirmation: `{{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=signup&next={{ .RedirectTo }}`
- recovery: `{{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=recovery`
- email_change: `{{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=email_change`

Os modelos são HTML simples, com estilos em linha e o visual do CaJu: fundo `#F4F3EE`, botão azul `#2B50FF` com borda preta de 3px, fonte Arial (fonte web não funciona em e-mail). Cada um tem uma frase do que fazer, o botão, a validade ("vale por 1 hora") e "Se não foi você, ignore este e-mail."

- [ ] **Passo 1: Testes que falham** em `apply-auth-config.test.mjs` (rodar com `node --test`):
  - `CONFIRM_EMAILS='1'` → `mailer_autoconfirm === false`; `'0'` → `true`;
  - sem `TURNSTILE_SECRET` → `security_captcha_enabled === false` e sem a chave `security_captcha_secret`;
  - sem `SMTP_PASS` → sem a chave `smtp_pass`;
  - `uri_allow_list` exatamente como na tabela;
  - cada modelo lido do disco contém `{{ .TokenHash }}` e `/auth/confirmar`, e **não** contém `{{ .ConfirmationURL }}`.
- [ ] **Passo 2:** `node --test supabase/auth/` → FALHA.
- [ ] **Passo 3:** implementar o script (com `fetch` nativo do Node 22) e os três modelos. O script **não** grava nada se `--dry-run`.
- [ ] **Passo 4:** `node --test supabase/auth/` → PASSA. Com `SITE_URL=https://x SMTP_USER=a@gmail.com CONFIRM_EMAILS=0 node supabase/auth/apply-auth-config.mjs caju-teste-ref --dry-run`, o JSON sai com `***` nos segredos.
- [ ] **Passo 5: Aplicar no caju-teste** (sem `--dry-run`, com a senha de app e `CONFIRM_EMAILS=1`) e mandar um e-mail de cada tipo para si mesmo. Conferir: remetente "CaJu", assunto em português, caixa de entrada (não spam), botão funcionando no celular. **Esta é a base das conferências das Tarefas 4 a 9:** se elas forem feitas antes, aplicar este passo primeiro.
- [ ] **Passo 6: Commit.** `git commit -m "Configuração do login versionada: e-mails em português, Gmail, captcha"`

---

### Tarefa 12: Cabeçalhos de segurança do site

**Arquivos:**
- Modificar: `apps/web/vercel.json`

Acrescentar `"headers": [{ "source": "/(.*)", "headers": [...] }]` com:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Strict-Transport-Security: max-age=63072000`
- `Content-Security-Policy: default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://pynxfpvelswhzdudfuhb.supabase.co <URL da API>; worker-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`

Para testar no **preview da Vercel**, que fala com o caju-teste, o `connect-src` precisa também da URL do caju-teste. Coloque as duas.

- [ ] **Passo 1:** editar o `vercel.json`.
- [ ] **Passo 2:** publicar um preview na Vercel. No preview: o console do navegador sem erros de CSP; login, Turnstile, fontes, o service worker (`sw.js`) e o modo offline funcionando. Um `curl -sI <preview>` mostra os 6 cabeçalhos.
- [ ] **Passo 3: Commit.** `git commit -m "Cabeçalhos de segurança no site"`

---

### Tarefa 13: Backup semanal e sinal de vida

**Arquivos:**
- Criar: `.github/workflows/backup.yml`

Conteúdo:
- `on: schedule: - cron: '17 6 * * 1'` (segunda, 03:17 em Brasília) e `workflow_dispatch`.
- Job `backup` em `ubuntu-latest`:
  1. Instala o `postgresql-client-17` pelo repositório oficial do PostgreSQL (o servidor do Supabase é 15+ e o `pg_dump` precisa ser igual ou mais novo).
  2. `pg_dump "$SUPABASE_DB_URL" --schema=public --schema=auth --no-owner --no-privileges -Fc -f caju-AAAA-MM-DD.dump` (segredo `SUPABASE_DB_URL`).
  3. `actions/upload-artifact@v4` com `retention-days: 90`.
- Job `sinal-de-vida`: `curl -fsS "$SUPABASE_URL/rest/v1/" -H "apikey: $SUPABASE_PUBLISHABLE_KEY"`. Basta a resposta chegar. Roda no mesmo agendamento, que é semanal, abaixo dos 7 dias de pausa do plano gratuito.

- [ ] **Passo 1:** criar o workflow. O Caio cadastra os segredos `SUPABASE_DB_URL`, `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` em GitHub → Settings → Secrets → Actions.
- [ ] **Passo 2:** rodar à mão (`workflow_dispatch`) e ver os dois jobs verdes e o artefato `.dump` baixável.
- [ ] **Passo 3: Teste de restauração:** baixar o `.dump` e restaurar no Postgres local (`pg_restore --no-owner -d <banco_vazio> --schema=public`). Conferir que `select count(*) from public.people` bate com a produção. O resultado vai no runbook.
- [ ] **Passo 4: Commit.** `git commit -m "Backup semanal do banco e sinal de vida"`

---

### Tarefa 14: Produção, lista de conferência e documentação

**Arquivos:**
- Criar: `docs/superpowers/runbooks/etapa5-conta-e-producao.md`
- Modificar: `docs/CONTEXTO.md` (seção 0: 0012, rotas novas, variável `VITE_TURNSTILE_SITE_KEY`, cadastro **com** confirmação, Gmail, captcha, backup)

**Ordem em produção** (cada passo depende do anterior; a ordem impede que alguém fique preso no meio):
1. `select count(*) from auth.users where email_confirmed_at is null` → anotar. Se for maior que zero, eram contas criadas com a confirmação desligada: `update auth.users set email_confirmed_at = now() where email_confirmed_at is null`, para ninguém que já usa ficar trancado.
2. `conferencia.sql` → aplicar a `0012_account.sql` → `conferencia.sql` idêntica → `conferencia_rls.sql` = `RLS OK`. Antes disso, ensaiar no caju-teste, principalmente o `delete from auth.users` dentro da função.
3. Vercel (site): `VITE_TURNSTILE_SITE_KEY`. Conferir o `ALLOWED_ORIGIN` da API com o endereço real do site. Juntar o branch ao `main` e esperar o deploy. Enquanto o captcha não estiver ligado no Supabase, o site manda o token e ele é ignorado, então nada quebra.
4. `SITE_URL=<site> SMTP_USER=<gmail> SMTP_PASS=<senha de app> TURNSTILE_SECRET=<secret> CONFIRM_EMAILS=0 node supabase/auth/apply-auth-config.mjs pynxfpvelswhzdudfuhb` → e-mails, SMTP, URLs e captcha ligados; confirmação **ainda desligada**. Testar login e "esqueci minha senha".
5. Rodar de novo com `CONFIRM_EMAILS=1` → confirmação ligada.
6. Painel de segurança do Supabase: os avisos que sobrarem precisam ser só os descritos como intencionais na 0012.

**Lista de conferência** (no site de produção, com um e-mail pessoal que não seja o do Caio nem o da Júlia, pelo celular e pelo computador):
- [ ] Criar conta → e-mail chega na caixa de entrada em até 1 minuto, em português, remetente CaJu
- [ ] Abrir o link **no celular** → entra logado em `/montar`
- [ ] Mesmo link de novo → "já foi usado ou venceu"
- [ ] Entrar antes de confirmar (com outra conta) → mensagem + reenviar
- [ ] Esqueci minha senha → senha nova → entra com ela
- [ ] Convite: gerar no casal → a outra pessoa cria a conta → confirma → aceita → vê o quadro do casal
- [ ] Ajustes → trocar senha, trocar e-mail (os dois links), baixar dados
- [ ] Sair de todos os aparelhos
- [ ] Excluir conta de teste (sozinha) → não consegue mais entrar; o espaço sumiu no banco
- [ ] `/termos` e `/privacidade` abrem deslogado
- [ ] `curl -sI <site>` mostra os cabeçalhos de segurança; o console sem erros de CSP
- [ ] Backup da semana apareceu no GitHub Actions
- [ ] Caio e Júlia continuam entrando normalmente com as contas de antes

- [ ] **Passo 1:** escrever o runbook com a ordem e a lista acima, no formato dos runbooks das etapas 1 a 4.
- [ ] **Passo 2:** executar a ordem em produção e marcar a lista. Os resultados (data, contagens, problemas) vão no runbook.
- [ ] **Passo 3:** atualizar o `CONTEXTO.md`.
- [ ] **Passo 4: Commit.** `git commit -m "Etapa 5 aplicada em produção: runbook e contexto"`
