import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Board } from '../components/Board';
import { BottomBar } from '../components/BottomBar';
import { supabase } from '../lib/supabase';
import { Mode, useBoard, useBoardActions } from '../lib/hooks';
import { addMonths, currentYm, isValidYm, maxYm, monthLabel, relativeTime } from '../lib/months';

export function MonthPage() {
  const { ym } = useParams();
  if (!isValidYm(ym) || ym > maxYm()) return <Navigate to={`/m/${currentYm()}`} replace />;
  return <BoardPage mode={{ kind: 'month', ym }} />;
}

export function TemplatePage() {
  return <BoardPage mode={{ kind: 'template' }} />;
}

/** Não dispara atalho enquanto a pessoa digita num campo. */
function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

function BoardPage({ mode }: { mode: Mode }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onError = useCallback((msg: string) => setError(msg), []);
  const { data, isLoading, error: loadError, refetch } = useBoard(mode, editing);
  const actions = useBoardActions(mode, onError);
  const navigate = useNavigate();
  const isMonth = mode.kind === 'month';
  const ym = isMonth ? mode.ym : null;

  const canNext = !!ym && addMonths(ym, 1) <= maxYm();
  const goPrev = useCallback(() => ym && navigate(`/m/${addMonths(ym, -1)}`), [ym, navigate]);
  const goNext = useCallback(() => ym && canNext && navigate(`/m/${addMonths(ym, 1)}`), [ym, canNext, navigate]);
  const toggleEdit = useCallback(() => setEditing((e) => !e), []);

  // Atalhos no computador: E = Editar/Pronto, ← → = trocar de mês.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        toggleEdit();
      } else if (e.key === 'ArrowLeft' && ym) {
        goPrev();
      } else if (e.key === 'ArrowRight' && ym) {
        goNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleEdit, goPrev, goNext, ym]);

  return (
    <>
      <main className="has-bottombar">
        <div className="topbar">
          <Link className="brand-link" to="/" aria-label="CaJu, ir para o mês atual">
            <img className="brand-symbol" src="/caju-symbol.svg" alt="" width="48" height="48" />
            <img className="brand-full" src="/caju-logo.svg" alt="" width="132" height="50" />
          </Link>
          <span className="eyebrow">{ym ? monthLabel(ym) : 'Modelo fixo'}</span>
          <div className="actions">
            {isMonth && <Link className="pill" to="/modelo">Modelo fixo</Link>}
            <button className="pill" onClick={() => supabase.auth.signOut()}>Sair</button>
          </div>
        </div>

        {error && (
          <div className="banner error" role="alert">
            <span>Não deu para salvar: {error}</span>
            <button aria-label="Fechar aviso" onClick={() => setError(null)}>×</button>
          </div>
        )}

        {isMonth ? (
          <>
            <h1>Nosso dinheiro do mês</h1>
            <p className="lede">Quanto entra, quanto sai e o que fazemos com o que sobra.</p>
          </>
        ) : (
          <>
            <h1>Nosso modelo fixo</h1>
            <p className="lede">O padrão de todo mês. Mudanças aqui valem para os próximos meses (o mês atual não muda).</p>
          </>
        )}

        {editing && (
          <div className="banner info">
            <span>
              {isMonth
                ? 'Modo edição: toque numa linha para mudar, use × para remover e “+ adicionar” para incluir. Mudanças aqui valem só para este mês.'
                : 'Modo edição: toque numa linha para mudar, use × para remover e “+ adicionar” para incluir.'}
            </span>
          </div>
        )}

        {/* Anuncia para leitores de tela quando o modo edição liga/desliga */}
        <p className="sr-only" aria-live="polite">{editing ? 'Modo edição ligado' : 'Modo edição desligado'}</p>

        {isLoading && <p className="loading">Carregando…</p>}
        {loadError && !data && (
          <div className="banner error" role="alert">
            <span>Não deu para carregar: {loadError.message}</span>
            <button className="small-btn" onClick={() => refetch()}>Tentar de novo</button>
          </div>
        )}
        {data && (
          <div key={ym ?? 'modelo'} className="board-fade">
            <Board data={data} editing={editing} isMonth={isMonth} actions={actions} />
          </div>
        )}

        {data?.lastChange && (
          <footer>
            Última alteração {data.lastChange.byName ? `por ${data.lastChange.byName} ` : ''}
            {relativeTime(data.lastChange.at)}.
          </footer>
        )}
      </main>

      <BottomBar
        ym={ym}
        backYm={currentYm()}
        canNext={canNext}
        onPrev={goPrev}
        onNext={goNext}
        editing={editing}
        onToggleEdit={toggleEdit}
      />
    </>
  );
}
