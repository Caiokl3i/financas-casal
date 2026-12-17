# CaJu para qualquer pessoa: espaços "sozinho" e "casal" — design

Data: 2026-12-16 · Status: aguardando aprovação final

## 1. Intenção e o porquê

Hoje o CaJu é o orçamento só do Caio e da Júlia: os dois e-mails estão fixos no banco, a tela de login tem "Sou o Caio / Sou a Júlia" e o quadro sempre mostra duas colunas azul e rosa.

O Caio quer compartilhar com amigos, e isso já serve de teste para ver se dá para vender. Qualquer pessoa deve conseguir:

- se cadastrar sozinha;
- escolher se vai usar **sozinha** ou **em casal**;
- dar nome e cor para cada pessoa;
- cuidar das próprias finanças sem enxergar as de mais ninguém.

**Sucesso agora:** um casal amigo consegue, sem ajuda do Caio, criar a conta, convidar o parceiro ou a parceira, montar o modelo fixo e usar o primeiro mês. Os dois entram cada um pelo próprio celular, com o próprio login. Para Caio e Júlia, nada muda nem se perde.

## 2. Objetivos, não-objetivos, anti-objetivos

**Objetivos**
- Cadastro aberto com e-mail e senha.
- **Espaço**: o conjunto de dados de uma pessoa ou de um casal. Todo dado pertence a um espaço.
- Espaço sozinho (1 coluna) e espaço casal (2 colunas).
- Link de convite para a segunda pessoa.
- Quem está sozinho pode virar casal depois, escolhendo a partir de qual mês a nova pessoa aparece.
- Nome e cor escolhidos por cada pessoa, numa paleta fixa.
- Migrar os dados atuais do Caio e da Júlia para o primeiro espaço, sem perder nada.

**Não-objetivos (por enquanto)**
- Envio do convite por e-mail (o link é compartilhado pelo WhatsApp ou copiado).
- Mais de 2 pessoas por espaço, ou uma pessoa em mais de um espaço.
- Sair do espaço, remover a outra pessoa, voltar de casal para sozinho, excluir conta. Por ora, isso o Caio resolve à mão no banco se acontecer.
- Cobrança, planos, página de vendas, novo nome da marca.
- Recuperação de senha por e-mail, se ainda não existir (usa a do Supabase se for trivial; fica a critério de quem implementar).

**Anti-objetivos (seria fracasso mesmo funcionando)**
- Uma pessoa ver, por qualquer caminho, dados de outro espaço.
- Caio e Júlia perderem histórico, ou terem de refazer o cadastro.
- Colocar na Vercel uma chave que enxerga o banco inteiro (a *service role key*). Hoje nenhum segredo fica lá, e isso continua.

## 3. Restrições do sistema atual

- A API (NestJS na Vercel) fala com o Supabase só com a *publishable key* e o token de quem está logado. Quem protege os dados são as regras **RLS** do Postgres (`docs/CONTEXTO.md`, seção 0). Tudo que precisa de mais poder (criar usuário, aceitar convite) é feito por funções `security definer` no banco, como `first_access()` faz hoje.
- Valores em centavos (`int`), datas de mês sempre no dia 1, fuso `America/Sao_Paulo` (`current_ref_month()`).
- Gatilhos já existentes que precisam continuar funcionando: auditoria (`set_audit`), `paid_at`, sincronização do modelo fixo com os meses futuros (`0004_template_sync.sql`).
- Projeto Supabase em produção: **Finance-lovers** (`pynxfpvelswhzdudfuhb`), com os dados reais do casal.

## 4. Abordagens consideradas

| | Como separa os espaços | Troca |
|---|---|---|
| **A. No banco (escolhida)** | Coluna `space_id` em toda tabela; RLS só libera linhas do espaço de que o usuário é membro | Mais trabalho de uma vez (todas as tabelas e regras), mas um filtro esquecido na API não vaza nada |
| B. Só na API | Coluna `space_id`; a API filtra, usando uma chave que enxerga tudo | Mais rápido, mas um filtro esquecido mostra as finanças de um casal para outro, e exige a service role key na Vercel |
| C. Um banco por espaço | Isolamento total | Pesado demais para o Supabase e para o tamanho do projeto |

O Caio escolheu **A**, porque o produto guarda dinheiro de terceiros e a segurança precisa estar no banco.

## 5. O que foi decidido (com o Caio)

### 5.1 Cadastro de quem cria o espaço
1. Tela "Criar conta": e-mail e senha. Cadastro normal do Supabase, **sem e-mail de confirmação por enquanto** (decidido com o Caio: desligar "Confirm email" no painel do Supabase). A pessoa cria a conta e já entra. Risco aceito: e-mail digitado errado não recupera a senha. **Antes de vender:** configurar envio próprio (Resend ou similar, com domínio) e religar a confirmação.
2. Depois de confirmar e entrar, a pessoa cai na tela **"Montar meu espaço"**:
   - escolhe **Sozinho** ou **Casal**;
   - informa o próprio nome e a própria cor;
   - se escolheu Casal, informa também o **nome e a cor da outra pessoa** (sem e-mail e sem senha).
