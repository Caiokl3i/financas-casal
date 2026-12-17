import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { Board as BoardData } from '../lib/api';
import { useAchievements, useShopping } from '../lib/lists';
import { copy, type SpaceKind } from '../lib/copy';
import { useFmt } from '../lib/privacy';
import { Money, SplitBar, Summary } from './Board';


/** Aba "Mês": o resumo do mês num painel, com atalhos para as outras abas. */
export function MonthOverview({ data, ym, kind = 'couple' }: { data: BoardData; ym: string; kind?: SpaceKind }) {
  const { R } = useFmt();
  const c = copy(kind);
  const nothingToSplit = data.totals.entra === 0 && data.totals.sai === 0;
  const { people, totals, allocations } = data;
  const shopping = useShopping();
  const goals = useAchievements('goal');
  const wins = useAchievements('done');
  const pago = totals.sai > 0 ? Math.round((totals.jaPago / totals.sai) * 100) : 0;
  const goalsPage = goals.data?.pages[0];
  const winsPage = wins.data?.pages[0];

  return (
    <>
      <Summary totals={totals} />

      <div className="overview">
        {people.map((p) => {
          const pp = totals.porPessoa[p.id] ?? { entra: 0, sai: 0 };
          return (
            <Link key={p.id} to={`/m/${ym}/entra-sai`} className={`card tile person ${p.color}`}>
              <p className="tile-k">{p.name}</p>
              {pp.entra === 0 && pp.sai === 0 ? (
                <p className="tile-s">Nada anotado ainda</p>
              ) : (
                <dl className="kv">
                  <div><dt>Entra</dt><dd><Money cents={pp.entra} /></dd></div>
                  <div><dt>Sai</dt><dd><Money cents={pp.sai} /></dd></div>
                  <div className="strong"><dt>Fica</dt><dd><Money cents={pp.entra - pp.sai} /></dd></div>
                </dl>
              )}
              <span className="go">{pp.entra === 0 && pp.sai === 0 ? 'Anotar entradas e saídas' : 'Ver entradas e saídas'} <ArrowRight aria-hidden="true" strokeWidth={2.5} /></span>
            </Link>
          );
        })}

        <Link to={`/m/${ym}/entra-sai`} className="card tile">
          <p className="tile-k">Contas do mês</p>
          <strong className="tile-v">
            {totals.sai === 0 ? 'Nenhuma conta' : totals.faltaPagar === 0 ? 'Tudo pago 🎉' : <>Falta <Money cents={totals.faltaPagar} /></>}
          </strong>
          {totals.sai === 0 ? (
            <p className="tile-s">{c.billsEmpty}</p>
          ) : (
            <>
              <div className="meter" role="img" aria-label={`${pago}% das contas pagas`}>
                <span style={{ width: `${pago}%` }} />
              </div>
              <p className="tile-s">Já pago {R(totals.jaPago)} de {R(totals.sai)}</p>
            </>
          )}
          <span className="go">{totals.sai === 0 ? 'Anotar contas' : 'Marcar contas'} <ArrowRight aria-hidden="true" strokeWidth={2.5} /></span>
        </Link>

        <Link to={`/m/${ym}/sobra`} className="card tile wide">
          <p className="tile-k">Para onde vai a sobra</p>
          {nothingToSplit ? (
            <p className="tile-s">{c.sobraEmpty}</p>
          ) : (
          <>
          <SplitBar allocations={allocations} investir={totals.investir} />
          <ul className="legend">
            {allocations.map((a) => (
              <li key={a.id}><span className={`sw ${a.color}`} aria-hidden="true" />{a.label} <b>{R(a.amountCents)}</b></li>
            ))}
            <li><span className="sw ink" aria-hidden="true" />Investir <b>{R(totals.investir)}</b></li>
          </ul>
          </>
          )}
          <span className="go">Ver a sobra <ArrowRight aria-hidden="true" strokeWidth={2.5} /></span>
        </Link>

        <Link to="/compras" className="card tile">
          <p className="tile-k">Compras</p>
          <strong className="tile-v">
            {!shopping.data ? '…' : shopping.data.pending.length === 0 ? 'Lista vazia' : <>Falta <Money cents={shopping.data.totals.pendente} /></>}
          </strong>
          <p className="tile-s">
            {!shopping.data
              ? 'Carregando…'
              : shopping.data.pending.length === 0
                ? c.shoppingEmpty
                : `${shopping.data.pending.length} ${shopping.data.pending.length === 1 ? 'item na lista' : 'itens na lista'}`}
          </p>
          <span className="go">Ver compras <ArrowRight aria-hidden="true" strokeWidth={2.5} /></span>
        </Link>

        <Link to="/conquistas" className="card tile">
          <p className="tile-k">Conquistas</p>
          <strong className="tile-v">
            {!goalsPage ? '…' : goalsPage.total === 0 ? 'Nenhuma meta ainda' : `${goalsPage.total} ${goalsPage.total === 1 ? 'meta' : 'metas'}`}
          </strong>
          <p className="tile-s">
            {!winsPage
              ? 'Carregando…'
              : winsPage.total > 0
                ? `${winsPage.total} já ${winsPage.total === 1 ? 'conquistada' : 'conquistadas'}`
                : goalsPage?.total === 0 ? c.firstGoal : 'Nenhuma conquistada ainda'}
          </p>
          <span className="go">Ver conquistas <ArrowRight aria-hidden="true" strokeWidth={2.5} /></span>
        </Link>
      </div>
    </>
  );
}
