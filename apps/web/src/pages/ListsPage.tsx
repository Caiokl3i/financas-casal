import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { afterLeave, Money } from '../components/Board';
import { AccountLinks, TopBar } from '../components/TopBar';
import type { Achievement, ShoppingItem } from '../lib/api';
import { formatDate, ListActions, todayIso, useAchievements, useListActions, useShopping, useShoppingDone } from '../lib/lists';
import { copy, type SpaceKind } from '../lib/copy';
import { centsToInput, parseBRL } from '../lib/money';
import { useFmt } from '../lib/privacy';


/** Valor opcional: vazio vira null; texto inválido vira undefined (erro). */
function parseOptionalBRL(s: string): number | null | undefined {
  if (!s.trim()) return null;
  return parseBRL(s) ?? undefined;
}

/** Moldura das páginas de lista: barra de cima, título, aviso de erro e abas. */
function ListPage({ tab, title, lede, children }: { tab: string; title: string; lede: string; children: (actions: ListActions) => ReactNode }) {
  const [error, setError] = useState<string | null>(null);
  const onError = useCallback((msg: string) => setError(msg), []);
  const actions = useListActions(onError);
  return (
    <>
      <TopBar title={tab} />
      <main className="has-tabbar">
        {error && (
          <div className="banner error" role="alert">
            <span>Não deu para salvar: {error}</span>
            <button aria-label="Fechar aviso" onClick={() => setError(null)}>×</button>
          </div>
        )}
        <div className="page-head"><h1>{title}</h1></div>
        <p className="lede">{lede}</p>
        <AccountLinks className="mobile-only" />
        <div className="board-fade">{children(actions)}</div>
      </main>
    </>
  );
}

export function ShoppingPage({ kind = 'couple' }: { kind?: SpaceKind }) {
  const t = copy(kind);
  return (
    <ListPage tab="Compras" title={t.shoppingTitle} lede={t.shoppingLede}>
      {(actions) => <ShoppingSection actions={actions} kind={kind} />}
    </ListPage>
  );
}

export function AchievementsPage({ kind = 'couple' }: { kind?: SpaceKind }) {
  const t = copy(kind);
  return (
    <ListPage tab="Conquistas" title={t.achievementsTitle} lede={t.achievementsLede}>
      {(actions) => <AchievementsSection actions={actions} kind={kind} />}
    </ListPage>
  );
}

/* ---------------- Lista de compras ---------------- */

