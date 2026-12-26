/** Links dos e-mails do login (confirmar conta, senha nova, troca de e-mail). */

export type LinkType = 'signup' | 'email' | 'recovery' | 'email_change';

const TYPES: readonly LinkType[] = ['signup', 'email', 'recovery', 'email_change'];

/** Guarda o token do convite enquanto a pessoa confirma o e-mail (mesmo aparelho). */
export const PENDING_INVITE_KEY = 'caju:convite-pendente';

/** Lê `?token_hash=…&type=…&next=…`; `null` se faltar o token ou o tipo for desconhecido. */
export function parseConfirmLink(search: string): { tokenHash: string; type: LinkType; next: string | null } | null {
  const q = new URLSearchParams(search);
  const tokenHash = q.get('token_hash');
  const type = q.get('type') as LinkType | null;
  if (!tokenHash || !type || !TYPES.includes(type)) return null;
  return { tokenHash, type, next: q.get('next') || null };
}

/**
 * Para onde ir depois de confirmar: só caminhos do próprio site (nada de
 * redirecionamento aberto). O `#` atual vai junto (é onde fica o token do convite).
 */
export function safeNext(next: string | null, origin: string, hash: string, fallback: string): string {
  if (!next) return fallback;
  let url: URL;
  try {
    url = new URL(next, origin);
  } catch {
    return fallback;
  }
  if (url.origin !== origin) return fallback;
  return url.pathname + url.search + (hash || url.hash);
}

export const signupRedirect = (origin: string) => `${origin}/`;
export const inviteRedirect = (origin: string, token: string) => `${origin}/convite#${token}`;
export const recoveryRedirect = (origin: string) => `${origin}/nova-senha`;

export type ConfirmOutcome = 'recovery' | 'email_change_pending' | 'email_change_done' | 'signup';

/**
 * O que fazer depois do verifyOtp. Na troca de e-mail segura são dois links: depois do
 * primeiro, o Supabase volta sem sessão (e `user` é só um recado) ou com `new_email` ainda lá.
 */
export function confirmOutcome(
  type: LinkType,
  data: { session: unknown; user: { new_email?: string | null } | Record<string, unknown> | null },
): ConfirmOutcome {
  if (type === 'recovery') return 'recovery';
  if (type === 'email_change') {
    const pending = !data.session || !!(data.user as { new_email?: string | null } | null)?.new_email;
    return pending ? 'email_change_pending' : 'email_change_done';
  }
  return 'signup';
}
