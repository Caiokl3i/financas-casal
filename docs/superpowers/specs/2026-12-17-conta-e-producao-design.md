# Conta completa e pronto para divulgar — design

Aprovado pelo Caio em 17/12/2026.

## Por quê

O CaJu vai ser passado para outras pessoas. Hoje a confirmação de e-mail está
desligada, quem esquece a senha perde a conta, os links de e-mail apontariam para
`localhost:3000` e não há termos nem privacidade. A meta é um sistema em que um
desconhecido cria conta, recupera a senha e confia os dados dele, tudo de graça.

## Objetivos

- Confirmação de e-mail obrigatória, com reenvio, e-mails em português e remetente "CaJu".
- "Esqueci minha senha" com tela de senha nova.
- Convite continua funcionando com confirmação ligada (inclusive abrindo o e-mail em outro aparelho).
- Ajustes → Conta: trocar senha, trocar e-mail, sair de todos os aparelhos, baixar meus dados, excluir conta.
- Captcha invisível (Cloudflare Turnstile) no cadastro, login e recuperação.
- Termos de uso e Política de Privacidade (LGPD).
- Configuração revisada: endereço do site, URLs permitidas, cabeçalhos de segurança, avisos do banco.
- Backup semanal do banco e "sinal de vida" para o projeto gratuito não pausar.
- Lista de conferência ponta a ponta antes de divulgar.

## Não-objetivos

- Domínio próprio (fica para depois; nada depende dele).
- Login com Google, verificação em duas etapas, planos pagos.
- Proteção contra senhas vazadas (só existe no Supabase Pro).

## Restrição: tudo de graça

| Peça | Como |
|---|---|
| E-mail | SMTP do Gmail com uma conta só do CaJu e senha de app (~500 e-mails/dia) |
| Captcha | Cloudflare Turnstile (grátis), ligado no próprio Supabase Auth |
| Backup e sinal de vida | GitHub Actions no repositório privado |
| Site, API, banco | Planos gratuitos da Vercel e do Supabase, sem mudança |

## Abordagens consideradas

1. **Gmail SMTP (escolhida):** grátis, chega na caixa de entrada, sem domínio. Remetente é um @gmail.com.
2. **Resend/Brevo sem domínio:** Resend só envia para o próprio dono sem domínio; Brevo com remetente @gmail tende a cair no spam.
3. **SMTP padrão do Supabase:** 2 e-mails por hora, em inglês. Inviável para outras pessoas.

## Decisões de como fazer (chamadas do Claude)

- Links dos e-mails usam `token_hash` e caem numa tela do site (`/auth/confirmar`) que chama
  `verifyOtp`. Funciona mesmo abrindo o e-mail em outro aparelho (o fluxo padrão com PKCE não).
- O convite passa o token no `#` do link de confirmação, que nunca vai para servidor nenhum.
- Excluir conta é uma função do banco (`delete_my_account`), como as outras: a API continua sem segredos.
- Captcha via configuração nativa do Supabase Auth; o site manda `captchaToken`.
