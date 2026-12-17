import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { isTyping } from '../lib/keys';
import { Logo } from './Logo';
import { setValuesHidden, useValuesHidden, valuesHidden } from '../lib/privacy';
import { supabase } from '../lib/supabase';
import { monthLabel, monthShort } from '../lib/months';

export interface MonthNav {
  ym: string;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

/** ‹ Dez 2026 › — botões redondos e a pílula do mês. */
export function MonthSwitcher({ ym, canPrev, canNext, onPrev, onNext }: MonthNav) {
  return (
    <div className="switcher" role="group" aria-label="Trocar de mês">
      <button type="button" className="round" aria-label="Mês anterior" aria-keyshortcuts="ArrowLeft" disabled={!canPrev} onClick={onPrev}>
        <ChevronLeft aria-hidden="true" strokeWidth={3} />
      </button>
      <span className="month-pill" aria-live="polite">
        <span className="short">{monthShort(ym)}</span>
        <span className="long">{monthLabel(ym)}</span>
      </span>
      <button type="button" className="round" aria-label="Próximo mês" aria-keyshortcuts="ArrowRight" disabled={!canNext} onClick={onNext}>
        <ChevronRight aria-hidden="true" strokeWidth={3} />
      </button>
    </div>
  );
}

/** Olho: esconde (ou mostra) todos os valores em R$, para usar o app em público. */
function HideValuesButton({ className = '' }: { className?: string }) {
  const hidden = useValuesHidden();
  return (
    <button
      type="button"
      className={`round eye${hidden ? ' on' : ''} ${className}`}
      aria-label={hidden ? 'Mostrar valores' : 'Esconder valores'}
      title={hidden ? 'Mostrar valores (O)' : 'Esconder valores (O)'}
      aria-pressed={hidden}
      aria-keyshortcuts="O"
      onClick={() => setValuesHidden(!hidden)}
    >
      {hidden ? <EyeOff aria-hidden="true" strokeWidth={2.5} /> : <Eye aria-hidden="true" strokeWidth={2.5} />}
    </button>
  );
}

/** Modelo fixo, Ajustes e Sair: na barra de cima no computador; numa linha abaixo do título no celular. */
export function AccountLinks({ showModelo = true, className = '' }: { showModelo?: boolean; className?: string }) {
  return (
    <div className={`actions ${className}`}>
      {className.includes('desktop-only') && <HideValuesButton />}
      {showModelo && <NavLink className="pill" to="/modelo">Modelo fixo</NavLink>}
      <NavLink className="pill" to="/ajustes">Ajustes</NavLink>
      <button className="pill" onClick={() => supabase.auth.signOut()}>Sair</button>
    </div>
  );
}

/** Barra de cima, sempre grudada no topo: troca de mês (ou o nome da tela) e o logo. */
export function TopBar({ month, title, showModelo = true }: { month?: MonthNav; title?: string; showModelo?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  // Atalho no computador: O = esconder/mostrar valores.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        setValuesHidden(!valuesHidden());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <header className={`topbar${scrolled ? ' scrolled' : ''}`}>
      <div className="topbar-inner">
        <Link className="brand-link" to="/" aria-label="CaJu, ir para o mês atual">
          <img className="brand-symbol" src="/caju-symbol.svg" alt="" width="40" height="40" />
          <span className="brand-full"><Logo width={132} height={50} /></span>
        </Link>
        <div className="center">{month ? <MonthSwitcher {...month} /> : <span className="eyebrow">{title}</span>}</div>
        <HideValuesButton className="mobile-only" />
        <AccountLinks showModelo={showModelo} className="desktop-only" />
      </div>
    </header>
  );
}
