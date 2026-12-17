import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ColorPicker } from '../components/ColorPicker';
import { ApiError, api, type PersonColor } from '../lib/api';
import { validateSetup, type SetupForm } from '../lib/account';
import { currentYm } from '../lib/months';
import { supabase } from '../lib/supabase';

export function SetupPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState<SetupForm>({ kind: 'solo', myName: '', myColor: 'blue', partnerName: '', partnerColor: 'pink' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const couple = form.kind === 'couple';
  const set = (patch: Partial<SetupForm>) => setForm((f) => ({ ...f, ...patch }));

  const enter = async () => {
    await qc.invalidateQueries({ queryKey: ['me'] });
    navigate(`/m/${currentYm()}`, { replace: true });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const problem = validateSetup(form);
    if (problem) return setError(problem);
    setError(null);
    setBusy(true);
    try {
      await api('/spaces', {
        method: 'POST',
        body: {
          kind: form.kind,
          me: { name: form.myName.trim(), color: form.myColor },
          ...(couple ? { partner: { name: form.partnerName.trim(), color: form.partnerColor } } : {}),
        },
      });
      await enter();
    } catch (err) {
      // 409: o espaço já foi criado (clique duplo); segue para ele sem mostrar erro.
      if (err instanceof ApiError && err.status === 409) await enter();
      else setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login setup">
      <img className="brand" src="/caju-logo.svg" alt="CaJu" width="169" height="64" />
      <h1>Vamos montar seu espaço</h1>

      <div className="tabs" role="radiogroup" aria-label="Quem vai usar">
        <button type="button" role="radio" aria-checked={!couple} className={`pill${!couple ? ' on' : ''}`} onClick={() => set({ kind: 'solo' })}>Só eu</button>
        <button type="button" role="radio" aria-checked={couple} className={`pill${couple ? ' on' : ''}`} onClick={() => set({ kind: 'couple' })}>Eu e mais alguém</button>
      </div>

      <div className="card">
        <form className="form" onSubmit={submit}>
          <label>
            Seu nome
            <input className="field" maxLength={40} value={form.myName} onChange={(e) => set({ myName: e.target.value })} autoFocus />
          </label>
          <div className="field-group">
            <span>Sua cor</span>
            <ColorPicker label="Sua cor" value={form.myColor} onChange={(c: PersonColor) => set({ myColor: c })} />
          </div>
          {couple && (
            <>
              <label>
                Nome da outra pessoa
                <input className="field" maxLength={40} value={form.partnerName} onChange={(e) => set({ partnerName: e.target.value })} />
              </label>
              <div className="field-group">
                <span>Cor da outra pessoa</span>
                <ColorPicker label="Cor da outra pessoa" value={form.partnerColor} taken={[form.myColor]} onChange={(c: PersonColor) => set({ partnerColor: c })} />
              </div>
              <p className="hint">Depois você poderá convidar essa pessoa para entrar com o próprio login.</p>
            </>
          )}
          {error && <div className="banner error" role="alert" style={{ margin: 0 }}><span>{error}</span></div>}
          <button type="submit" className="pill blue big-btn" disabled={busy}>
            {busy ? 'Um instante…' : 'Criar meu espaço'}
          </button>
        </form>
      </div>
      <p><button type="button" className="pill" onClick={() => supabase.auth.signOut()}>Sair</button></p>
    </main>
  );
}
