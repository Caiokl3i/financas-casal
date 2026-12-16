/** Utilitários de mês no formato "AAAA-MM", no fuso de São Paulo. */

export function currentYm(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')!.value;
  const m = parts.find((p) => p.type === 'month')!.value;
  return `${y}-${m}`;
}

export function addMonths(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Mês mais distante que pode ser aberto (1 à frente do atual). */
export const maxYm = () => addMonths(currentYm(), 1);

export function isValidYm(ym: string | undefined): ym is string {
  return !!ym && /^\d{4}-(0[1-9]|1[0-2])$/.test(ym);
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const s = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function relativeTime(iso: string, now = Date.now()): string {
  const diffSec = Math.round((new Date(iso).getTime() - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
  const abs = Math.abs(diffSec);
  if (abs < 60) return 'agora há pouco';
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
  return rtf.format(Math.round(diffSec / 86400), 'day');
}

const SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
/** "2026-12" → "Dez 2026" (para telas pequenas). */
export function monthShort(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return `${SHORT[m - 1]} ${y}`;
}

/** Último mês aberto nas abas do mês (para voltar a ele depois de ir em Compras ou Conquistas). */
let lastYm: string | null = null;
export function rememberYm(ym: string) {
  lastYm = ym;
}
export function lastOpenYm(): string {
  return lastYm ?? currentYm();
}
