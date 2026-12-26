import { describe, expect, it } from 'vitest';
import { confirmOutcome, inviteRedirect, parseConfirmLink, recoveryRedirect, safeNext, signupRedirect } from './authLinks';

const O = 'https://caju.vercel.app';

describe('parseConfirmLink', () => {
  it('lê token, tipo e next', () => {
    expect(parseConfirmLink('?token_hash=abc&type=recovery&next=%2Fnova-senha')).toEqual({ tokenHash: 'abc', type: 'recovery', next: '/nova-senha' });
  });
  it('sem next devolve null no next', () => {
    expect(parseConfirmLink('?token_hash=abc&type=signup')).toEqual({ tokenHash: 'abc', type: 'signup', next: null });
  });
  it('aceita os quatro tipos', () => {
    for (const t of ['signup', 'email', 'recovery', 'email_change']) {
      expect(parseConfirmLink(`?token_hash=x&type=${t}`)?.type).toBe(t);
    }
  });
  it('recusa tipo desconhecido', () => {
    expect(parseConfirmLink('?token_hash=abc&type=magiclink')).toBeNull();
  });
  it('recusa sem token', () => {
    expect(parseConfirmLink('?type=signup')).toBeNull();
  });
});

describe('safeNext', () => {
  it('mesma origem vira caminho com o # atual', () => {
    expect(safeNext(`${O}/convite`, O, '#tok', '/')).toBe('/convite#tok');
  });
  it('# que veio codificado dentro do next (%23) também chega', () => {
    const link = parseConfirmLink(`?token_hash=a&type=signup&next=${encodeURIComponent(`${O}/convite#tok`)}`);
    expect(safeNext(link!.next, O, '', '/')).toBe('/convite#tok');
  });
  it('caminho relativo passa', () => {
    expect(safeNext('/ajustes?x=1', O, '', '/')).toBe('/ajustes?x=1');
  });
  it('outra origem cai no fallback', () => {
    expect(safeNext('https://mal.com/x', O, '', '/')).toBe('/');
  });
  it('// (outra origem sem esquema) cai no fallback', () => {
    expect(safeNext('//mal.com', O, '', '/')).toBe('/');
  });
  it('javascript: cai no fallback', () => {
    expect(safeNext('javascript:alert(1)', O, '', '/')).toBe('/');
  });
  it('sem next usa o fallback', () => {
    expect(safeNext(null, O, '', '/montar')).toBe('/montar');
  });
});

describe('redirecionamentos', () => {
  it('cadastro, convite e senha nova', () => {
    expect(signupRedirect(O)).toBe(`${O}/`);
    expect(inviteRedirect(O, 'tok')).toBe(`${O}/convite#tok`);
    expect(recoveryRedirect(O)).toBe(`${O}/nova-senha`);
  });
});

describe('confirmOutcome', () => {
  const session = { access_token: 't' };
  it('senha nova vai para /nova-senha', () => {
    expect(confirmOutcome('recovery', { session, user: { id: 'u' } })).toBe('recovery');
  });
  it('troca de e-mail com só um lado confirmado (sem sessão) fica pendente', () => {
    // O GoTrue responde {msg: "Confirmation link accepted…"} sem sessão; o supabase-js põe isso em data.user.
    expect(confirmOutcome('email_change', { session: null, user: { msg: 'Confirmation link accepted' } })).toBe('email_change_pending');
  });
  it('troca de e-mail com new_email ainda presente fica pendente', () => {
    expect(confirmOutcome('email_change', { session, user: { id: 'u', new_email: 'b@x.com' } })).toBe('email_change_pending');
  });
  it('troca de e-mail concluída', () => {
    expect(confirmOutcome('email_change', { session, user: { id: 'u' } })).toBe('email_change_done');
  });
  it('cadastro', () => {
    expect(confirmOutcome('signup', { session, user: { id: 'u' } })).toBe('signup');
    expect(confirmOutcome('email', { session, user: { id: 'u' } })).toBe('signup');
  });
});
