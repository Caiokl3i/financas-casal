import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ColorPicker } from '../components/ColorPicker';
import { ApiError, api, type MeView, type PersonColor } from '../lib/api';
import { PERSON_COLORS } from '../lib/palette';
import { validateSetup, type SetupForm } from '../lib/account';
import { currentYm } from '../lib/months';
import { supabase } from '../lib/supabase';
import { Logo } from '../components/Logo';

export function SetupPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState<SetupForm>({ kind: 'solo', myName: '', myColor: 'blue', partnerName: '', partnerColor: 'pink' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const couple = form.kind === 'couple';
  const set = (patch: Partial<SetupForm>) => setForm((f) => ({ ...f, ...patch }));

  const chooseKind = (kind: SetupForm['kind']) =>
    setForm((f) => {
      if (kind === 'couple' && f.myColor === f.partnerColor) {
        return { ...f, kind, partnerColor: PERSON_COLORS.find((c) => c !== f.myColor) ?? f.partnerColor };
      }
      return { ...f, kind };
    });

  /** Confere no servidor que o espaço existe antes de ir para ele. */
  const enter = async (fallback: string) => {
    const me = await qc.fetchQuery({ queryKey: ['me'], queryFn: () => api<MeView>('/me'), staleTime: 0 });
    if (me.space) navigate(`/m/${currentYm()}`, { replace: true });
    else setError(fallback);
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
      await enter('Não foi possível montar o espaço. Tente de novo.');
    } catch (err) {
      // 409: o espaço já foi criado (clique duplo); segue para ele se o servidor confirmar.
      if (err instanceof ApiError && err.status === 409) {
        try {
          await enter(err.message);
        } catch (e2) {
          setError((e2 as Error).message);
        }
      } else setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login setup">
      <Logo className="brand" alt="CaJu" width={169} height={64} />
      <h1>Vamos montar seu espaço</h1>

      <div className="tabs" role="radiogroup" aria-label="Quem vai usar">
        <button type="button" role="radio" aria-checked={!couple} className={`pill${!couple ? ' on' : ''}`} onClick={() => chooseKind('solo')}>Só eu</button>
        <button type="button" role="radio" aria-checked={couple} className={`pill${couple ? ' on' : ''}`} onClick={() => chooseKind('couple')}>Eu e mais alguém</button>
      </div>

      <div className="card">
        <form className="form" onSubmit={submit}>
          <label>
            Seu nome
            <input className="field" maxLength={40} value={form.myName} onChange={(e) => set({ myName: e.target.value })} autoFocus />
          </label>
          <div className="field-group">
            <span>Sua cor</span>
            <ColorPicker label="Sua cor" value={form.myColor} taken={couple ? [form.partnerColor] : []} onChange={(c: PersonColor) => set({ myColor: c })} />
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
