import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ColorPicker } from '../components/ColorPicker';
import { AccountLinks, TopBar } from '../components/TopBar';
import { api, type MeView, type Person, type PersonColor } from '../lib/api';
import { PALETTE, PERSON_COLORS } from '../lib/palette';
import { usePendingInvites, usePeople } from '../lib/hooks';
import { addMonths, currentYm, monthLabel } from '../lib/months';
import { setAppearance, useAppearance, type Appearance } from '../lib/appearance';
import { AccountCard } from '../components/AccountCard';

export function SettingsPage({ me }: { me: MeView }) {
  const { data: people, isLoading, error } = usePeople();
  return (
    <>
      <TopBar title="Ajustes" />
      <main className="settings has-tabbar">
        <h1>Ajustes</h1>
        <p className="lede">Nome e cor de cada pessoa no quadro.</p>
        <AccountLinks className="mobile-only" />
        {isLoading && <p className="loading">Carregando…</p>}
        {error && <div className="banner error" role="alert"><span>{(error as Error).message}</span></div>}
        <div className="board-fade">
        {people?.map((p) => (
          <div key={p.id}>
            <PersonCard person={p} mine={p.id === me.person?.id} others={people.filter((o) => o.id !== p.id)} />
            {p.id !== me.person?.id && !p.hasAccount && me.space?.canInvite && <InviteBox person={p} />}
          </div>
        ))}
        {me.space?.kind === 'solo' && me.space.canInvite && people && (
          <AddPersonCard firstYm={me.space.startsOn.slice(0, 7)} taken={people.map((p) => p.color)} />
        )}
        {me.space && people && (
          <AccountCard
            email={me.email}
            kind={me.space.kind}
            partnerHasAccount={people.some((p) => p.id !== me.person?.id && p.hasAccount === true)}
          />
        )}
        <AppearanceCard />
        </div>
        <p className="legal-links">
          <Link to="/termos">Termos de uso</Link> · <Link to="/privacidade">Privacidade</Link>
        </p>
      </main>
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

const APPEARANCES: { value: Appearance; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'auto', label: 'Automático' },
];

/** Claro, escuro ou igual ao sistema. Vale só para este aparelho. */
function AppearanceCard() {
  const current = useAppearance();
  return (
    <div className="card" style={{ marginBottom: 18 }}>
      <div className="form">
        <strong id="aparencia">Aparência</strong>
        <div className="tabs" role="radiogroup" aria-labelledby="aparencia" style={{ margin: 0, flexWrap: 'wrap' }}>
          {APPEARANCES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={current === value}
              className={`pill${current === value ? ' on' : ''}`}
              onClick={() => setAppearance(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="hint" style={{ margin: 0 }}>Automático segue o modo claro ou escuro do celular ou computador. Vale só para este aparelho.</p>
      </div>
    </div>
  );
}

/** Espaço sozinho vira casal: nome, cor e a partir de qual mês a nova pessoa aparece. */
function AddPersonCard({ firstYm, taken }: { firstYm: string; taken: PersonColor[] }) {
  const qc = useQueryClient();
  const now = currentYm();
  // Do início do espaço até 12 meses à frente; meses passados também valem.
  const months: string[] = [];
  for (let ym = firstYm; ym <= addMonths(now, 12); ym = addMonths(ym, 1)) months.push(ym);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState<PersonColor>(PERSON_COLORS.find((c) => !taken.includes(c)) ?? 'pink');
  const [startsOn, setStartsOn] = useState(now);
  const add = useMutation({
    mutationFn: () => api('/people', { method: 'POST', body: { name: name.trim(), color, startsOn } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['me'] });
      qc.invalidateQueries({ queryKey: ['people'] });
      qc.invalidateQueries({ queryKey: ['board'] });
    },
  });

  if (!open) {
    return (
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="form">
          <strong>Vai dividir com alguém?</strong>
          <p className="hint" style={{ margin: 0 }}>Adicione outra pessoa e o quadro ganha uma segunda coluna a partir do mês que você escolher.</p>
          <button type="button" className="pill blue big-btn" onClick={() => setOpen(true)}>Adicionar outra pessoa</button>
        </div>
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    add.mutate();
  };

  return (
    <div className="card" style={{ marginBottom: 18 }}>
      <form className="form" onSubmit={submit}>
        <label>
          Nome da outra pessoa
          <input className="field" maxLength={40} required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="field-group">
          <span>Cor</span>
          <ColorPicker label="Cor da outra pessoa" value={color} taken={taken} onChange={setColor} />
        </div>
        <label>
          A partir de qual mês?
          <select className="field" value={startsOn} onChange={(e) => setStartsOn(e.target.value)}>
            {months.map((ym) => (
              <option key={ym} value={ym}>{monthLabel(ym)}{ym === now ? ' (este mês)' : ''}</option>
            ))}
          </select>
        </label>
        <p className="hint" style={{ margin: 0 }}>
          Os meses antes continuam só com você. Do mês escolhido em diante, a coluna da outra pessoa começa vazia.
          Depois você pode convidar essa pessoa para entrar com o próprio login.
        </p>
        {add.error && <div className="banner error" role="alert" style={{ margin: 0 }}><span>{(add.error as Error).message}</span></div>}
        <div className="tabs">
          <button type="submit" className="pill blue" disabled={add.isPending || !name.trim()}>
            {add.isPending ? 'Adicionando…' : 'Adicionar'}
          </button>
          <button type="button" className="pill" onClick={() => setOpen(false)}>Voltar</button>
        </div>
      </form>
    </div>
  );
}
