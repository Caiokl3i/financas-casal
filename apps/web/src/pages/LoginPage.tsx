import { FormEvent, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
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
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const signup = tab === 'signup';
  const pwRef = useRef<HTMLInputElement>(null);

  const switchTab = (t: 'login' | 'signup') => { setTab(t); setError(null); setNotice(null); };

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
    setBusy(true);
    try {
      if (signup) {
        if (password.length < 8) return await throwOut('A senha precisa ter pelo menos 8 caracteres.');
        if (password !== password2) return await throwOut('As duas senhas não são iguais.');
      }
      // Segura a tela de login até a animação de "deu certo" cobrir a página.
      if (animate) setAuthHold(true);
      const creds = { email: email.trim().toLowerCase(), password };
      const { data, error } = signup
        ? await supabase.auth.signUp(creds)
        : await supabase.auth.signInWithPassword(creds);
      if (error) {
        setAuthHold(false);
        if (isPasswordError(error)) await throwOut(authErrorMessage(error));
        else setError(authErrorMessage(error));
      } else if (!data.session) {
        setAuthHold(false);
        setNotice('Confira seu e-mail para confirmar a conta');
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

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={!signup} className={`pill${!signup ? ' on' : ''}`} onClick={() => switchTab('login')}>Entrar</button>
        <button role="tab" aria-selected={signup} className={`pill${signup ? ' on' : ''}`} onClick={() => switchTab('signup')}>Criar conta</button>
      </div>

      <div className="card">
        <form className="form" onSubmit={submit}>
          <label>
            E-mail
            <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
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
          <button type="submit" className="pill blue big-btn" disabled={busy}>
            {busy ? 'Um instante…' : signup ? 'Criar conta' : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  );
}
