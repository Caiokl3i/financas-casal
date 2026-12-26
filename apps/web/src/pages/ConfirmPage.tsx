import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authErrorMessage } from '../lib/account';
import { confirmOutcome, parseConfirmLink, PENDING_INVITE_KEY, safeNext } from '../lib/authLinks';
import { supabase } from '../lib/supabase';
import { Logo } from '../components/Logo';

type State =
  | { kind: 'busy' }
  | { kind: 'error'; message: string; expired: boolean }
  | { kind: 'info'; message: string };

/** Para onde ir depois de confirmar a conta (o convite guardado tem preferência). */
function afterSignup(next: string | null, hash: string): string {
  const dest = safeNext(next, window.location.origin, hash, '/');
  const pending = localStorage.getItem(PENDING_INVITE_KEY);
  localStorage.removeItem(PENDING_INVITE_KEY);
  if (pending && !dest.startsWith('/convite')) return `/convite#${pending}`;
  return dest;
}

/**
 * `/auth/confirmar?token_hash=…&type=…&next=…`: destino de todos os links dos
 * e-mails. Funciona em qualquer aparelho (não depende de nada guardado no navegador).
 */
export function ConfirmPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ kind: 'busy' });
  const started = useRef(false); // o token vale uma vez só: nada de segunda chamada no StrictMode

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const link = parseConfirmLink(search);
    if (!link) {
      setState({ kind: 'error', message: 'Link incompleto. Abra de novo pelo e-mail.', expired: false });
      return;
    }
    supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: link.type }).then(({ data, error }) => {
      if (error) {
        setState({ kind: 'error', message: authErrorMessage(error), expired: error.code === 'otp_expired' });
        return;
      }
      switch (confirmOutcome(link.type, data)) {
        case 'recovery':
          return navigate('/nova-senha', { replace: true });
        case 'email_change_pending':
          return setState({ kind: 'info', message: 'Falta confirmar pelo link que mandamos para o outro e-mail.' });
        case 'email_change_done':
          return navigate('/ajustes', { replace: true, state: { notice: 'E-mail trocado' } });
        case 'signup':
          return navigate(afterSignup(link.next, hash), { replace: true });
      }
    });
  }, [search, hash, navigate]);

  return (
    <main className="login">
      <Logo className="brand" alt="CaJu" width={169} height={64} />
      <h1>{state.kind === 'busy' ? 'Confirmando…' : state.kind === 'info' ? 'Quase lá' : 'Não deu certo'}</h1>
      {state.kind === 'busy' && <p className="loading">Um instante…</p>}
      {state.kind === 'info' && (
        <div className="card">
          <p>{state.message}</p>
          <p><Link className="pill" to="/">Voltar ao CaJu</Link></p>
        </div>
      )}
      {state.kind === 'error' && (
        <div className="card">
          <div className="banner error" role="alert" style={{ margin: 0 }}><span>{state.message}</span></div>
          {state.expired && <p className="hint">Peça outro link na tela de entrar.</p>}
          <p><Link className="pill blue" to="/login">{state.expired ? 'Pedir outro link' : 'Ir para o login'}</Link></p>
        </div>
      )}
    </main>
  );
}
