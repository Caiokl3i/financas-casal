import { FormEvent, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { recoveryRedirect, signupRedirect } from '../lib/authLinks';
import { ResendButton } from '../components/ResendButton';
import { useCaptcha } from '../lib/captcha';
import { authErrorMessage } from '../lib/account';
import { Logo } from '../components/Logo';
import { setAuthHold } from '../lib/authHold';
import { acceptPassword, prefersReducedMotion, rejectPassword } from '../lib/passwordFx';

/** Erros que são culpa da senha: esses jogam a senha fora (animação). */
const isPasswordError = (err: { code?: string; message?: string }) =>
  err.code === 'invalid_credentials' || err.code === 'weak_password' ||
  /invalid login|password should be/i.test(err.message ?? '');

/** O app já apareceu por baixo da animação (sem login e sem "Carregando…"). */
const appReady = () => !document.querySelector('main.login, .loading');

export function LoginPage() {
  const [tab, setTab] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Aviso vindo de outra tela (ex.: "Conta excluída").
  const location = useLocation();
  const [notice, setNotice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null);
  // E-mail mandado (confirmação da conta ou senha nova): troca o formulário pelo aviso.
  const [sentTo, setSentTo] = useState<{ email: string; kind: 'signup' | 'recovery' } | null>(null);
  // Tentou entrar sem ter confirmado o e-mail: oferece reenviar.
  const [unconfirmed, setUnconfirmed] = useState(false);
  const signup = tab === 'signup';
  const forgot = tab === 'forgot';
  const pwRef = useRef<HTMLInputElement>(null);
  const captcha = useCaptcha();
  const captchaToken = () => captcha.token ?? undefined;
  const origin = window.location.origin;
  const cleanEmail = () => email.trim().toLowerCase();

  const switchTab = (t: 'login' | 'signup' | 'forgot') => {
    setTab(t); setError(null); setNotice(null); setUnconfirmed(false); setSentTo(null);
  };

  const animate = !prefersReducedMotion();

  /** Senha recusada: as bolinhas são jogadas fora e a mensagem aparece depois. */
  const throwOut = async (message: string) => {
    const input = pwRef.current;
    if (!animate || !input || !password) {
      setError(message);
      return;
    }
    await rejectPassword(input, password.length, () => {
      setPassword('');
      setPassword2('');
      setError(message);
    });
    input.focus();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setNotice(null);
    setUnconfirmed(false);
    setBusy(true);
    try {
      if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail(), {
          redirectTo: recoveryRedirect(origin),
          captchaToken: captchaToken(),
        });
        captcha.reset();
        // Erro de envio (limite, captcha) aparece; "e-mail não existe" o Supabase não conta, e nós também não.
        if (error) return setError(authErrorMessage(error));
        return setSentTo({ email: cleanEmail(), kind: 'recovery' });
      }
      if (signup) {
        if (password.length < 8) return await throwOut('A senha precisa ter pelo menos 8 caracteres.');
        if (password !== password2) return await throwOut('As duas senhas não são iguais.');
      }
      // Segura a tela de login até a animação de "deu certo" cobrir a página.
      if (animate) setAuthHold(true);
      const creds = { email: cleanEmail(), password };
      const { data, error } = signup
        ? await supabase.auth.signUp({ ...creds, options: { emailRedirectTo: signupRedirect(origin), captchaToken: captchaToken() } })
        : await supabase.auth.signInWithPassword({ ...creds, options: { captchaToken: captchaToken() } });
      captcha.reset(); // cada token vale uma vez
      if (error) {
        setAuthHold(false);
        if (isPasswordError(error)) await throwOut(authErrorMessage(error));
        else setError(authErrorMessage(error));
        if (error.code === 'email_not_confirmed') setUnconfirmed(true);
      } else if (!data.session) {
        // Conta nova esperando confirmação, ou e-mail que já tem conta (o Supabase não diz qual).
        setAuthHold(false);
        setPassword('');
        setPassword2('');
        setSentTo({ email: creds.email, kind: 'signup' });
      } else if (animate && pwRef.current) {
        await acceptPassword(pwRef.current, password.length, {
          release: () => setAuthHold(false),
          ready: appReady,
        });
        return; // a tela de login já saiu
      } else {
        setAuthHold(false);
      }
    } catch (err) {
      setAuthHold(false);
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <Logo className="brand" alt="CaJu" width={169} height={64} />
      <h1>Seu dinheiro do mês</h1>
      <p className="lede">Veja quanto entra, quanto sai e o que sobra.</p>

      {sentTo ? (
        <div className="card">
          <div className="form">
            <h2 style={{ margin: 0 }}>Confira seu e-mail</h2>
            {sentTo.kind === 'signup' ? (
              <>
                <p>
                  Se <b>{sentTo.email}</b> ainda não tiver conta no CaJu, mandamos um link para confirmar. Ele vale por 1 hora.
                </p>
                <p className="hint">Já tem conta? Entre ou recupere a senha. Não chegou? Confira o spam.</p>
                <ResendButton email={sentTo.email} redirectTo={signupRedirect(origin)} captcha={captcha} />
              </>
            ) : (
              <>
                <p>
                  Se existir uma conta com <b>{sentTo.email}</b>, mandamos um link para criar uma senha nova. Ele vale por 1 hora.
                </p>
                <p className="hint">Não chegou? Confira o spam.</p>
              </>
            )}
            <button type="button" className="pill blue big-btn" onClick={() => switchTab('login')}>Voltar para Entrar</button>
          </div>
        </div>
      ) : (
        <>
          {!forgot && (
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={!signup} className={`pill${!signup ? ' on' : ''}`} onClick={() => switchTab('login')}>Entrar</button>
              <button role="tab" aria-selected={signup} className={`pill${signup ? ' on' : ''}`} onClick={() => switchTab('signup')}>Criar conta</button>
            </div>
          )}

          <div className="card">
            <form className="form" onSubmit={submit}>
              {forgot && (
                <>
                  <h2 style={{ margin: 0 }}>Esqueci minha senha</h2>
                  <p className="hint">Mandamos um link para você criar uma senha nova.</p>
                </>
              )}
              <label>
                E-mail
                <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              {!forgot && (
                <label>
                  {signup ? 'Crie sua senha' : 'Senha'}
                  <input
                    className="field"
                    type="password"
                    ref={pwRef}
                    autoComplete={signup ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
              )}
              {signup && (
                <>
                  <label>
                    Repita a senha
                    <input className="field" type="password" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} />
                  </label>
                  <p className="hint">Mínimo de 8 caracteres.</p>
                </>
              )}
              {error && <div className="banner error" role="alert" style={{ margin: 0 }}><span>{error}</span></div>}
              {notice && <div className="banner info" role="status" style={{ margin: 0 }}><span>{notice}</span></div>}
              {unconfirmed && <ResendButton email={cleanEmail()} redirectTo={signupRedirect(origin)} captcha={captcha} label="Reenviar e-mail de confirmação" />}
              <button type="submit" className="pill blue big-btn" disabled={busy || !captcha.ready}>
                {busy ? 'Um instante…' : forgot ? 'Mandar link' : signup ? 'Criar conta' : 'Entrar'}
              </button>
              {tab === 'login' && (
                <button type="button" className="link-btn" onClick={() => switchTab('forgot')}>Esqueci minha senha</button>
              )}
              {forgot && (
                <button type="button" className="link-btn" onClick={() => switchTab('login')}>Voltar para Entrar</button>
              )}
              {signup && (
                <p className="hint">
                  Ao criar a conta você concorda com os <Link to="/termos">Termos de uso</Link> e a{' '}
                  <Link to="/privacidade">Política de privacidade</Link>.
                </p>
              )}
            </form>
          </div>
        </>
      )}
      {captcha.widget}
      <p className="legal-links">
        <Link to="/termos">Termos de uso</Link> · <Link to="/privacidade">Privacidade</Link>
      </p>
    </main>
  );
}
