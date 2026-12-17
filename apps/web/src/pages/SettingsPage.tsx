import { FormEvent, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ColorPicker } from '../components/ColorPicker';
import { TabBar } from '../components/TabBar';
import { AccountLinks, TopBar } from '../components/TopBar';
import { api, type MeView, type Person, type PersonColor } from '../lib/api';
import { PALETTE } from '../lib/palette';
import { usePeople } from '../lib/hooks';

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
          <PersonCard key={p.id} person={p} mine={p.id === me.person?.id} others={people.filter((o) => o.id !== p.id)} />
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
