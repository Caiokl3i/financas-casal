/** Regras puras das listas (compras e conquistas), testáveis sem banco. */
export const PAGE_SIZE = 10;

export interface ShoppingTotalsRow {
  done: boolean;
  amountCents: number | null;
}

/** Quanto falta comprar e quanto já compramos (itens sem valor contam como zero). */
export function shoppingTotals(rows: ShoppingTotalsRow[]) {
  let pendente = 0, comprado = 0, pendentesSemValor = 0, compradosCount = 0;
  for (const r of rows) {
    const v = r.amountCents ?? 0;
    if (r.done) { comprado += v; compradosCount++; }
    else { pendente += v; if (r.amountCents == null) pendentesSemValor++; }
  }
  return { pendente, comprado, pendentesSemValor, compradosCount };
}

/** Offset seguro vindo da query string (?offset=). */
export function parseOffset(raw: unknown): number {
  const n = Number(raw ?? 0);
  return Number.isInteger(n) && n >= 0 && n <= 100_000 ? n : 0;
}

/** Próximo offset para "Mostrar mais", ou null quando acabou. */
export function nextOffset(offset: number, got: number, total: number): number | null {
  const next = offset + got;
  return got > 0 && next < total ? next : null;
}

/** Data de hoje (AAAA-MM-DD) no horário de Brasília. */
export function todaySaoPaulo(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

/** "?status=" das conquistas: metas ("goal") ou já conquistadas ("done", padrão). */
export function parseStatus(raw: unknown): 'done' | 'goal' {
  return raw === 'goal' ? 'goal' : 'done';
}
