# Etapa 3: convite por link (plano)

Fonte: spec `docs/superpowers/specs/2026-12-16-espacos-sozinho-e-casal-design.md`, seções 5.2 e 6.
Execução: direto no chat, com uma revisão de segurança por agente no fim.

## Decisões

- **A conta nasce pelo cadastro normal, não dentro do banco.**
  - A spec previa `accept_invite(token, email, senha, …)` criando o usuário em `auth.users`, como o antigo `first_access`.
  - Com o cadastro aberto (etapa 2), a página do convite faz `signUp` com o e-mail e a senha que a pessoa digitar e depois chama `accept_invite(token, nome, cor)`, já logada.
  - Assim, nenhuma senha passa por SQL e o banco não grava nada direto no esquema `auth`.
- **Quem já tem conta sem espaço** entra e abre o link de novo; aí só aceita.
  - Quem já tem um espaço recebe "Você já tem um espaço". Juntar contas fica fora.
- **Se o convite falhar depois do `signUp`** (vencido, cancelado), a conta fica sem espaço e o site manda para "Montar meu espaço", como qualquer conta nova.
- **Token:** 32 bytes aleatórios em hexadecimal.
  - O banco guarda só o `sha256`.
  - O token aparece uma vez, na hora de gerar, e vale 7 dias e um uso.
  - Gerar outro cancela o anterior.
- **Só quem criou o espaço** (`spaces.created_by`) convida e cancela (spec 5.5).

## Banco: `0010_invites.sql`

- **Tabela `invites`:** `id`, `space_id`, `person_id`, `token_hash` (único), `expires_at`, `used_at`, `revoked_at`, `created_by`, `created_at`.
  - RLS ligada, sem nenhuma policy e sem grants para `anon` e `authenticated`: o acesso é só pelas funções.
  - FK composta `(person_id, space_id)` para `people`.
- **`create_invite(person_id) → text` (token):**
  - só para o criador do espaço;
  - a pessoa tem de ser do espaço e ainda sem conta;
  - cancela os convites abertos dessa pessoa.
- **`revoke_invite(person_id)`:** só para o criador.
- **`pending_invites() → (person_id, expires_at)`:** convites abertos do meu espaço.
- **`invite_info(token) → json`:**
  - pode ser chamada por `anon`;
  - devolve `{status: ok|invalid, inviter, name, color, takenColor}`;
  - não devolve nada financeiro.
- **`accept_invite(token, name, color)`:**
  - para usuário logado sem pessoa;
  - token válido → liga `people.user_id`, grava nome e cor e marca `used_at`, tudo numa transação.
- **`MeView.space.canInvite`:** vem de `spaces.created_by = auth.uid()`.
- **Teste:** `supabase/tests/40_invites_test.sql`.

## API

| Rota | Quem chama |
|---|---|
| `POST /invites` `{personId}` → `{token, expiresAt}` | criador |
| `GET /invites` → pendentes | criador |
| `DELETE /invites/:personId` | criador |
| `POST /invites/info` `{token}` | pública (`@Public`); token no corpo para não ir a logs |
| `POST /invites/accept` `{token, name, color}` | `@NoSpace`; limpa o cache do token |

## Site

- **`/convite#<token>`** (o token depois do `#` não vai ao servidor nem a logs): abre com ou sem login. Mostra "{Nome} te convidou para dividir o orçamento no CaJu".
  - **Sem login:** e-mail, senha, repetir senha, nome e cor (a cor do outro aparece desabilitada) → `signUp` → `accept`.
  - **Logado sem espaço:** só nome e cor → `accept`.
  - **Logado com espaço:** "Você já tem um espaço".
- **Ajustes:** para a outra pessoa sem conta, quando sou o criador:
  - botão "Convidar {nome}" → link com **Copiar** e **Compartilhar**;
  - "Convite enviado, vale até dd/mm", com **Cancelar convite** e **Gerar novo link**.

## Entrega

Ensaio no `caju-teste`, com casal criado e convite aceito ponta a ponta. Depois, com o "pode ir":
0010 na produção, merge no `main` e conferência.
