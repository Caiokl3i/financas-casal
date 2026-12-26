# Etapa 5: conta completa e pronto para divulgar (migração 0012)

## O que entra

- **0012_account.sql:** cria `delete_my_account()` e revisa as permissões das funções. Não mexe em dado nenhum.
- **Site:** `/auth/confirmar` (destino dos links dos e-mails), `/nova-senha`, "Esqueci minha senha", "Confira seu e-mail" com reenviar, convite com confirmação, captcha (Turnstile), Ajustes → Conta, `/termos`, `/privacidade` e cabeçalhos de segurança.
- **API:** `GET /me/export` e `DELETE /me`.
- **Configuração do login:** `supabase/auth/apply-auth-config.mjs` aplica e-mails em português, SMTP do Gmail, endereços, captcha e a confirmação de e-mail.
- **Backup:** `.github/workflows/backup.yml`, com cópia semanal e sinal de vida.

## Antes de tudo (contas externas, Tarefa 0 do plano)

Anote estes valores fora do repositório:

| Valor | Onde conseguir |
|---|---|
| Gmail do CaJu + **senha de app** | Conta Google nova → Segurança → Verificação em duas etapas → Senhas de app ("Supabase") |
| Turnstile **site key** e **secret key** | Cloudflare → Turnstile → Add widget, modo Managed, domínios: o do site e `localhost` |
| Endereço do site e da API | Vercel → cada projeto → Domains |
| `SUPABASE_DB_URL` | Supabase → Project Settings → Database → Connection string → Session pooler, com a senha |
| `SUPABASE_ACCESS_TOKEN` | Supabase → Account → Access Tokens (só para rodar o script de configuração) |

> Se o Gmail não for `caju.financas.site@gmail.com`, troque a constante `CONTATO` em `apps/web/src/pages/LegalPages.tsx` antes de publicar.

## 1. Ensaio no `caju-teste`

1. Aplicar a `0012_account.sql` no SQL Editor do caju-teste.
2. Rodar o script de configuração no caju-teste com `CONFIRM_EMAILS=1`. `SITE_URL` é o endereço do preview da Vercel ou `http://localhost:5173`:
   ```bash
   SITE_URL=http://localhost:5173 SMTP_USER=<gmail> SMTP_PASS=<senha de app> CONFIRM_EMAILS=1 \
   SUPABASE_ACCESS_TOKEN=<token> node supabase/auth/apply-auth-config.mjs <ref do caju-teste>
   ```
   (Sem `TURNSTILE_SECRET` no ensaio, o captcha fica desligado. Para testar o captcha, use a secret de teste `1x0000000000000000000000000000000AA` e a site key `1x00000000000000000000AA` no site.)
3. Subir a API e o site localmente apontando para o caju-teste e fazer a **lista de conferência** abaixo.
4. Conferir que `delete from auth.users` funciona dentro de `delete_my_account()` no Supabase de verdade (excluir uma conta de teste em Ajustes → Conta).

## 2. Produção (nesta ordem; ela impede que alguém fique trancado)

1. Contas sem confirmação: em 18/12/2026 eram **0** de 3 (`select count(*) filter (where email_confirmed_at is null), count(*) from auth.users`). Se aparecer alguma, rode `update auth.users set email_confirmed_at = now() where email_confirmed_at is null` antes do passo 5.
2. `conferencia.sql` → aplicar a `0012_account.sql` → `conferencia.sql` tem de dar **idêntica** → `conferencia_rls.sql` = `RLS OK`.
3. Vercel (site): criar a variável `VITE_TURNSTILE_SITE_KEY`. Na API, conferir se o `ALLOWED_ORIGIN` tem o endereço real do site. Juntar o branch ao `main` e esperar o deploy dos dois. Enquanto o captcha não estiver ligado no Supabase, o token que o site manda é ignorado, então nada quebra.
4. Configuração **com a confirmação ainda desligada**:
   ```bash
   SITE_URL=<site> SMTP_USER=<gmail> SMTP_PASS=<senha de app> TURNSTILE_SECRET=<secret> CONFIRM_EMAILS=0 \
   SUPABASE_ACCESS_TOKEN=<token> node supabase/auth/apply-auth-config.mjs pynxfpvelswhzdudfuhb
   ```
   Testar: entrar (com captcha) e "Esqueci minha senha" (o e-mail chega em português, com remetente CaJu).
