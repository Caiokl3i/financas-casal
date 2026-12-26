import { FormEvent, ReactNode, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ColorPicker } from '../components/ColorPicker';
import { api, type InviteInfo, type MeView, type PersonColor } from '../lib/api';
import { authErrorMessage } from '../lib/account';
import { useMe, useSession } from '../lib/hooks';
import { currentYm } from '../lib/months';
import { supabase } from '../lib/supabase';
import { Logo } from '../components/Logo';
import { ResendButton } from '../components/ResendButton';
import { inviteRedirect, PENDING_INVITE_KEY } from '../lib/authLinks';
import { useCaptcha } from '../lib/captcha';

/**
 * `/convite#<token>`: o token vai depois do `#`, que o navegador não manda ao servidor
 * (não fica em logs). Abre com ou sem login.
 * Sem login: cria a conta (signUp) e já aceita. Logado sem espaço: só aceita.
 */
export function InvitePage() {
  const token = useLocation().hash.slice(1);
  const session = useSession();
  const me = useMe(!!session);
  const info = useQuery({
    queryKey: ['invite', token],
    queryFn: () => api<InviteInfo>('/invites/info', { method: 'POST', body: { token }, auth: false }),
    retry: false,
  });
  // Enquanto envia, o formulário fica na tela: o signUp troca a sessão e o /me recarrega no meio.
  const [sending, setSending] = useState(false);

  let body: ReactNode;
  if (sending && info.data?.status === 'ok') {
    body = <AcceptForm token={token} info={info.data} loggedIn={!!session} me={me.data} onSending={setSending} />;
  } else if (session === undefined || info.isLoading || (session && me.isLoading)) {
    body = <p className="loading">Carregando…</p>;
  } else if (info.error) {
    body = <div className="banner error" role="alert"><span>{(info.error as Error).message}</span></div>;
  } else if (session && me.data?.space) {
    body = (
      <div className="card">
        <p>Você já tem um espaço no CaJu. Juntar duas contas ainda não é possível.</p>
        <p><Link className="pill" to={`/m/${currentYm()}`}>Ir para o meu espaço</Link></p>
      </div>
    );
  } else if (!info.data || info.data.status !== 'ok') {
    body = (
      <div className="card">
        <p>Esse convite não vale mais: já foi usado, foi cancelado ou passou de 7 dias.</p>
        <p className="hint">Peça um link novo para quem te convidou.</p>
      </div>
    );
  } else {
    body = <AcceptForm token={token} info={info.data} loggedIn={!!session} me={me.data} onSending={setSending} />;
  }

  return (
    <main className="login">
      <Logo className="brand" alt="CaJu" width={169} height={64} />
      <h1>
        {info.data?.status === 'ok' && info.data.inviter
          ? `${info.data.inviter} te convidou para dividir o orçamento no CaJu`
          : 'Convite para o CaJu'}
      </h1>
      {body}
    </main>
  );
}

function AcceptForm({
  token,
  info,
  loggedIn,
  me,
  onSending,
}: {
  onSending: (v: boolean) => void;
  token: string;
  info: Extract<InviteInfo, { status: 'ok' }>;
  loggedIn: boolean;
  me: MeView | undefined;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [name, setName] = useState(info.name);
  const [color, setColor] = useState<PersonColor>(info.color);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // O signUp muda a sessão no meio do envio; guarda como era ao abrir o formulário.
  const [wasLoggedIn, setWasLoggedIn] = useState(loggedIn);
  // Conta criada, esperando a confirmação do e-mail.
  const [sentTo, setSentTo] = useState<string | null>(null);
  const redirectTo = inviteRedirect(window.location.origin, token);
  const captcha = useCaptcha();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || name.trim().length > 40) return setError('Nome precisa ter de 1 a 40 letras');
    if (!wasLoggedIn) {
      if (password.length < 8) return setError('A senha precisa ter pelo menos 8 caracteres.');
      if (password !== password2) return setError('As duas senhas não são iguais.');
    }
    setBusy(true);
    onSending(true);
    try {
      if (!wasLoggedIn) {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { emailRedirectTo: redirectTo, captchaToken: captcha.token ?? undefined },
        });
        captcha.reset();
        if (err) {
          const msg = authErrorMessage(err);
          return setError(
            msg.startsWith('Este e-mail já tem conta')
              ? 'Este e-mail já tem conta. Entre com ele e abra este link de novo.'
              : msg,
          );
        }
        if (!data.session) {
          // Se a confirmação abrir neste aparelho e o Supabase perder o `#`, a tela de confirmar acha o convite aqui.
          localStorage.setItem(PENDING_INVITE_KEY, token);
          return setSentTo(email.trim().toLowerCase());
        }
        setWasLoggedIn(true); // se o aceite falhar, tentar de novo não cria a conta outra vez
      }
      await api('/invites/accept', { method: 'POST', body: { token, name: name.trim(), color } });
      localStorage.removeItem(PENDING_INVITE_KEY);
      await qc.invalidateQueries({ queryKey: ['me'] });
      navigate(`/m/${currentYm()}`, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      onSending(false);
    }
  };

  // O captcha fica fora dos dois cartões: trocar de cartão não pode desmontar o widget.
  const widget = !loggedIn && captcha.widget;
  if (sentTo) {
    return (
      <>
      <div className="card">
        <div className="form">
          <h2 style={{ margin: 0 }}>Confira seu e-mail</h2>
          <p>
            Se <b>{sentTo}</b> ainda não tiver conta no CaJu, mandamos um link para confirmar. Abra-o, de preferência neste
            aparelho, e você volta aqui para aceitar o convite.
          </p>
          <p className="hint">
            O link vale por 1 hora. Não chegou? Confira o spam. Já tem conta? <Link to="/login">Entre com ela</Link> e abra este
            convite de novo.
          </p>
          <ResendButton email={sentTo} redirectTo={redirectTo} captcha={captcha} />
        </div>
      </div>
      {widget}
      </>
    );
  }

  return (
    <>
    <div className="card">
      <form className="form" onSubmit={submit}>
        {wasLoggedIn ? (
          <p className="hint">Você entrou como {me?.email}. Confira seu nome e sua cor e aceite.</p>
        ) : (
          <>
            <label>
              Seu e-mail
              <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label>
              Crie uma senha
              <input className="field" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <label>
              Repita a senha
              <input className="field" type="password" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} />
            </label>
          </>
        )}
        <label>
          Seu nome
          <input className="field" maxLength={40} required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="field-group">
          <span>Sua cor</span>
          <ColorPicker label="Sua cor" value={color} taken={info.takenColor ? [info.takenColor] : []} onChange={setColor} />
        </div>
        {error && <div className="banner error" role="alert" style={{ margin: 0 }}><span>{error}</span></div>}
        <button type="submit" className="pill blue big-btn" disabled={busy || (!wasLoggedIn && !captcha.ready)}>
          {busy ? 'Entrando…' : wasLoggedIn ? 'Aceitar convite' : 'Criar conta e entrar'}
        </button>
      </form>
    </div>
    {widget}
    </>
  );
}
