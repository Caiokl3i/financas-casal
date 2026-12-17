import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Board, EntraSai, SobraSection } from '../components/Board';
import { MonthOverview } from '../components/MonthOverview';
import { TabBar } from '../components/TabBar';
import { AccountLinks, TopBar } from '../components/TopBar';
import { copy, type SpaceKind } from '../lib/copy';
import { Mode, useBoard, useBoardActions } from '../lib/hooks';
import { addMonths, currentYm, isValidYm, maxYm, relativeTime, rememberYm } from '../lib/months';

export type MonthSection = 'mes' | 'entra-sai' | 'sobra';

function sectionCopy(kind: SpaceKind): Record<MonthSection | 'modelo', { title: string; lede: string }> {
  const c = copy(kind);
  return {
    mes: { title: c.monthTitle, lede: c.monthLede },
    'entra-sai': { title: 'O que entra e o que sai', lede: c.entraSaiLede },
    sobra: { title: 'O que sobra e para onde vai', lede: 'O que fica depois das contas e para onde cada parte vai.' },
    modelo: { title: c.templateTitle, lede: 'O padrão de todo mês. Mudanças aqui valem para os próximos meses (o mês atual não muda).' },
  };
}

/** `firstYm` (AAAA-MM): primeiro mês do espaço, vindo de `GET /me` (sem pedido extra). */
export function MonthPage({ section, kind = 'couple', firstYm }: { section: MonthSection; kind?: SpaceKind; firstYm?: string }) {
  const { ym } = useParams();
  if (!isValidYm(ym) || ym > maxYm()) return <Navigate to={`/m/${currentYm()}`} replace />;
  // Antes do primeiro mês ninguém do espaço existe: volta para o primeiro (mantendo a aba).
  if (firstYm && ym < firstYm) {
    const sub = section === 'mes' ? '' : `/${section}`;
    return <Navigate to={`/m/${firstYm}${sub}`} replace />;
  }
  return <BoardPage mode={{ kind: 'month', ym }} section={section} kind={kind} firstYm={firstYm} />;
}

export function TemplatePage({ kind = 'couple', firstYm }: { kind?: SpaceKind; firstYm?: string }) {
  return <BoardPage mode={{ kind: 'template' }} section="modelo" kind={kind} firstYm={firstYm} />;
}

/** Não dispara atalho enquanto a pessoa digita num campo. */
export function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

function BoardPage({ mode, section, kind, firstYm }: { mode: Mode; section: MonthSection | 'modelo'; kind: SpaceKind; firstYm?: string }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onError = useCallback((msg: string) => setError(msg), []);
  const { data, isLoading, error: loadError, refetch } = useBoard(mode, editing);
  const actions = useBoardActions(mode, onError);
  const navigate = useNavigate();
  const isMonth = mode.kind === 'month';
  const ym = isMonth ? mode.ym : null;
  const editable = section !== 'mes';
  const text = sectionCopy(kind)[section];

  useEffect(() => { if (ym) rememberYm(ym); }, [ym]);
  // Trocar de aba sai do modo edição
  useEffect(() => setEditing(false), [section]);

  const sub = section === 'mes' || section === 'modelo' ? '' : `/${section}`;
  const canNext = !!ym && addMonths(ym, 1) <= maxYm();
  const canPrev = !!ym && (!firstYm || addMonths(ym, -1) >= firstYm);
  const goPrev = useCallback(() => ym && canPrev && navigate(`/m/${addMonths(ym, -1)}${sub}`), [ym, sub, canPrev, navigate]);
  const goNext = useCallback(() => ym && canNext && navigate(`/m/${addMonths(ym, 1)}${sub}`), [ym, sub, canNext, navigate]);
  const toggleEdit = useCallback(() => setEditing((e) => !e), []);

  // Atalhos no computador: E = Editar/Pronto, ← → = trocar de mês.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if ((e.key === 'e' || e.key === 'E') && editable) {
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
  }, [toggleEdit, goPrev, goNext, ym, editable]);

  return (
    <>
      <TopBar
        month={ym ? { ym, canPrev, canNext, onPrev: goPrev, onNext: goNext } : undefined}
        title={ym ? undefined : 'Modelo fixo'}
        showModelo={isMonth}
      />
      <main className="has-tabbar">
        {error && (
          <div className="banner error" role="alert">
            <span>Não deu para salvar: {error}</span>
            <button aria-label="Fechar aviso" onClick={() => setError(null)}>×</button>
          </div>
        )}

        <div className="page-head">
          <h1>{text.title}</h1>
          {editable && (
            <button
              type="button"
              className={`pill edit-toggle${editing ? ' on' : ''}`}
              aria-pressed={editing}
              aria-keyshortcuts="E"
              onClick={toggleEdit}
            >
              {editing && <span className="edit-icon" aria-hidden="true">✓</span>}
              {editing ? 'Pronto' : 'Editar'}
            </button>
          )}
        </div>
        <p className="lede">{text.lede}</p>
        <AccountLinks showModelo={isMonth} className="mobile-only" />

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
        {editable && <p className="sr-only" aria-live="polite">{editing ? 'Modo edição ligado' : 'Modo edição desligado'}</p>}

        {isLoading && <p className="loading">Carregando…</p>}
        {loadError && !data && (
          <div className="banner error" role="alert">
            <span>Não deu para carregar: {loadError.message}</span>
            <button className="small-btn" onClick={() => refetch()}>Tentar de novo</button>
          </div>
        )}
        {data && (
          <div key={`${ym ?? 'modelo'}-${section}`} className="board-fade">
            {section === 'mes' && ym && <MonthOverview data={data} ym={ym} />}
            {section === 'entra-sai' && <EntraSai kind={kind} firstYm={firstYm} data={data} editing={editing} isMonth={isMonth} actions={actions} />}
            {section === 'sobra' && <SobraSection data={data} editing={editing} actions={actions} heading={false} />}
            {section === 'modelo' && <Board kind={kind} firstYm={firstYm} data={data} editing={editing} isMonth={false} actions={actions} />}
          </div>
        )}

        {data?.lastChange && (
          <footer>
            Última alteração {data.lastChange.byName ? `por ${data.lastChange.byName} ` : ''}
            {relativeTime(data.lastChange.at)}.
          </footer>
        )}
      </main>
      <TabBar />
    </>
  );
}
