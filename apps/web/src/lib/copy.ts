export type SpaceKind = 'solo' | 'couple';

const couple = {
  monthTitle: 'Nosso dinheiro do mês',
  monthLede: 'Quanto entra, quanto sai e o que fazemos com o que sobra.',
  templateTitle: 'Nosso modelo fixo',
  incomeHelp: 'O dinheiro que cada um recebe no mês.',
  expenseHelp: 'As contas e gastos fixos de cada um.',
  entraSaiLede: 'As entradas e as contas de cada um. Marque o quadradinho quando pagar.',
  shoppingTitle: 'Nossa lista de compras',
  shoppingLede: 'O que queremos comprar. Coloquem um valor médio para ter uma meta clara e marquem ✓ quando comprarem.',
  wantToBuy: 'Queremos comprar',
  buyPlaceholder: 'O que querem comprar?',
  boughtEmpty: 'Quando comprarem, o item aparece aqui',
  bought: 'Já compramos',
  achievementsTitle: 'Nossas conquistas',
  achievementsLede: 'O que queremos conquistar e o que já conseguimos juntos. Marquem ✓ quando realizarem uma meta.',
  wantToAchieve: 'Queremos conquistar',
  achieved: 'Já conquistamos',
  achievedConfirm: 'Sim, conquistamos!',
  achievedPlaceholder: 'O que conquistamos?',
  goalPlaceholder: 'O que queremos conquistar?',
  firstGoal: 'Anotem a primeira meta de vocês',
  firstWon: 'Nossa primeira conquista juntos',
  wonCount: (n: number) => `Já são ${n} conquistas juntos`,
  sobraEmpty: 'Quando vocês anotarem o que entra, a sobra aparece aqui e vocês escolhem para onde ela vai.',
  billsEmpty: 'Anotem as contas em Entra e sai',
  shoppingEmpty: 'Anotem o que querem comprar',
};

const solo: typeof couple = {
  monthTitle: 'Meu dinheiro do mês',
  monthLede: 'Quanto entra, quanto sai e o que faço com o que sobra.',
  templateTitle: 'Meu modelo fixo',
  incomeHelp: 'O dinheiro que você recebe no mês.',
  expenseHelp: 'As contas e gastos fixos.',
  entraSaiLede: 'Suas entradas e contas. Marque o quadradinho quando pagar.',
  shoppingTitle: 'Minha lista de compras',
  shoppingLede: 'O que quero comprar. Coloque um valor médio para ter uma meta clara e marque ✓ quando comprar.',
  wantToBuy: 'Quero comprar',
  buyPlaceholder: 'O que quero comprar?',
  boughtEmpty: 'Quando comprar, o item aparece aqui',
  bought: 'Já comprei',
  achievementsTitle: 'Minhas conquistas',
  achievementsLede: 'O que quero conquistar e o que já consegui. Marque ✓ quando realizar uma meta.',
  wantToAchieve: 'Quero conquistar',
  achieved: 'Já conquistei',
  achievedConfirm: 'Sim, conquistei!',
  achievedPlaceholder: 'O que conquistei?',
  goalPlaceholder: 'O que quero conquistar?',
  firstGoal: 'Anote sua primeira meta',
  firstWon: 'Minha primeira conquista',
  wonCount: (n: number) => `Já são ${n} conquistas`,
  sobraEmpty: 'Quando você anotar o que entra, a sobra aparece aqui e você escolhe para onde ela vai.',
  billsEmpty: 'Anote as contas em Entra e sai',
  shoppingEmpty: 'Anote o que quer comprar',
};

/** Textos que mudam entre quem usa sozinho (singular) e em casal (plural "nós"). */
export function copy(kind: SpaceKind) {
  return kind === 'solo' ? solo : couple;
}

/** Aviso antes de excluir a conta (Ajustes → Conta). */
export function deleteAccountWarning(kind: SpaceKind, partnerHasAccount: boolean): string {
  if (kind === 'couple' && partnerHasAccount) {
    return 'Isso apaga sua conta. O espaço continua com a outra pessoa, e sua coluna fica sem login. Não dá para desfazer.';
  }
  return 'Isso apaga sua conta e todos os dados do espaço: meses, listas e conquistas. Não dá para desfazer.';
}
