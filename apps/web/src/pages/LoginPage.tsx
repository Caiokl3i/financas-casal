import { FormEvent, useState } from 'react';
import { supabase } from '../lib/supabase';
import { authErrorMessage } from '../lib/account';
import { Logo } from '../components/Logo';

export function LoginPage() {
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const signup = tab === 'signup';

  const switchTab = (t: 'login' | 'signup') => { setTab(t); setError(null); setNotice(null); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (signup) {
      if (password.length < 8) return setError('A senha precisa ter pelo menos 8 caracteres.');
      if (password !== password2) return setError('As duas senhas não são iguais.');
    }
    setBusy(true);
    try {
      const creds = { email: email.trim().toLowerCase(), password };
      if (signup) {
        const { data, error } = await supabase.auth.signUp(creds);
        if (error) setError(authErrorMessage(error));
        else if (!data.session) setNotice('Confira seu e-mail para confirmar a conta');
      } else {
        const { error } = await supabase.auth.signInWithPassword(creds);
        if (error) setError(authErrorMessage(error));
      }
    } catch (err) {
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
