import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { afterLeave, Money } from '../components/Board';
import { BottomBar } from '../components/BottomBar';
import { TopBar } from '../components/TopBar';
import type { Achievement, ShoppingItem } from '../lib/api';
import { formatDate, ListActions, todayIso, useAchievements, useListActions, useShopping, useShoppingDone } from '../lib/lists';
import { centsToInput, formatBRL, parseBRL } from '../lib/money';
import { currentYm } from '../lib/months';

const N = (c: number) => formatBRL(c, { symbol: false });

/** Valor opcional: vazio vira null; texto inválido vira undefined (erro). */
function parseOptionalBRL(s: string): number | null | undefined {
  if (!s.trim()) return null;
  return parseBRL(s) ?? undefined;
}

export function ListsPage() {
  const [error, setError] = useState<string | null>(null);
  const onError = useCallback((msg: string) => setError(msg), []);
  const actions = useListActions(onError);

  return (
    <>
      <main className="has-bottombar">
        <TopBar eyebrow="Listas" showListas={false} />

        {error && (
          <div className="banner error" role="alert">
            <span>Não deu para salvar: {error}</span>
            <button aria-label="Fechar aviso" onClick={() => setError(null)}>×</button>
          </div>
        )}

        <h1>Nossas listas</h1>
        <p className="lede">O que queremos comprar e o que já conquistamos juntos.</p>

        <div className="board-fade">
          <ShoppingSection actions={actions} />
          <AchievementsSection actions={actions} />
        </div>
      </main>

      <BottomBar ym={null} backYm={currentYm()} canNext={false} onPrev={() => {}} onNext={() => {}} />
    </>
  );
}

/* ---------------- Lista de compras ---------------- */

