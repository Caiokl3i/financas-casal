import { FormEvent, useEffect, useRef, useState } from 'react';
import type { Allocation, Board as BoardData, DestColor, Item, Kind, Person } from '../lib/api';
import { copy, type SpaceKind } from '../lib/copy';
import type { BoardActions } from '../lib/hooks';
import { centsToInput, parseBRL } from '../lib/money';
import { useFmt } from '../lib/privacy';
import { monthLabel } from '../lib/months';
import { PALETTE, PERSON_COLORS } from '../lib/palette';
import { prefersReducedMotion, useAnimatedNumber } from '../lib/useAnimatedNumber';

/** Valor em R$ que "conta" suavemente até o novo número. */
export function Money({ cents, symbol = true }: { cents: number; symbol?: boolean }) {
  const v = useAnimatedNumber(cents);
  const { R, N } = useFmt();
  return <>{symbol ? R(v) : N(v)}</>;
}

/** Espera a animação de saída antes de remover (ou remove na hora com movimento reduzido). */
export const LEAVE_MS = 200;
export function afterLeave(fn: () => void) {
  if (prefersReducedMotion()) fn();
  else setTimeout(fn, LEAVE_MS);
}

/** Cores possíveis para um destino da sobra: a paleta inteira mais o preto. */
const DEST_COLORS: DestColor[] = [...PERSON_COLORS, 'ink'];

interface BoardProps {
  kind?: SpaceKind;
  /** Primeiro mês do espaço (AAAA-MM), usado no aviso de mês sem pessoas. */
  firstYm?: string;
  data: BoardData;
  editing: boolean;
  isMonth: boolean;
  actions: BoardActions;
}

/** Os três números grandes: entra, sai e sobra. */
export function Summary({ totals }: { totals: BoardData['totals'] }) {
  return (
    <div className="summary">
      <div className="big in"><p>Entra</p><strong><Money cents={totals.entra} /></strong></div>
      <div className="big out"><p>Sai</p><strong><Money cents={totals.sai} /></strong></div>
      <div className="big left"><p>Sobra</p><strong><Money cents={totals.sobra} /></strong></div>
    </div>
  );
}

/** O que entra e o que sai, com um cartão por pessoa. */
export function EntraSai({ data, editing, isMonth, actions, kind = 'couple', firstYm }: BoardProps) {
  const c = copy(kind);
  const { people, items, totals } = data;
  const solo = people.length <= 1;
  const pairClass = solo ? 'pair solo' : 'pair';
  const byPerson = (kind: Kind, p: Person) => items.filter((i) => i.kind === kind && i.personId === p.id);
  // Defesa: mês antes de qualquer pessoa começar (não deveria abrir) não mostra colunas vazias.
  if (people.length === 0) {
    return (
      <section>
        <p className="help">
          {firstYm
            ? `O espaço começa em ${monthLabel(firstYm)}. Abra esse mês para ver as entradas e as contas.`
            : 'Ainda não há ninguém neste mês. Volte para um mês mais recente.'}
        </p>
      </section>
    );
  }
  return (
    <>
      <section>
        <h2>O que entra</h2>
        <p className="help">{c.incomeHelp}</p>
        <div className={pairClass}>
          {people.map((p) => (
            <PersonCard
              key={p.id}
              person={p}
              kind="income"
              items={byPerson('income', p)}
              total={totals.porPessoa[p.id]?.entra ?? 0}
              editing={editing}
              isMonth={isMonth}
              actions={actions}
            />
          ))}
        </div>
        <p className="total-line in">{solo ? 'Entram' : 'Juntos entram'} <b><Money cents={totals.entra} /></b></p>
      </section>

      <section>
        <h2>O que sai</h2>
        <p className="help">
          {c.expenseHelp}{isMonth && ' Marque o quadradinho quando pagar.'}
        </p>
        <div className={pairClass}>
          {people.map((p) => (
            <PersonCard
              key={p.id}
              person={p}
              kind="expense"
              items={byPerson('expense', p)}
              total={totals.porPessoa[p.id]?.sai ?? 0}
              editing={editing}
              isMonth={isMonth}
              actions={actions}
            />
          ))}
        </div>
        <p className="total-line out">{solo ? 'Saem' : 'Juntos saem'} <b><Money cents={totals.sai} /></b></p>
        {isMonth && totals.sai > 0 && (
          <p className="conta">
            {totals.faltaPagar === 0 ? (
              <>Tudo pago este mês. 🎉</>
            ) : (
              <>
                Falta pagar <b><Money cents={totals.faltaPagar} /></b> · Já pago <Money cents={totals.jaPago} />
              </>
            )}
          </p>
        )}
      </section>
    </>
  );
}

