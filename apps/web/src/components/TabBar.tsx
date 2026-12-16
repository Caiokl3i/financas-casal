import { NavLink, useLocation } from 'react-router-dom';
import { ArrowDownUp, CalendarDays, ChartPie, ShoppingCart, Trophy } from 'lucide-react';
import type { ComponentType } from 'react';
import { lastOpenYm } from '../lib/months';

type Icon = ComponentType<{ strokeWidth?: number; 'aria-hidden'?: boolean | 'true' }>;

/** Abas do app: barra embaixo no celular, trilho de botões à direita no computador. */
export function TabBar() {
  const { pathname } = useLocation();
  const ym = pathname.match(/^\/m\/(\d{4}-\d{2})/)?.[1] ?? lastOpenYm();
  const tabs: { to: string; label: string; short?: string; icon: Icon; end?: boolean }[] = [
    { to: `/m/${ym}`, label: 'Mês', icon: CalendarDays, end: true },
    { to: `/m/${ym}/entra-sai`, label: 'Entra e sai', icon: ArrowDownUp },
    { to: `/m/${ym}/sobra`, label: 'Sobra', icon: ChartPie },
    { to: '/compras', label: 'Compras', icon: ShoppingCart },
    { to: '/conquistas', label: 'Conquistas', icon: Trophy },
  ];
  return (
    <nav className="tabbar" aria-label="Seções">
      {tabs.map(({ to, label, icon: I, end }) => (
        <NavLink key={label} to={to} end={end} className="tab">
          <span className="ico"><I aria-hidden="true" strokeWidth={2.5} /></span>
          <span className="lbl">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
