import { useState } from 'react';
import { authErrorMessage } from '../lib/account';
import { useCooldown } from '../lib/cooldown';
import { supabase } from '../lib/supabase';
import type { Captcha } from '../lib/captcha';

/** Reenvia o e-mail de confirmação da conta, com espera de 60 s entre envios. */
export function ResendButton({
  email,
  redirectTo,
  captcha,
  label = 'Reenviar e-mail',
}: {
  email: string;
  redirectTo: string;
  captcha: Captcha;
  label?: string;
}) {
  const { left, start } = useCooldown(60);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const resend = async () => {
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: redirectTo, captchaToken: captcha.token ?? undefined },
    });
    captcha.reset();
    setBusy(false);
    if (error) return setMsg({ ok: false, text: authErrorMessage(error) });
    start();
    setMsg({ ok: true, text: 'Mandamos de novo. Confira também o spam.' });
  };

  return (
    <>
      {msg && (
        <div className={`banner ${msg.ok ? 'info' : 'error'}`} role={msg.ok ? 'status' : 'alert'} style={{ margin: 0 }}>
          <span>{msg.text}</span>
        </div>
      )}
      <button type="button" className="pill" onClick={resend} disabled={busy || left > 0 || !captcha.ready}>
        {busy ? 'Enviando…' : left > 0 ? `${label} (${left} s)` : label}
      </button>
    </>
  );
}
