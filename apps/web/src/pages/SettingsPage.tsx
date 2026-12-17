import { FormEvent, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ColorPicker } from '../components/ColorPicker';
import { TabBar } from '../components/TabBar';
import { AccountLinks, TopBar } from '../components/TopBar';
import { api, type MeView, type Person, type PersonColor } from '../lib/api';
import { PALETTE } from '../lib/palette';
import { usePendingInvites, usePeople } from '../lib/hooks';

export function SettingsPage({ me }: { me: MeView }) {
  const { data: people, isLoading, error } = usePeople();
  return (
    <>
      <TopBar title="Ajustes" />
      <main className="settings">
        <h1>Ajustes</h1>
        <p className="lede">Nome e cor de cada pessoa no quadro.</p>
        <AccountLinks className="mobile-only" />
        {isLoading && <p className="loading">Carregando…</p>}
        {error && <div className="banner error" role="alert"><span>{(error as Error).message}</span></div>}
        {people?.map((p) => (
          <div key={p.id}>
            <PersonCard person={p} mine={p.id === me.person?.id} others={people.filter((o) => o.id !== p.id)} />
            {p.id !== me.person?.id && !p.hasAccount && me.space?.canInvite && <InviteBox person={p} />}
          </div>
        ))}
      </main>
      <TabBar />
    </>
  );
}

function PersonCard({ person, mine, others }: { person: Person; mine: boolean; others: Person[] }) {
  const qc = useQueryClient();
  const [name, setName] = useState(person.name);
  const [color, setColor] = useState<PersonColor>(person.color);
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: () => api(`/people/${person.id}`, { method: 'PATCH', body: { name: name.trim(), color } }),
    onSuccess: () => {
      setSaved(true);
      qc.invalidateQueries({ queryKey: ['me'] });
      qc.invalidateQueries({ queryKey: ['board'] });
      qc.invalidateQueries({ queryKey: ['people'] });
    },
  });
  const readOnly = !mine && person.hasAccount === true;
  const dirty = name.trim() !== person.name || color !== person.color;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    if (!name.trim()) return save.reset();
    save.mutate();
  };

  if (readOnly) {
    return (
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="form">
          <div className="field-group">
            <span>Nome da outra pessoa</span>
            <strong>{person.name}</strong>
          </div>
          <div className="field-group">
            <span>Cor</span>
            <span className={`dot ${person.color}`} role="img" aria-label={PALETTE[person.color].name} />
          </div>
          <p className="hint">Já entra com o próprio login</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card" style={{ marginBottom: 18 }}>
      <form className="form" onSubmit={submit}>
        <label>
          {mine ? 'Seu nome' : 'Nome da outra pessoa'}
          <input className="field" maxLength={40} value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} />
        </label>
        <div className="field-group">
          <span>Cor</span>
          <ColorPicker
            label={mine ? 'Sua cor' : 'Cor da outra pessoa'}
            value={color}
            taken={others.map((o) => o.color)}
            onChange={(c) => { setColor(c); setSaved(false); }}
          />
        </div>
        {save.error && <div className="banner error" role="alert" style={{ margin: 0 }}><span>{(save.error as Error).message}</span></div>}
        {saved && <div className="banner info" role="status" style={{ margin: 0 }}><span>Salvo</span></div>}
        <button type="submit" className="pill blue big-btn" disabled={save.isPending || !dirty || !name.trim()}>
          {save.isPending ? 'Salvando…' : 'Salvar'}
        </button>
      </form>
    </div>
  );
}

/** Convite da outra pessoa: gerar link, copiar, compartilhar e cancelar. */
function InviteBox({ person }: { person: Person }) {
  const qc = useQueryClient();
  const pending = usePendingInvites();
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const invite = pending.data?.find((i) => i.personId === person.id);

  const create = useMutation({
    mutationFn: () => api<{ token: string }>('/invites', { method: 'POST', body: { personId: person.id } }),
    onSuccess: ({ token }) => {
      setLink(`${window.location.origin}/convite#${token}`);
      setCopied(false);
      qc.invalidateQueries({ queryKey: ['invites'] });
    },
  });
  const revoke = useMutation({
    mutationFn: () => api(`/invites/${person.id}`, { method: 'DELETE' }),
    onSuccess: () => setLink(null),
    // Sucesso ou erro (ex.: já aceito), recarrega convites e pessoas para mostrar o estado real.
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['invites'] });
      qc.invalidateQueries({ queryKey: ['people'] });
    },
  });

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
  };
  const share = () =>
    link && navigator.share?.({ title: 'CaJu', text: `Te convidei para dividir o orçamento no CaJu`, url: link }).catch(() => undefined);
  const until = invite && new Date(invite.expiresAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const err = (create.error ?? revoke.error) as Error | null;

  return (
    <div className="card" style={{ marginBottom: 18 }}>
      <div className="form">
        <strong>Convidar {person.name}</strong>
        <p className="hint" style={{ margin: 0 }}>
          {person.name} recebe um link para criar a própria senha e entrar neste espaço. O link vale uma vez, por 7 dias.
        </p>
        {link ? (
          <>
            <input className="field" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link do convite" />
            <div className="tabs">
              <button type="button" className="pill" onClick={copy}>{copied ? 'Copiado' : 'Copiar'}</button>
              {'share' in navigator && <button type="button" className="pill" onClick={share}>Compartilhar</button>}
            </div>
            <p className="hint" style={{ margin: 0 }}>Guarde ou envie agora: por segurança, este link não aparece de novo.</p>
          </>
        ) : invite ? (
          <p style={{ margin: 0 }}>Convite enviado, vale até {until}.</p>
        ) : null}
        {err && <div className="banner error" role="alert" style={{ margin: 0 }}><span>{err.message}</span></div>}
        <div className="tabs">
          <button type="button" className="pill blue" disabled={create.isPending} onClick={() => create.mutate()}>
            {invite || link ? 'Gerar novo link' : `Convidar ${person.name}`}
          </button>
          {(invite || link) && (
            <button type="button" className="pill" disabled={revoke.isPending} onClick={() => revoke.mutate()}>
              Cancelar convite
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
