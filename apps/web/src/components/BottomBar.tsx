import { Link } from 'react-router-dom';
import { monthLabel, monthShort } from '../lib/months';

interface Props {
  /** Mês aberto (AAAA-MM) ou null no modelo fixo. */
  ym: string | null;
  backYm: string;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  editing?: boolean;
  /** Sem isso, a barra só mostra a navegação (ex.: na página de listas). */
  onToggleEdit?: () => void;
}

/** Barra fixa no rodapé: trocar de mês e entrar/sair do modo edição sem rolar até o topo. */
export function BottomBar({ ym, backYm, canNext, onPrev, onNext, editing = false, onToggleEdit }: Props) {
  return (
    <nav className={`bottombar${editing ? ' is-editing' : ''}`} aria-label={onToggleEdit ? 'Controles do mês' : 'Navegação'}>
      <div className="bottombar-inner">
        {ym ? (
          <div className="month-nav">
            <button type="button" className="square" aria-label="Mês anterior" aria-keyshortcuts="ArrowLeft" onClick={onPrev}>
              ‹
            </button>
            <span className="name" aria-live="polite">
              <span className="short">{monthShort(ym)}</span>
              <span className="long">{monthLabel(ym)}</span>
            </span>
            <button
              type="button"
              className="square"
              aria-label="Próximo mês"
              aria-keyshortcuts="ArrowRight"
              disabled={!canNext}
              onClick={onNext}
            >
              ›
            </button>
          </div>
        ) : (
          <Link className="pill" to={`/m/${backYm}`}>‹ Voltar ao mês</Link>
        )}
        {onToggleEdit && (
        <button
          type="button"
          className={`pill edit-toggle${editing ? ' on' : ''}`}
          aria-pressed={editing}
          aria-keyshortcuts="E"
          onClick={onToggleEdit}
        >
          {editing && <span className="edit-icon" aria-hidden="true">✓</span>}
          {editing ? 'Pronto' : 'Editar'}
        </button>
        )}
      </div>
    </nav>
  );
}