5. Repetir o comando com `CONFIRM_EMAILS=1`. A confirmação fica ligada. (Rodar o script sem `TURNSTILE_SECRET` deixa o captcha como está; para desligar de propósito, use `CAPTCHA=0`.)
6. GitHub → Settings → Secrets → Actions: `SUPABASE_DB_URL`, `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`. Em Actions → "Backup do banco" → Run workflow, os dois jobs têm de ficar verdes e o `.dump` tem de aparecer. O sinal de vida roda toda segunda e quinta; o backup, só na segunda.
7. Teste de restauração: baixar o `.dump`, criar um banco vazio num Postgres 17 local e rodar `pg_restore --no-owner -d <banco> --schema=public caju-AAAA-MM-DD.dump`. A contagem `select count(*) from public.people` tem de bater com a produção.
8. Painel de segurança do Supabase (Advisors): os avisos que sobrarem precisam ser só os descritos como intencionais no topo da `0012_account.sql`. A proteção contra senhas vazadas é do plano pago e fica de fora.

## Lista de conferência

Faça no site de produção, com um e-mail pessoal que não seja o do Caio nem o da Júlia, pelo celular e pelo computador.

- [ ] Criar conta → o e-mail chega na caixa de entrada em até 1 minuto, em português, com remetente CaJu
- [ ] Abrir o link **no celular** (a conta foi criada no computador) → entra logado em `/montar`
- [ ] Abrir o mesmo link de novo → "Este link já foi usado ou venceu"
- [ ] Criar conta com um e-mail que já tem conta → a mesma tela "Confira seu e-mail", sem erro e sem dizer que a conta existe
- [ ] Reenviar e-mail → o botão espera 60 s
- [ ] Entrar antes de confirmar (com outra conta) → mensagem + "Reenviar e-mail de confirmação"
- [ ] Esqueci minha senha → senha nova → entra com ela; a antiga não funciona mais
- [ ] Convite: gerar no casal → a outra pessoa cria a conta → confirma **no mesmo aparelho** → aceita → vê o quadro do casal
- [ ] Convite: o mesmo, confirmando **em outro aparelho** (se cair em `/montar` em vez do convite, anotar aqui; abrir o link do convite de novo resolve)
- [ ] Captcha: com bloqueador de anúncios, aparece a mensagem e o botão fica desabilitado; sem bloqueador, passa sem ninguém perceber
- [ ] Ajustes → trocar senha (com a atual errada → "Senha atual errada")
- [ ] Ajustes → trocar e-mail: chegam os dois e-mails; depois do primeiro clique, "Falta confirmar…"; depois do segundo, "E-mail trocado"
- [ ] Ajustes → baixar dados (o JSON tem todas as tabelas)
- [ ] Ajustes → sair de todos os aparelhos (a outra janela cai no login na próxima ação)
- [ ] Excluir uma conta de teste sozinha → não entra mais; o espaço sumiu do banco
- [ ] Excluir uma conta de teste num casal em que os dois têm login → a outra pessoa continua com tudo e pode convidar
- [ ] `/termos` e `/privacidade` abrem deslogado
- [ ] `curl -sI <site>` mostra os 6 cabeçalhos de segurança; o console do navegador sem erros de CSP (login, fontes, captcha e o app offline funcionando)
- [ ] O backup da semana apareceu no GitHub Actions
- [ ] Caio e Júlia continuam entrando normalmente com as contas de antes

## Resultados

**25/12/2026: migração 0012**
- Ensaio no caju-teste: aplicada; a exclusão de uma conta de teste funcionou no Supabase de verdade (`delete from auth.users` dentro da função), sem deixar nada gravado.
- Produção: aplicada. Impressão digital das 10 tabelas e das contas **idêntica** antes e depois (5 contas, 4 espaços, 5 pessoas, 293 itens). As 10 políticas de RLS esperadas, nenhuma tabela sem RLS, e só `invite_info` abre sem login.
- Contas sem confirmação: 0 de 5.
- Endereços no ar: site `https://financas-casal-web.vercel.app`, API `https://financas-casal-api-two.vercel.app`.

**Falta:** Site URL e Redirect URLs no Supabase, juntar o branch ao `main`, captcha, segredos do backup, Gmail, confirmação de e-mail e a lista de conferência.