3. Ao confirmar, o espaço é criado e ela entra direto no quadro do mês atual, com o modelo fixo vazio.

### 5.2 Convite da segunda pessoa (link)
- No espaço Casal, a coluna da outra pessoa já existe desde a criação, e dá para lançar coisas nela antes de ela entrar.
- Quem criou toca em **"Convidar [nome]"**. O sistema gera um link único (`/convite/<token>`) e oferece **Compartilhar** (menu de compartilhamento do celular) e **Copiar**.
- O link **vale uma vez**, **expira em 7 dias** e pode ser **cancelado** por quem convidou. Gerar outro invalida o anterior.
- A outra pessoa abre o link e vê "**[Nome] te convidou para dividir o orçamento no CaJu**". Ela digita **o próprio e-mail**, **cria a própria senha** e confere o nome e a cor (pode mudar). Ao aceitar, a conta é criada já confirmada (o link prova o convite), fica ligada à coluna dela, e ela entra direto no espaço.
- Ninguém sabe a senha de ninguém, e não existe senha provisória.
- Se o e-mail digitado já tiver conta no CaJu, a mensagem é "Este e-mail já tem conta". Juntar contas existentes fica fora do escopo.

### 5.3 De sozinho para casal
- Num espaço Sozinho existe a opção **"Adicionar outra pessoa"**: nome, cor e **"A partir de qual mês?"** (o mês atual ou um mês seguinte; meses passados também podem ser escolhidos).
- Meses **antes** do mês escolhido continuam com uma coluna só, como eram.
- Do mês escolhido **em diante**, a nova pessoa aparece com a coluna **vazia**. Os lançamentos dela vêm do modelo fixo dela, que começa vazio.
- Depois disso, o convite funciona igual ao 5.2.

### 5.4 Cores
- Paleta fixa de 6 a 8 cores que combinem com o visual do CaJu (azul e rosa atuais incluídos). As duas pessoas de um espaço **não podem ter a mesma cor**.
- Cada pessoa pode trocar o próprio nome e a própria cor depois.
- **Destinos da sobra** (*decisão de design*): continuam com cor livre, escolhida da paleta mais o preto (`ink`), como hoje. Não ficam presos a uma pessoa, então trocar a cor de uma pessoa não muda os destinos já criados. Na migração: rosa → rosa, azul → azul, preto → preto.

### 5.5 Permissões dentro do espaço
- As duas pessoas têm os mesmos poderes sobre os dados. Só quem criou o espaço convida e cancela o convite. *(Decisão de design, não pedida explicitamente.)*

## 6. Modelo de dados proposto

> Nomes são sugestão; quem implementar pode ajustar.

**Novas tabelas**
- `spaces`: `id`, `kind` (`solo` | `couple`), `created_by` (`auth.users.id`), `created_at`.
- `invites`: `id`, `space_id`, `person_id` (a coluna que será ocupada), `token_hash` (guardar só o hash), `expires_at`, `used_at`, `revoked_at`, `created_by`.

**`people` vira "pessoa do espaço" (a coluna do quadro)**
- `+ space_id` (obrigatório)
- `+ user_id` (`auth.users.id`, **nulo enquanto a pessoa não aceitou o convite**; único: um usuário pertence a no máximo um espaço)
- `+ starts_on date` (dia 1 do mês em que a pessoa passa a aparecer; para os fundadores, um mês bem antigo ou o primeiro mês do espaço)
- `email` deixa de ser a identidade. Pode ser removido ou mantido só como informação (decisão de quem implementar).
- `color` deixa de ser o enum `blue | pink` e passa a ser a paleta (enum novo ou `text` com `check`). Única por espaço.

**`space_id` em todas as tabelas de dados**: `template_items`, `template_allocations`, `months`, `month_items`, `month_allocations`, `shopping_items`, `achievements`. Nas tabelas filhas (itens de mês) pode vir do pai, mas ter a coluna direto simplifica a RLS. Escolha de quem implementar, desde que a RLS fique simples e indexada.

**`months.ref_month`**: o `unique` passa a ser `(space_id, ref_month)`.

**Função central**: `current_space_id()` (`security definer`, estável) devolve o espaço do usuário logado a partir de `people.user_id = auth.uid()`. Substitui o uso de `current_person_id()` nas regras. `current_person_id()` continua existindo para a auditoria, agora por `user_id`.

**RLS**: toda tabela de dados com `space_id = (select current_space_id())` em `using` e `with check`. `people` e `spaces`: leitura só do próprio espaço; escrita de nome e cor só da própria linha, ou da linha ainda sem `user_id` no próprio espaço. `invites`: sem acesso direto; tudo por funções.

**Funções (`security definer`, chamadas pela API)**
- `create_space(kind, my_name, my_color, partner_name?, partner_color?)`: só para usuário logado sem espaço.
- `create_invite(person_id)` → token em texto puro, devolvido uma vez; `revoke_invite(person_id)`.
- `invite_info(token)` → nome de quem convidou, nome e cor sugeridos (público, sem dados financeiros).
- `accept_invite(token, email, password, name, color)`: cria o usuário confirmado (como `first_access` faz hoje), liga a `people.user_id` e marca o convite como usado. Tudo numa transação. Recusa token vencido, usado ou cancelado.
- `add_person(name, color, starts_on)`: espaço sozinho vira casal.
- `ensure_month(ref)`: passa a criar o mês **no espaço do usuário** e a copiar o modelo fixo **só das pessoas com `starts_on <= ref`**.
- Gatilhos de sincronização do modelo (`0004`): ao inserir item de modelo de uma pessoa, só copiar para meses futuros `>= starts_on` dela.

