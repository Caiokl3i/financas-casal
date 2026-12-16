import { NavLink, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';

/** Barra de cima: logo (leva ao mês atual), onde estamos e os atalhos para as outras telas. */
export function TopBar({ eyebrow, showModelo = true, showListas = true }: { eyebrow: string; showModelo?: boolean; showListas?: boolean }) {
  return (
    <div className="topbar">
      <Link className="brand-link" to="/" aria-label="CaJu, ir para o mês atual">
        <img className="brand-symbol" src="/caju-symbol.svg" alt="" width="48" height="48" />
        <img className="brand-full" src="/caju-logo.svg" alt="" width="132" height="50" />
      </Link>
      <span className="eyebrow">{eyebrow}</span>
      <div className="actions">
        {showListas && <NavLink className="pill" to="/listas">Listas</NavLink>}
        {showModelo && <NavLink className="pill" to="/modelo">Modelo fixo</NavLink>}
        <button className="pill" onClick={() => supabase.auth.signOut()}>Sair</button>
      </div>
    </div>
  );
}