/** O que sobra e para onde vai. */
export function SobraSection({ data, editing, actions, heading = true, kind = 'couple' }: Omit<BoardProps, 'isMonth'> & { heading?: boolean }) {
  const { R, N } = useFmt();
  const { allocations, totals } = data;
  return (
    <section className={heading ? undefined : 'first'}>
      {heading && <h2>O que sobra e para onde vai</h2>}
      <p className="help">
        {totals.entra === 0 && totals.sai === 0
          ? copy(kind).sobraEmpty
          : totals.sobra <= 0
            ? <>Este mês não sobra nada ({N(totals.entra)} menos {N(totals.sai)}).</>
            : <>Sobram {R(totals.sobra)} ({N(totals.entra)} menos {N(totals.sai)}). Esse valor é dividido assim:</>}
      </p>
      <SplitBar allocations={allocations} investir={totals.investir} />
      <Destinations allocations={allocations} totals={totals} editing={editing} actions={actions} />
    </section>
  );
}

/** Tudo numa tela só (usado no modelo fixo). */
export function Board(props: BoardProps) {
  return (
    <>
      <Summary totals={props.data.totals} />
      <EntraSai {...props} />
      <SobraSection {...props} />
    </>
  );
}

/* ---------------- Cartões das pessoas ---------------- */

function PersonCard(props: {
  person: Person;
  kind: Kind;
  items: Item[];
  total: number;
  editing: boolean;
  isMonth: boolean;
  actions: BoardActions;
}) {
  const { person, kind, items, total, editing, isMonth, actions } = props;
  const showPaid = isMonth && kind === 'expense';
  return (
    <div className={`card person ${person.color}${editing ? ' editing' : ''}`}>
      <header>
        <h3>{person.name}</h3>
        <span className="tot"><Money cents={total} /></span>
      </header>
      <ul className="rows">
        {items.length === 0 && !editing && (
          <li><span className="off">Nada anotado ainda</span><b></b></li>
        )}
        {items.map((it) => (
          <ItemRow key={it.id} item={it} editing={editing} showPaid={showPaid} actions={actions} />
        ))}
        {editing && (
          <AddItemRow
            showRepeat={isMonth}
            onAdd={(v) => actions.addItem({ personId: person.id, kind, ...v })}
          />
        )}
      </ul>
    </div>
  );
}

function ItemRow({ item, editing, showPaid, actions }: { item: Item; editing: boolean; showPaid: boolean; actions: BoardActions }) {
  const { R, N } = useFmt();
  const [open, setOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  // "pago" muda na hora, sem esperar a resposta do servidor
  const [paid, setPaid] = useState(item.paid);
  useEffect(() => setPaid(item.paid), [item.paid]);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!editing) { setOpen(false); setConfirmDel(false); }
  }, [editing]);

  const name = item.description?.trim() ? item.description : null;
  const label = name ?? 'Sem descrição';

  if (editing && open) {
    return (
      <li>
        <ItemForm
          initial={{ description: item.description ?? '', amount: centsToInput(item.amountCents) }}
          submitLabel="Salvar"
          onCancel={() => setOpen(false)}
          onSubmit={async ({ description, amountCents }) => {
            actions.updateItem(item.id, { description, amountCents });
            setOpen(false);
          }}
        />
      </li>
    );
  }

  return (
    <li
      className={`${paid && showPaid ? 'paid' : ''}${editing ? ' clickable' : ''}${leaving ? ' leaving' : ''}`}
      onClick={editing && !leaving ? () => setOpen(true) : undefined}
      tabIndex={editing ? 0 : undefined}
      onKeyDown={editing ? (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); setOpen(true); } } : undefined}
      aria-label={editing ? `${label}, ${R(item.amountCents)}. Enter para editar` : undefined}
    >
      <span className="label">
        {showPaid && (
          <input
            type="checkbox"
            className="check"
            checked={paid}
            aria-label={`Marcar ${label} como pago`}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              setPaid(e.target.checked);
              actions.updateItem(item.id, { paid: e.target.checked });
            }}
          />
        )}
        <span className={name ? undefined : 'off'}>{label}</span>
      </span>
      <span className="right">
        <b>{N(item.amountCents)}</b>
        {editing && (
          <button
            type="button"
            className={`x${confirmDel ? ' confirm' : ''}`}
            aria-label={`Remover ${label}`}
            onClick={(e) => {
              e.stopPropagation();
              if (confirmDel) {
                setLeaving(true);
                afterLeave(() => actions.deleteItem(item.id));
              } else {
                setConfirmDel(true);
                setTimeout(() => setConfirmDel(false), 3000);
              }
            }}
          >
            {confirmDel ? 'Remover?' : '×'}
          </button>
        )}
      </span>
    </li>
  );
}

