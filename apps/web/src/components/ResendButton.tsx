import { useState } from 'react';
import { authErrorMessage } from '../lib/account';
import { useCooldown } from '../lib/cooldown';
import { supabase } from '../lib/supabase';

/** Reenvia o e-mail de confirmação da conta, com espera de 60 s entre envios. */
export function ResendButton({ email, redirectTo, label = 'Reenviar e-mail' }: { email: string; redirectTo: string; label?: string }) {
  const { left, start } = useCooldown(60);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const resend = async () => {
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo } });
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
      <button type="button" className="pill" onClick={resend} disabled={busy || left > 0}>
        {busy ? 'Enviando…' : left > 0 ? `${label} (${left} s)` : label}
      </button>
    </>
  );
}
