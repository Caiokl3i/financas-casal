import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { useMe, usePeople, useSession } from './lib/hooks';
import { applyTheme } from './lib/theme';
import { useAuthHold } from './lib/authHold';
import { currentYm } from './lib/months';
import type { PersonColor } from './lib/api';
import { TabBar } from './components/TabBar';
import { ConfirmPage } from './pages/ConfirmPage';
import { InvitePage } from './pages/InvitePage';
import { NewPasswordPage } from './pages/NewPasswordPage';
import { PrivacyPage, TermsPage } from './pages/LegalPages';
import { LoginPage } from './pages/LoginPage';
import { SetupPage } from './pages/SetupPage';
import { SettingsPage } from './pages/SettingsPage';
import { MonthPage, TemplatePage } from './pages/BoardPage';
import { AchievementsPage, ShoppingPage } from './pages/ListsPage';

const Loading = () => <main><p className="loading">Carregando…</p></main>;

/** Telas com abas: a barra fica montada uma vez só, então a entrada dela
 *  toca só ao abrir o app, e não de novo a cada troca de aba. */
const WithTabs = () => (
  <>
    <Outlet />
    <TabBar />
  </>
);

export function App() {
  const session = useSession();
  const hold = useAuthHold();
  const me = useMe(!!session);
  const { pathname } = useLocation();
  // Cores da casa seguem as pessoas do espaço (em ordem: quem criou primeiro).
  const people = usePeople(!!me.data?.space);
  const colors = (me.data?.space && people.data?.map((p) => p.color).join(',')) || '';
  useEffect(() => applyTheme(colors ? (colors.split(',') as PersonColor[]) : []), [colors]);
  // O convite cuida sozinho de sessão e espaço: abre com ou sem login.
  if (pathname === '/convite') return <InvitePage />;
  // Páginas abertas com ou sem login (links dos e-mails e textos legais).
  if (pathname === '/auth/confirmar') return <ConfirmPage />;
  if (pathname === '/nova-senha') return <NewPasswordPage />;
  if (pathname === '/termos') return <TermsPage />;
  if (pathname === '/privacidade') return <PrivacyPage />;
  if (session === undefined) return <Loading />;

  if (!session || hold) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (me.isLoading) return <Loading />;
  if (me.error || !me.data) {
    return (
      <main>
        <div className="banner error" role="alert"><span>{(me.error as Error | null)?.message ?? 'Não foi possível carregar sua conta.'}</span></div>
        <p><button className="pill" onClick={() => me.refetch()}>Tentar de novo</button></p>
      </main>
    );
  }

  const space = me.data.space;
  if (!space) {
    return (
      <Routes>
        <Route path="/montar" element={<SetupPage />} />
        <Route path="*" element={<Navigate to="/montar" replace />} />
      </Routes>
    );
  }

  const kind = space.kind;
  const firstYm = space.startsOn.slice(0, 7);
  return (
    <Routes>
      <Route element={<WithTabs />}>
        <Route path="/m/:ym" element={<MonthPage section="mes" kind={kind} firstYm={firstYm} />} />
        <Route path="/m/:ym/entra-sai" element={<MonthPage section="entra-sai" kind={kind} firstYm={firstYm} />} />
        <Route path="/m/:ym/sobra" element={<MonthPage section="sobra" kind={kind} firstYm={firstYm} />} />
        <Route path="/modelo" element={<TemplatePage kind={kind} firstYm={firstYm} />} />
        <Route path="/compras" element={<ShoppingPage kind={kind} />} />
        <Route path="/conquistas" element={<AchievementsPage kind={kind} />} />
        <Route path="/ajustes" element={<SettingsPage me={me.data} />} />
      </Route>
      <Route path="/listas" element={<Navigate to="/compras" replace />} />
      <Route path="/montar" element={<Navigate to={`/m/${currentYm()}`} replace />} />
      <Route path="*" element={<Navigate to={`/m/${currentYm()}`} replace />} />
    </Routes>
  );
}