function AddItemRow({ showRepeat, onAdd }: { showRepeat: boolean; onAdd: (v: { description: string | null; amountCents: number; repeat?: boolean }) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <li className="add" role="button" tabIndex={0} onClick={() => setOpen(true)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true); } }}>
        <span>+ adicionar</span>
      </li>
    );
  }
  return (
    <li>
      <ItemForm
        initial={{ description: '', amount: '' }}
        submitLabel="Adicionar"
        showRepeat={showRepeat}
        onCancel={() => setOpen(false)}
        onSubmit={async (v) => {
          await onAdd(v);
          setOpen(false);
        }}
      />
    </li>
  );
}

function ItemForm(props: {
  initial: { description: string; amount: string };
  submitLabel: string;
  showRepeat?: boolean;
  onCancel: () => void;
  onSubmit: (v: { description: string | null; amountCents: number; repeat?: boolean }) => Promise<void>;
}) {
  const [description, setDescription] = useState(props.initial.description);
  const [amount, setAmount] = useState(props.initial.amount);
  const [repeat, setRepeat] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const descRef = useRef<HTMLInputElement>(null);
  useEffect(() => descRef.current?.focus(), []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const cents = parseBRL(amount);
    if (cents === null) {
      setErr('Valor inválido');
      return;
    }
    setBusy(true);
    try {
      await props.onSubmit({
        description: description.trim() || null,
        amountCents: cents,
        repeat: props.showRepeat ? repeat : undefined,
      });
    } catch {
      setBusy(false);
    }
  };

  return (
    <form className="edit-row" onSubmit={submit} onKeyDown={(e) => e.key === 'Escape' && props.onCancel()}>
      <input
        ref={descRef}
        className="field"
        placeholder="Descrição"
        aria-label="Descrição"
        value={description}
        maxLength={80}
        onChange={(e) => setDescription(e.target.value)}
      />
      <input
        className="field money"
        placeholder="0,00"
        aria-label="Valor"
        inputMode="decimal"
        value={amount}
        onChange={(e) => { setAmount(e.target.value); setErr(null); }}
      />
      <div className="opts">
        {props.showRepeat ? (
          <label className="repeat">
            <input type="checkbox" className="check" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
            repetir nos próximos meses
          </label>
        ) : (
          <span className="repeat">{err}</span>
        )}
        <span className="btns">
          <button type="button" className="small-btn" onClick={props.onCancel}>Cancelar</button>
          <button type="submit" className="small-btn primary" disabled={busy}>{props.submitLabel}</button>
        </span>
        {props.showRepeat && err && <span className="repeat" style={{ color: 'var(--ink)' }}>{err}</span>}
      </div>
    </form>
  );
}

/* ---------------- Para onde vai a sobra ---------------- */

export function SplitBar({ allocations, investir }: { allocations: Allocation[]; investir: number }) {
  const { R, N } = useFmt();
  const parts = allocations.map((a) => ({ key: a.id, cls: a.color, value: Math.max(0, a.amountCents) }));
  parts.push({ key: 'investir', cls: 'ink', value: Math.max(0, investir) });
  const aria =
    'Divisão da sobra: ' +
    [...allocations.map((a) => `${a.label} ${R(a.amountCents)}`), `investir ${R(investir)}`].join(', ');
  if (parts.every((p) => p.value === 0)) {
    return <div className="split none"><span>Nada para dividir ainda</span></div>;
  }
  return (
    <div className="split" role="img" aria-label={aria}>
      {parts.map((p) => (
        <div key={p.key} className={`${p.cls}${p.value === 0 ? ' empty' : ''}`} style={{ flexGrow: p.value }} />
      ))}
    </div>
  );
}