function ShoppingSection({ actions, kind }: { actions: ListActions; kind: SpaceKind }) {
  const c = copy(kind);
  const { data, isLoading, error, refetch } = useShopping();
  const done = useShoppingDone();
  // Item que acabou de ser comprado: perguntamos se vira conquista
  const [ask, setAsk] = useState<ShoppingItem | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const doneItems = done.data?.pages.flatMap((p) => p.items) ?? [];
  const doneTotal = done.data?.pages[0]?.total ?? 0;
  const t = data?.totals;

  return (
    <>
      {ask && (
        <div className="banner ask" role="status">
          <span>Comprado: <b>{ask.label}</b>! Colocar nas conquistas?</span>
          <span className="btns">
            <button type="button" className="small-btn" onClick={() => setAsk(null)}>Agora não</button>
            <button
              type="button"
              className="small-btn primary"
              onClick={async () => {
                const it = ask;
                setAsk(null);
                try {
                  await actions.addAchievement({ title: it.label, amountCents: it.amountCents, achievedOn: todayIso(), shoppingItemId: it.id });
                  setSaved(it.label);
                } catch { /* o aviso de erro já aparece no topo */ }
              }}
            >
              {c.achievedConfirm}
            </button>
          </span>
        </div>
      )}
      {saved && !ask && (
        <div className="banner info" role="status">
          <span>“{saved}” entrou nas conquistas. 🎉</span>
          <button aria-label="Fechar aviso" onClick={() => setSaved(null)}>×</button>
        </div>
      )}

      {isLoading && <p className="loading">Carregando…</p>}
      {error && !data && (
        <div className="banner error" role="alert">
          <span>Não deu para carregar: {error.message}</span>
          <button className="small-btn" onClick={() => refetch()}>Tentar de novo</button>
        </div>
      )}

      {data && (
        <div className="cols">
          <div className="lists">
            <div className="card list-card">
              <header>
                <h3>{c.wantToBuy}</h3>
                {data.pending.length > 0 && <span className="tot"><Money cents={data.totals.pendente} /></span>}
              </header>
              <ul className="rows">
                {data.pending.length === 0 && <li><span className="off">Nada na lista por enquanto</span></li>}
                {data.pending.map((it) => (
                  <ShoppingRow key={it.id} item={it} actions={actions} kind={kind} onBought={() => { setSaved(null); setAsk(it); }} />
                ))}
                <AddRow
                  label="+ adicionar"
                  placeholder={c.buyPlaceholder}
                  amountPlaceholder="valor médio"
                  onSubmit={(label, amountCents) => actions.addShopping({ label, amountCents })}
                />
              </ul>
            </div>
            {t && data.pending.length > 0 && (
              <p className="total-line goal">
                Falta comprar <b><Money cents={t.pendente} /></b>
                {t.pendentesSemValor > 0 && (
                  <small className="hint">
                    {t.pendentesSemValor === 1 ? '1 item ainda sem valor' : `${t.pendentesSemValor} itens ainda sem valor`}
                  </small>
                )}
              </p>
            )}
          </div>

          <div className="lists">
            <div className="card list-card done-card">
              <header>
                <h3>{c.bought}</h3>
                {doneTotal > 0 && <span className="tot"><Money cents={data.totals.comprado} /></span>}
              </header>
              <ul className="rows">
                {doneTotal === 0 && <li><span className="off">{c.boughtEmpty}</span></li>}
                {doneItems.map((it) => <ShoppingRow key={it.id} item={it} actions={actions} kind={kind} />)}
              </ul>
              <MoreButton
                shown={doneItems.length}
                total={doneTotal}
                loading={done.isFetchingNextPage}
                onMore={done.hasNextPage ? () => done.fetchNextPage() : undefined}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function useConfirm() {
  const [confirm, setConfirm] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const arm = () => {
    setConfirm(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setConfirm(false), 3000);
  };
  return [confirm, arm] as const;
}

function RemoveButton({ name, onRemove }: { name: string; onRemove: () => void }) {
  const [confirm, arm] = useConfirm();
  return (
    <button
      type="button"
      className={`x${confirm ? ' confirm' : ''}`}
      aria-label={confirm ? `Confirmar: remover ${name}` : `Remover ${name}`}
      onClick={() => (confirm ? onRemove() : arm())}
    >
      {confirm ? 'Remover?' : '×'}
    </button>
  );
}

function ShoppingRow({ item, actions, kind, onBought }: { item: ShoppingItem; actions: ListActions; kind: SpaceKind; onBought?: () => void }) {
  const { R, N } = useFmt();
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);

  if (editing) {
    return (
      <li>
        <ItemForm
          initial={{ text: item.label, amount: item.amountCents == null ? '' : centsToInput(item.amountCents) }}
          placeholder={copy(kind).buyPlaceholder}
          amountPlaceholder="valor médio"
          submitLabel="Salvar"
          onCancel={() => setEditing(false)}
          onSubmit={async (label, amountCents) => {
            actions.updateShopping(item.id, { label, amountCents });
            setEditing(false);
          }}
        />
      </li>
    );
  }

  const value = item.amountCents == null ? null : N(item.amountCents);
  return (
    <li className={`${item.done ? 'paid' : ''}${leaving ? ' leaving' : ''}`}>
      <button
        type="button"
        className="label as-text"
        onClick={() => setEditing(true)}
        aria-label={`Editar ${item.label}${value ? `, cerca de ${R(item.amountCents!)}` : ''}`}
      >
        <span>{item.label}</span>
      </button>
      <span className="right">
        <b className={value ? undefined : 'off'}>{value ?? '—'}</b>
        <button
          type="button"
          className={`ok${item.done ? ' on' : ''}`}
          aria-pressed={item.done}
          aria-label={item.done ? `Desmarcar ${item.label} (voltar para a lista)` : `Marcar ${item.label} como comprado`}
          onClick={() => {
            if (item.done) {
              actions.updateShopping(item.id, { done: false });
            } else {
              setLeaving(true);
              afterLeave(() => {
                actions.updateShopping(item.id, { done: true });
                onBought?.();
              });
            }
          }}
        >
          ✓
        </button>
        <RemoveButton
          name={item.label}
          onRemove={() => {
            setLeaving(true);
            afterLeave(() => actions.deleteShopping(item.id));
          }}
        />
      </span>
    </li>
  );
}

/* ---------------- Conquistas e metas ---------------- */

function AchievementsSection({ actions, kind }: { actions: ListActions; kind: SpaceKind }) {
  const c = copy(kind);
  const goals = useAchievements('goal');
  const wins = useAchievements('done');
  const goalItems = goals.data?.pages.flatMap((p) => p.items) ?? [];
  const winItems = wins.data?.pages.flatMap((p) => p.items) ?? [];
  const g = goals.data?.pages[0];
  const w = wins.data?.pages[0];
  const [justWon, setJustWon] = useState<string | null>(null);

  const loadErr = goals.error ?? wins.error;
  return (
    <>
      {justWon && (
        <div className="banner info" role="status">
          <span>“{justWon}” foi conquistado! 🎉</span>
          <button aria-label="Fechar aviso" onClick={() => setJustWon(null)}>×</button>
        </div>
      )}
      {(goals.isLoading || wins.isLoading) && <p className="loading">Carregando…</p>}
      {loadErr && !(g && w) && (
        <div className="banner error" role="alert">
          <span>Não deu para carregar: {loadErr.message}</span>
          <button className="small-btn" onClick={() => { goals.refetch(); wins.refetch(); }}>Tentar de novo</button>
        </div>
      )}

      {g && w && (
        <div className="cols">
          <div className="lists">
            <div className="card list-card goal-card">
              <header>
                <h3>{c.wantToAchieve}</h3>
                {g.total > 0 && <span className="tot"><Money cents={g.totalCents} /></span>}
              </header>
              <ul className="rows">
                {goalItems.length === 0 && <li><span className="off">{c.firstGoal}</span></li>}
                {goalItems.map((a) => (
                  <AchievementRow key={a.id} item={a} actions={actions} kind={kind} onWon={() => setJustWon(a.title)} />
                ))}
                <AddRow
                  label="+ nova meta"
                  placeholder={c.goalPlaceholder}
                  amountPlaceholder="valor"
                  onSubmit={(title, amountCents) => actions.addAchievement({ title, amountCents, achieved: false })}
                />
              </ul>
              <MoreButton
                shown={goalItems.length}
                total={g.total}
                loading={goals.isFetchingNextPage}
                onMore={goals.hasNextPage ? () => goals.fetchNextPage() : undefined}
              />
            </div>
            {g.total > 0 && (
              <p className="total-line goal">
                {g.total === 1 ? '1 meta' : `${g.total} metas`}
                {g.totalCents > 0 && <>, pedindo <b><Money cents={g.totalCents} /></b></>}
              </p>
            )}
          </div>

          <div className="lists">
            <div className="card list-card win-card">
              <header>
                <h3>{c.achieved}</h3>
                {w.total > 0 && <span className="tot"><Money cents={w.totalCents} /></span>}
              </header>
              <ul className="rows">
                {winItems.length === 0 && <li><span className="off">A primeira conquista vem aí</span></li>}
                {winItems.map((a) => <AchievementRow key={a.id} item={a} actions={actions} kind={kind} />)}
                <AddRow
                  label="+ anotar conquista"
                  placeholder={c.achievedPlaceholder}
                  amountPlaceholder="valor"
                  withDate
                  onSubmit={(title, amountCents, achievedOn) => actions.addAchievement({ title, amountCents, achievedOn, achieved: true })}
                />
              </ul>
              <MoreButton
                shown={winItems.length}
                total={w.total}
                loading={wins.isFetchingNextPage}
                onMore={wins.hasNextPage ? () => wins.fetchNextPage() : undefined}
              />
            </div>
            {w.total > 0 && (
              <p className="total-line win">
                {w.total === 1 ? c.firstWon : c.wonCount(w.total)}
                {w.totalCents > 0 && <>, somando <b><Money cents={w.totalCents} /></b></>}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function AchievementRow({ item, actions, kind, onWon }: { item: Achievement; actions: ListActions; kind: SpaceKind; onWon?: () => void }) {
  const { R, N } = useFmt();
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);

  if (editing) {
    return (
      <li>
        <ItemForm
          initial={{
            text: item.title,
            amount: item.amountCents == null ? '' : centsToInput(item.amountCents),
            date: item.achieved ? (item.achievedOn ?? todayIso()) : undefined,
          }}
          placeholder={item.achieved ? copy(kind).achievedPlaceholder : copy(kind).goalPlaceholder}
          amountPlaceholder="valor"
          submitLabel="Salvar"
          onCancel={() => setEditing(false)}
          onSubmit={async (title, amountCents, achievedOn) => {
            actions.updateAchievement(item.id, { title, amountCents, ...(achievedOn ? { achievedOn } : {}) });
            setEditing(false);
          }}
        />
      </li>
    );
  }

  const value = item.amountCents == null ? null : N(item.amountCents);
  return (
    <li className={leaving ? 'leaving' : undefined}>
      <button
        type="button"
        className="label as-text win-label"
        onClick={() => setEditing(true)}
        aria-label={`Editar ${item.title}${value ? `, ${R(item.amountCents!)}` : ''}`}
      >
        <span>{item.title}</span>
        {item.achieved && item.achievedOn && <small className="date">{formatDate(item.achievedOn)}</small>}
      </button>
      <span className="right">
        {value && <b>{value}</b>}
        <button
          type="button"
          className={`ok${item.achieved ? ' on win' : ''}`}
          aria-pressed={item.achieved}
          aria-label={item.achieved ? `Desfazer: ${item.title} volta para as metas` : `Marcar ${item.title} como conquistado`}
          onClick={() => {
            setLeaving(true);
            afterLeave(() => {
              actions.updateAchievement(item.id, { achieved: !item.achieved });
              if (!item.achieved) onWon?.();
            });
          }}
        >
          ✓
        </button>
        <RemoveButton
          name={item.title}
          onRemove={() => {
            setLeaving(true);
            afterLeave(() => actions.deleteAchievement(item.id));
          }}
        />
      </span>
    </li>
  );
}

/* ---------------- Peças comuns ---------------- */

function MoreButton({ shown, total, loading, onMore }: { shown: number; total: number; loading: boolean; onMore?: () => void }) {
  if (!onMore && shown >= total) return null;
  return (
    <div className="more">
      <span className="count">Mostrando {shown} de {total}</span>
      {onMore && (
        <button type="button" className="small-btn" disabled={loading} onClick={onMore}>
          {loading ? 'Carregando…' : 'Mostrar mais'}
        </button>
      )}
    </div>
  );
}

function AddRow(props: {
  label: string;
  placeholder: string;
  amountPlaceholder: string;
  withDate?: boolean;
  onSubmit: (text: string, amountCents: number | null, date?: string) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <li className="add" role="button" tabIndex={0} onClick={() => setOpen(true)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true); } }}>
        <span>{props.label}</span>
      </li>
    );
  }
  return (
    <li>
      <ItemForm
        initial={{ text: '', amount: '', date: props.withDate ? todayIso() : undefined }}
        placeholder={props.placeholder}
        amountPlaceholder={props.amountPlaceholder}
        submitLabel="Adicionar"
        onCancel={() => setOpen(false)}
        onSubmit={async (text, amountCents, date) => {
          await props.onSubmit(text, amountCents, date);
          setOpen(false);
        }}
      />
    </li>
  );
}

function ItemForm(props: {
  initial: { text: string; amount: string; date?: string };
  placeholder: string;
  amountPlaceholder: string;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (text: string, amountCents: number | null, date?: string) => Promise<void>;
}) {
  const [text, setText] = useState(props.initial.text);
  const [amount, setAmount] = useState(props.initial.amount);
  const [date, setDate] = useState(props.initial.date);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const label = text.trim();
    if (!label) return setErr('Escreva um nome');
    const cents = parseOptionalBRL(amount);
    if (cents === undefined) return setErr('Valor inválido');
    if (date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr('Data inválida');
    setBusy(true);
    try {
      await props.onSubmit(label, cents, date);
    } catch {
      setBusy(false);
    }
  };

  return (
    <form className={`edit-row${date !== undefined ? ' with-date' : ''}`} onSubmit={submit} onKeyDown={(e) => e.key === 'Escape' && props.onCancel()}>
      <input
        ref={ref}
        className="field"
        placeholder={props.placeholder}
        aria-label="Nome"
        value={text}
        maxLength={80}
        onChange={(e) => { setText(e.target.value); setErr(null); }}
      />
      <input
        className="field money"
        placeholder={props.amountPlaceholder}
        aria-label="Valor em reais (opcional)"
        inputMode="decimal"
        value={amount}
        onChange={(e) => { setAmount(e.target.value); setErr(null); }}
      />
      {date !== undefined && (
        <label className="date-field">
          <span>Quando</span>
          <input type="date" className="field" value={date} max={todayIso()} onChange={(e) => { setDate(e.target.value); setErr(null); }} />
        </label>
      )}
      <div className="opts">
        <span className="repeat" role={err ? 'alert' : undefined}>{err}</span>
        <span className="btns">
          <button type="button" className="small-btn" onClick={props.onCancel}>Cancelar</button>
          <button type="submit" className="small-btn primary" disabled={busy}>{props.submitLabel}</button>
        </span>
      </div>
    </form>
  );
}