function ShoppingSection({ actions }: { actions: ListActions }) {
  const { data, isLoading, error, refetch } = useShopping();
  const done = useShoppingDone();
  // Item que acabou de ser comprado: perguntamos se vira conquista
  const [ask, setAsk] = useState<ShoppingItem | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const doneItems = done.data?.pages.flatMap((p) => p.items) ?? [];
  const doneTotal = done.data?.pages[0]?.total ?? 0;
  const t = data?.totals;

  return (
    <section>
      <h2>1. Lista de compras</h2>
      <p className="help">O que queremos comprar. Coloquem um valor médio para ter uma meta clara e marquem ✓ quando comprarem.</p>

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
              Sim, conquistamos!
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
        <div className="lists">
          <div className="card list-card">
            <header>
              <h3>Queremos comprar</h3>
              <span className="tot"><Money cents={data.totals.pendente} /></span>
            </header>
            <ul className="rows">
              {data.pending.length === 0 && <li><span className="off">Nada na lista por enquanto</span></li>}
              {data.pending.map((it) => (
                <ShoppingRow
                  key={it.id}
                  item={it}
                  actions={actions}
                  onBought={() => { setSaved(null); setAsk(it); }}
                />
              ))}
              <AddRow
                label="+ adicionar"
                placeholder="O que querem comprar?"
                amountPlaceholder="valor médio"
                onSubmit={(label, amountCents) => actions.addShopping({ label, amountCents })}
              />
            </ul>
          </div>

          {t && (
            <p className="total-line goal">
              Falta comprar <b><Money cents={t.pendente} /></b>
              {t.pendentesSemValor > 0 && (
                <small className="hint">
                  {t.pendentesSemValor === 1 ? '1 item ainda sem valor' : `${t.pendentesSemValor} itens ainda sem valor`}
                </small>
              )}
            </p>
          )}

          {doneTotal > 0 && (
            <div className="card list-card done-card">
              <header>
                <h3>Já compramos</h3>
                <span className="tot"><Money cents={data.totals.comprado} /></span>
              </header>
              <ul className="rows">
                {doneItems.map((it) => (
                  <ShoppingRow key={it.id} item={it} actions={actions} />
                ))}
              </ul>
              <MoreButton
                shown={doneItems.length}
                total={doneTotal}
                loading={done.isFetchingNextPage}
                onMore={done.hasNextPage ? () => done.fetchNextPage() : undefined}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ShoppingRow({ item, actions, onBought }: { item: ShoppingItem; actions: ListActions; onBought?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (editing) {
    return (
      <li>
        <ItemForm
          initial={{ text: item.label, amount: item.amountCents == null ? '' : centsToInput(item.amountCents) }}
          placeholder="O que querem comprar?"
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
        aria-label={`Editar ${item.label}${value ? `, cerca de ${formatBRL(item.amountCents!)}` : ''}`}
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
        <button
          type="button"
          className={`x${confirmDel ? ' confirm' : ''}`}
          aria-label={confirmDel ? `Confirmar: remover ${item.label}` : `Remover ${item.label}`}
          onClick={() => {
            if (confirmDel) {
              setLeaving(true);
              afterLeave(() => actions.deleteShopping(item.id));
            } else {
              setConfirmDel(true);
              timer.current = window.setTimeout(() => setConfirmDel(false), 3000);
            }
          }}
        >
          {confirmDel ? 'Remover?' : '×'}
        </button>
      </span>
    </li>
  );
}

/* ---------------- Conquistas ---------------- */

function AchievementsSection({ actions }: { actions: ListActions }) {
  const q = useAchievements();
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const first = q.data?.pages[0];

  return (
    <section>
      <h2>2. Nossas conquistas</h2>
      <p className="help">O que já conseguimos juntos. Entra aqui quando vocês compram algo da lista ou quando quiserem anotar.</p>

      {q.isLoading && <p className="loading">Carregando…</p>}
      {q.error && !q.data && (
        <div className="banner error" role="alert">
          <span>Não deu para carregar: {q.error.message}</span>
          <button className="small-btn" onClick={() => q.refetch()}>Tentar de novo</button>
        </div>
      )}

      {first && (
        <div className="lists">
          <div className="card list-card win-card">
            <header>
              <h3>Conquistamos</h3>
              <span className="tot"><Money cents={first.totalCents} /></span>
            </header>
            <ul className="rows">
              {items.length === 0 && <li><span className="off">A primeira conquista vem aí</span></li>}
              {items.map((a) => <AchievementRow key={a.id} item={a} actions={actions} />)}
              <AddRow
                label="+ anotar conquista"
                placeholder="O que conquistamos?"
                amountPlaceholder="valor"
                withDate
                onSubmit={(title, amountCents, achievedOn) => actions.addAchievement({ title, amountCents, achievedOn })}
              />
            </ul>
            <MoreButton
              shown={items.length}
              total={first.total}
              loading={q.isFetchingNextPage}
              onMore={q.hasNextPage ? () => q.fetchNextPage() : undefined}
            />
          </div>
          {first.total > 0 && (
            <p className="total-line win">
              {first.total === 1 ? 'Nossa primeira conquista juntos' : `Já são ${first.total} conquistas juntos`}
              {first.totalCents > 0 && <>, somando <b><Money cents={first.totalCents} /></b></>}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function AchievementRow({ item, actions }: { item: Achievement; actions: ListActions }) {
  const [confirmDel, setConfirmDel] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <li className={leaving ? 'leaving' : undefined}>
      <span className="label win-label">
        <span>{item.title}</span>
        <small className="date">{formatDate(item.achievedOn)}</small>
      </span>
      <span className="right">
        {item.amountCents != null && <b>{N(item.amountCents)}</b>}
        <button
          type="button"
          className={`x${confirmDel ? ' confirm' : ''}`}
          aria-label={confirmDel ? `Confirmar: remover ${item.title}` : `Remover ${item.title}`}
          onClick={() => {
            if (confirmDel) {
              setLeaving(true);
              afterLeave(() => actions.deleteAchievement(item.id));
            } else {
              setConfirmDel(true);
              timer.current = window.setTimeout(() => setConfirmDel(false), 3000);
            }
          }}
        >
          {confirmDel ? 'Remover?' : '×'}
        </button>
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
        aria-label="Valor médio em reais (opcional)"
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