function Destinations({ allocations, totals, editing, actions }: { allocations: Allocation[]; totals: BoardData['totals']; editing: boolean; actions: BoardActions }) {
  const { R, N } = useFmt();
  const [adding, setAdding] = useState(false);
  useEffect(() => { if (!editing) setAdding(false); }, [editing]);
  const conta = allocations.length === 0
    ? 'Tudo o que sobra vai para cá'
    : [N(totals.sobra), ...allocations.map((a) => N(a.amountCents))].join(' − ');
  const negative = totals.investir < 0;

  return (
    <div className="dest">
      {allocations.map((a) => (
        <DestinationItem key={a.id} a={a} editing={editing} actions={actions} />
      ))}
      {editing && adding && (
        <AllocationForm
          initial={{ label: '', amount: '', color: 'pink' }}
          submitLabel="Adicionar"
          onCancel={() => setAdding(false)}
          onSubmit={async (v) => {
            await actions.addAllocation(v);
            setAdding(false);
          }}
        />
      )}
      {editing && !adding && (
        <button type="button" className="item add" onClick={() => setAdding(true)}>+ adicionar destino</button>
      )}
      <div className={`item ink${negative ? ' negative' : ''}`}>
        <p>Para investir</p>
        <strong><Money cents={totals.investir} /></strong>
        <small>{negative ? `A divisão passou da sobra em ${R(-totals.investir)}` : conta}</small>
      </div>
    </div>
  );
}

function DestinationItem({ a, editing, actions }: { a: Allocation; editing: boolean; actions: BoardActions }) {
  const { R, N } = useFmt();
  const [open, setOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { if (!editing) { setOpen(false); setConfirmDel(false); } }, [editing]);

  if (editing && open) {
    return (
      <AllocationForm
        initial={{ label: a.label, amount: centsToInput(a.amountCents), color: a.color }}
        submitLabel="Salvar"
        onCancel={() => setOpen(false)}
        onSubmit={async (v) => {
          actions.updateAllocation(a.id, v);
          setOpen(false);
        }}
      />
    );
  }
  return (
    <div
      className={`item ${a.color}${editing ? ' clickable' : ''}${leaving ? ' leaving' : ''}`}
      onClick={editing && !leaving ? () => setOpen(true) : undefined}
      tabIndex={editing ? 0 : undefined}
      role={editing ? 'button' : undefined}
      aria-label={editing ? `${a.label}, ${R(a.amountCents)}. Enter para editar` : undefined}
      onKeyDown={editing ? (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); setOpen(true); } } : undefined}
    >
      <div className="row">
        <p>{a.label}</p>
        {editing && (
          <button
            type="button"
            className={`x${confirmDel ? ' confirm' : ''}`}
            aria-label={`Remover ${a.label}`}
            onClick={(e) => {
              e.stopPropagation();
              if (confirmDel) {
                setLeaving(true);
                afterLeave(() => actions.deleteAllocation(a.id));
              } else {
                setConfirmDel(true);
                setTimeout(() => setConfirmDel(false), 3000);
              }
            }}
          >
            {confirmDel ? 'Remover?' : '×'}
          </button>
        )}
      </div>
      <strong><Money cents={a.amountCents} /></strong>
      {editing && <small>Toque para editar</small>}
    </div>
  );
}

function AllocationForm(props: {
  initial: { label: string; amount: string; color: DestColor };
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (v: { label: string; amountCents: number; color: DestColor }) => Promise<void>;
}) {
  const [label, setLabel] = useState(props.initial.label);
  const [amount, setAmount] = useState(props.initial.amount);
  const [color, setColor] = useState<DestColor>(props.initial.color);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const cents = parseBRL(amount);
    if (!label.trim()) return setErr('Dê um nome');
    if (cents === null) return setErr('Valor inválido');
    setBusy(true);
    try {
      await props.onSubmit({ label: label.trim(), amountCents: cents, color });
    } catch {
      setBusy(false);
    }
  };

  return (
    <form className={`item editable ${color}`} onSubmit={submit} onKeyDown={(e) => e.key === 'Escape' && props.onCancel()}>
      <input className="field" placeholder="Nome (ex.: Reserva)" aria-label="Nome do destino" value={label} maxLength={60} autoFocus onChange={(e) => { setLabel(e.target.value); setErr(null); }} />
      <input className="field money" placeholder="0,00" aria-label="Valor" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setErr(null); }} />
      <div className="row">
        <div className="dots" role="group" aria-label="Cor">
          {DEST_COLORS.map((c) => (
            <button key={c} type="button" className={`dot ${c}`} aria-pressed={color === c} aria-label={PALETTE[c].name} onClick={() => setColor(c)} />
          ))}
        </div>
        {err && <small>{err}</small>}
      </div>
      <div className="row">
        <button type="button" className="small-btn" onClick={props.onCancel}>Cancelar</button>
        <button type="submit" className="small-btn primary" disabled={busy}>{props.submitLabel}</button>
      </div>
    </form>
  );
}
