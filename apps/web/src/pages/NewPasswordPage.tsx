import { FormEvent, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authErrorMessage } from '../lib/account';
import { useSession } from '../lib/hooks';
import { prefersReducedMotion, rejectPassword } from '../lib/passwordFx';
import { supabase } from '../lib/supabase';
import { Logo } from '../components/Logo';

/** `/nova-senha`: aonde o link de "Esqueci minha senha" leva (já logado pelo link). */
export function NewPasswordPage() {
  const session = useSession();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const pwRef = useRef<HTMLInputElement>(null);

  const throwOut = async (message: string) => {
    const input = pwRef.current;
    if (prefersReducedMotion() || !input || !password) return setError(message);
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
    if (password.length < 8) return throwOut('A senha precisa ter pelo menos 8 caracteres.');
    if (password !== password2) return throwOut('As duas senhas não são iguais.');
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) return err.code === 'same_password' || err.code === 'weak_password' ? throwOut(authErrorMessage(err)) : setError(authErrorMessage(err));
    setDone(true);
    setTimeout(() => navigate('/', { replace: true }), 1500);
  };

  let body;
  if (session === undefined) {
    body = <p className="loading">Carregando…</p>;
  } else if (!session) {
    body = (
      <div className="card">
        <p>Este link venceu. Peça outro em Esqueci minha senha.</p>
        <p><Link className="pill blue" to="/login">Ir para o login</Link></p>
      </div>
    );
  } else if (done) {
    body = <div className="banner info" role="status"><span>Senha trocada. Entrando…</span></div>;
  } else {
    body = (
      <div className="card">
        <form className="form" onSubmit={submit}>
          <label>
            Senha nova
            <input className="field" type="password" ref={pwRef} autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label>
            Repita a senha
            <input className="field" type="password" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} />
          </label>
          <p className="hint">Mínimo de 8 caracteres.</p>
          {error && <div className="banner error" role="alert" style={{ margin: 0 }}><span>{error}</span></div>}
          <button type="submit" className="pill blue big-btn" disabled={busy}>{busy ? 'Salvando…' : 'Salvar senha nova'}</button>
        </form>
      </div>
    );
  }

  return (
    <main className="login">
      <Logo className="brand" alt="CaJu" width={169} height={64} />
      <h1>Crie uma senha nova</h1>
      {body}
    </main>
  );
}