**Removidos**: `guard_signup` (cadastro passa a ser aberto) e `first_access` (substituída por `accept_invite`). A rota `POST /auth/first-access` sai.

## 7. Migração dos dados do Caio e da Júlia

Numa migração só, dentro de uma transação:
1. Criar o espaço `couple` do Caio e da Júlia.
2. Preencher `space_id` de todas as linhas existentes com esse espaço e depois tornar a coluna obrigatória.
3. Ligar `people.user_id` às contas atuais em `auth.users`, pelo e-mail.
4. `starts_on` dos dois = o mês mais antigo existente (ou anterior).
5. Converter as cores atuais para a nova paleta (azul → azul, rosa → rosa).
6. Trocar as regras de acesso pelas novas.

**Teste obrigatório antes de produção (decidido com o Caio):** num **projeto Supabase gratuito separado**, só para teste:
1. aplicar as migrações `0001`–`0006`;
2. criar as contas de teste nos e-mails do Caio e da Júlia (pela `first_access`, que ainda existe nesse ponto);
3. copiar os dados atuais de produção (exportados em SQL, sem `auth.users`);
4. rodar a migração nova e conferir que os totais de alguns meses, as compras e as conquistas continuam idênticos, e que um terceiro usuário de teste não enxerga nada disso.

## 8. Telas e API afetadas

- **Login** (`apps/web/src/pages/LoginPage.tsx`): sai "Sou o Caio / Sou a Júlia" e a aba "Primeiro acesso". Entram "Entrar" e "Criar conta".
- **Novas telas**: Montar meu espaço; Convite (`/convite/:token`, acessível sem login); Ajustes do espaço (nome e cor, convidar ou cancelar convite, adicionar outra pessoa).
- **Quadro** (`apps/web/src/components/Board.tsx`, `global.css`): 1 ou 2 colunas conforme as pessoas ativas naquele mês. As classes de cor dos cartões passam a vir da paleta. Os destinos da sobra também usam a paleta (hoje `pink | blue | ink`).
- **Textos no singular para o espaço Sozinho** (*decisão de design*): os poucos rótulos escritos para duas pessoas ("Queremos conquistar", "Já conquistamos", "Já compramos", "dividir") mudam conforme o tipo do espaço ("Quero conquistar", "Já conquistei"…). É uma tabela pequena de textos por tipo, sem reescrever telas.
- **Modelo fixo mostra todas as pessoas do espaço** (*decisão de design*), inclusive quem ainda vai começar num mês futuro, para dar para preencher o modelo dela antes. O quadro do mês mostra só as pessoas ativas naquele mês.
- **Textos fixos com "Caio e Júlia"** (comentários, placeholder "Para a Júlia", cabeçalho do CSS): trocar por textos neutros.
- **API** (`apps/api/src/auth.ts`): o `AuthGuard` passa a achar a pessoa por `user_id`, não por e-mail. Usuário logado **sem espaço** recebe um estado próprio (ex.: `GET /me` devolve `space: null`) para o site mandar à tela "Montar meu espaço", em vez de 403. Novas rotas para espaço, convite e pessoa. `GET /people` passa a filtrar por mês (pessoas ativas).
- **Totais** (`common/totals.ts` e a cópia em `apps/web/src/lib/api.ts`): já são por pessoa e não dependem de haver duas. Conferir com 1 pessoa.

## 9. Etapas de entrega

Cada etapa funciona sozinha, é testada pelo Caio antes da próxima e vai para produção separada.

1. **Separação por espaço.** Tabelas, RLS, migração dos dados, `AuthGuard` por `user_id`, cores na paleta. Para Caio e Júlia, nada muda visualmente.
2. **Cadastro aberto e "Montar meu espaço"** (sozinho ou casal, nomes e cores), quadro com 1 ou 2 colunas, login novo.
3. **Link de convite.**
4. **Sozinho → casal**, escolhendo o mês.

**Forma de trabalho:** plano escrito por etapa; um agente por tarefa, em sequência, com revisão entre tarefas.

## 10. Deixado para quem implementar
- Nomes exatos de tabelas, colunas, funções e rotas.
- As cores exatas da paleta (6 a 8, no estilo de `docs/marca/GUIA.md`).
- Visual das novas telas, seguindo a linguagem atual.
- Se `space_id` fica nas tabelas filhas ou vem do pai.
- Se `people.email` é removido ou só deixa de ser usado.
- Limpar o cache de 60 s do `AuthGuard` (ou não cachear "sem espaço") para o usuário entrar no espaço logo após `create_space`.
- Testes automatizados de RLS (recomendado: um teste que entra como usuário de outro espaço e confirma que não vê nada).
