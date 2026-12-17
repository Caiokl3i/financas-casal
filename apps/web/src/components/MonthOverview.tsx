import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { Board as BoardData } from '../lib/api';
import { useAchievements, useShopping } from '../lib/lists';
import { formatBRL } from '../lib/money';
import { Money, SplitBar, Summary } from './Board';

const R = (c: number) => formatBRL(c);

/** Aba "Mês": o resumo do mês num painel, com atalhos para as outras abas. */
export function MonthOverview({ data, ym }: { data: BoardData; ym: string }) {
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
              <dl className="kv">
                <div><dt>Entra</dt><dd><Money cents={pp.entra} /></dd></div>
                <div><dt>Sai</dt><dd><Money cents={pp.sai} /></dd></div>
                <div className="strong"><dt>Fica</dt><dd><Money cents={pp.entra - pp.sai} /></dd></div>
              </dl>
              <span className="go">Ver entradas e saídas <ArrowRight aria-hidden="true" strokeWidth={2.5} /></span>
            </Link>
          );
        })}

        <Link to={`/m/${ym}/entra-sai`} className="card tile">
          <p className="tile-k">Contas do mês</p>
          <strong className="tile-v">
            {totals.sai === 0 ? 'Nenhuma conta' : totals.faltaPagar === 0 ? 'Tudo pago 🎉' : <>Falta <Money cents={totals.faltaPagar} /></>}
          </strong>
          <div className="meter" role="img" aria-label={`${pago}% das contas pagas`}>
            <span style={{ width: `${pago}%` }} />
          </div>
          <p className="tile-s">Já pago {R(totals.jaPago)} de {R(totals.sai)}</p>
          <span className="go">Marcar contas <ArrowRight aria-hidden="true" strokeWidth={2.5} /></span>
        </Link>

        <Link to={`/m/${ym}/sobra`} className="card tile wide">
          <p className="tile-k">Para onde vai a sobra</p>
          <SplitBar allocations={allocations} investir={totals.investir} />
          <ul className="legend">
            {allocations.map((a) => (
              <li key={a.id}><span className={`sw ${a.color}`} aria-hidden="true" />{a.label} <b>{R(a.amountCents)}</b></li>
            ))}
            <li><span className="sw ink" aria-hidden="true" />Investir <b>{R(totals.investir)}</b></li>
          </ul>
          <span className="go">Ver a sobra <ArrowRight aria-hidden="true" strokeWidth={2.5} /></span>
        </Link>

        <Link to="/compras" className="card tile">
          <p className="tile-k">Compras</p>
          <strong className="tile-v">
            {shopping.data ? <>Falta <Money cents={shopping.data.totals.pendente} /></> : '…'}
          </strong>
          <p className="tile-s">
            {shopping.data
              ? `${shopping.data.pending.length} ${shopping.data.pending.length === 1 ? 'item na lista' : 'itens na lista'}`
              : 'Carregando…'}
          </p>
          <span className="go">Ver compras <ArrowRight aria-hidden="true" strokeWidth={2.5} /></span>
        </Link>

        <Link to="/conquistas" className="card tile">
          <p className="tile-k">Conquistas</p>
          <strong className="tile-v">
            {goalsPage ? `${goalsPage.total} ${goalsPage.total === 1 ? 'meta' : 'metas'}` : '…'}
          </strong>
          <p className="tile-s">
            {winsPage ? `${winsPage.total} já ${winsPage.total === 1 ? 'conquistada' : 'conquistadas'}` : 'Carregando…'}
          </p>
          <span className="go">Ver conquistas <ArrowRight aria-hidden="true" strokeWidth={2.5} /></span>
        </Link>
      </div>
    </>
  );
}
