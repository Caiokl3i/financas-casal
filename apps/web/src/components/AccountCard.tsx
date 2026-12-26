import { FormEvent, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { authErrorMessage } from '../lib/account';
import { useCaptcha } from '../lib/captcha';
import { deleteAccountWarning, type SpaceKind } from '../lib/copy';
import { supabase } from '../lib/supabase';

type Msg = { ok: boolean; text: string } | null;

const Banner = ({ msg }: { msg: Msg }) =>
  msg ? (
    <div className={`banner ${msg.ok ? 'info' : 'error'}`} role={msg.ok ? 'status' : 'alert'} style={{ margin: 0 }}>
      <span>{msg.text}</span>
    </div>
  ) : null;

type Section = 'email' | 'password' | 'delete' | null;

/** Ajustes → Conta: e-mail, senha, sair de todos os aparelhos, baixar dados e excluir conta. */
export function AccountCard({ email, kind, partnerHasAccount }: { email: string | null; kind: SpaceKind; partnerHasAccount: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const [open, setOpen] = useState<Section>(null);
  const [msg, setMsg] = useState<Msg>(notice ? { ok: true, text: notice } : null);
  const toggle = (s: Section) => { setOpen(open === s ? null : s); setMsg(null); };

  return (
    <div className="card" style={{ marginBottom: 18 }}>
      <div className="form">
        <strong>Conta</strong>
        <p className="hint" style={{ margin: 0 }}>Você entra com <b>{email}</b>.</p>
        <Banner msg={msg} />
        <div className="tabs" style={{ margin: 0, flexWrap: 'wrap' }}>
          <button type="button" className={`pill${open === 'email' ? ' on' : ''}`} onClick={() => toggle('email')}>Trocar e-mail</button>
          <button type="button" className={`pill${open === 'password' ? ' on' : ''}`} onClick={() => toggle('password')}>Trocar senha</button>
        </div>
        {open === 'email' && <EmailForm onDone={(m) => { setMsg(m); if (m.ok) setOpen(null); }} />}
        {open === 'password' && email && <PasswordForm email={email} onDone={(m) => { setMsg(m); if (m.ok) setOpen(null); }} />}
        <div className="tabs" style={{ margin: 0, flexWrap: 'wrap' }}>
          <SignOutAll onError={setMsg} />
          <DownloadData onDone={setMsg} />
        </div>
        <button type="button" className={`pill danger${open === 'delete' ? ' on' : ''}`} onClick={() => toggle('delete')}>
          Excluir conta
        </button>
        {open === 'delete' && (
          <DeleteForm
            warning={deleteAccountWarning(kind, partnerHasAccount)}
            onDeleted={() => navigate('/login', { replace: true, state: { notice: 'Conta excluída' } })}
            onError={setMsg}
          />
        )}
      </div>
    </div>
  );
}

function EmailForm({ onDone }: { onDone: (m: NonNullable<Msg>) => void }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser(
      { email: value.trim().toLowerCase() },
      { emailRedirectTo: `${window.location.origin}/ajustes` },
    );
    setBusy(false);
    if (error) return onDone({ ok: false, text: authErrorMessage(error) });
    onDone({ ok: true, text: 'Mandamos um link para o e-mail atual e outro para o novo. A troca vale depois de confirmar os dois.' });
  };
  return (
    <form className="form" onSubmit={submit} style={{ padding: 0 }}>
      <label>
        E-mail novo
        <input className="field" type="email" autoComplete="email" required value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button type="submit" className="pill blue" disabled={busy || !value.trim()}>{busy ? 'Enviando…' : 'Mandar link'}</button>
    </form>
  );
}

function PasswordForm({ email, onDone }: { email: string; onDone: (m: NonNullable<Msg>) => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [next2, setNext2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Conferir a senha atual é um login: com captcha ligado, ele precisa de token.
  const captcha = useCaptcha();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (next.length < 8) return setError('A senha precisa ter pelo menos 8 caracteres.');
    if (next !== next2) return setError('As duas senhas não são iguais.');
    setBusy(true);
    try {
      const check = await supabase.auth.signInWithPassword({ email, password: current, options: { captchaToken: captcha.token ?? undefined } });
      captcha.reset();
      if (check.error) {
        return setError(check.error.code === 'invalid_credentials' ? 'Senha atual errada.' : authErrorMessage(check.error));
      }
      const { error: err } = await supabase.auth.updateUser({ password: next });
      if (err) return setError(authErrorMessage(err));
      onDone({ ok: true, text: 'Senha trocada' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} style={{ padding: 0 }}>
      <label>
        Senha atual
        <input className="field" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label>
        Senha nova
        <input className="field" type="password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label>
        Repita a senha nova
        <input className="field" type="password" autoComplete="new-password" required value={next2} onChange={(e) => setNext2(e.target.value)} />
      </label>
      {error && <div className="banner error" role="alert" style={{ margin: 0 }}><span>{error}</span></div>}
      {captcha.widget}
      <button type="submit" className="pill blue" disabled={busy || !captcha.ready}>{busy ? 'Salvando…' : 'Salvar senha nova'}</button>
    </form>
  );
}

/** Sai de todos os aparelhos (confirma no segundo toque). */
function SignOutAll({ onError }: { onError: (m: Msg) => void }) {
  const [armed, setArmed] = useState(false);
  const click = async () => {
    if (!armed) return setArmed(true);
    const { error } = await supabase.auth.signOut({ scope: 'global' });
    if (error) {
      setArmed(false);
      onError({ ok: false, text: authErrorMessage(error) });
    }
  };
  return (
    <button type="button" className={`pill${armed ? ' on' : ''}`} onClick={click} onBlur={() => setArmed(false)}>
      {armed ? 'Toque de novo para sair de todos' : 'Sair de todos os aparelhos'}
    </button>
  );
}

function DownloadData({ onDone }: { onDone: (m: Msg) => void }) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const data = await api<unknown>('/me/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `caju-dados-${new Date().toISOString().slice(0, 10)}.json`;
      // Safari e Firefox só baixam se o link estiver na página e o endereço ainda valer.
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      onDone(null);
    } catch (err) {
      onDone({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="pill" onClick={download} disabled={busy}>
      {busy ? 'Preparando…' : 'Baixar meus dados'}
    </button>
  );
}

function DeleteForm({ warning, onDeleted, onError }: { warning: string; onDeleted: () => void; onError: (m: Msg) => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (typed !== 'EXCLUIR') return;
    setBusy(true);
    try {
      await api('/me', { method: 'DELETE' });
      await supabase.auth.signOut({ scope: 'local' });
      onDeleted();
    } catch (err) {
      onError({ ok: false, text: (err as Error).message });
      setBusy(false);
    }
  };
  return (
    <form className="form" onSubmit={submit} style={{ padding: 0 }}>
      <p style={{ margin: 0 }}>{warning}</p>
      <label>
        Digite EXCLUIR para confirmar
        <input className="field" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </label>
      <button type="submit" className="pill danger big-btn" disabled={busy || typed !== 'EXCLUIR'}>
        {busy ? 'Excluindo…' : 'Excluir minha conta'}
      </button>
    </form>
  );
}
