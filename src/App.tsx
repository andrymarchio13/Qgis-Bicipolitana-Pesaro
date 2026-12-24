/**
 * Struttura dell'applicazione. La rete e le pagine di testo si aprono subito;
 * la mappa geografica, molto piu' pesante, si scarica quando serve.
 */
import { Suspense, lazy, useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';

import { SiteHeader } from './components/Layout/SiteHeader';
import { Spinner } from './components/UI';
import { NetworkPage } from './features/network/NetworkPage';
import { warmOfflineCache } from './services/data';
import { AboutPage, PrivacyPage } from './pages/InfoPages';
import { useAppStore } from './store/useAppStore';

const WorkspacePage = lazy(() => import('./pages/WorkspacePage'));

const TITLES: Record<string, string> = {
  percorso: 'Calcola un percorso',
  linea: 'Linea',
  linee: 'Le linee',
  servizi: 'Servizi lungo la rete',
  info: 'Il progetto',
  privacy: 'Privacy',
};
const SITE = 'Bicipolitana di Pesaro';

function useDocumentTitle(): void {
  const { pathname } = useLocation();
  useEffect(() => {
    const [section = '', id] = pathname.split('/').filter(Boolean);
    const title = TITLES[section];
    document.title = title ? `${title}${id ? ` ${id}` : ''}, ${SITE}` : SITE;
  }, [pathname]);
}

function NotFoundPage(): JSX.Element {
  return (
    <main className="page document">
      <h1>Pagina non trovata</h1>
      <p>L’indirizzo non corrisponde a nessuna pagina del sito.</p>
      <Link className="btn btn--primary" to="/">
        Vai alla rete
      </Link>
    </main>
  );
}

const workspace = (view: 'percorso' | 'linea' | 'servizi'): JSX.Element => (
  <Suspense
    fallback={
      <div className="page-loading">
        <Spinner label="Carico la mappa…" />
      </div>
    }
  >
    <WorkspacePage view={view} />
  </Suspense>
);

export function App(): JSX.Element {
  const init = useAppStore((s) => s.init);
  useDocumentTitle();

  useEffect(() => {
    void init().then(warmOfflineCache);
  }, [init]);

  return (
    <div className="app">
      <SiteHeader />
      <Routes>
        <Route path="/" element={<NetworkPage />} />
        <Route path="/linee" element={<NetworkPage />} />
        <Route path="/percorso" element={workspace('percorso')} />
        <Route path="/linea/:id" element={workspace('linea')} />
        <Route path="/servizi" element={workspace('servizi')} />
        <Route path="/info" element={<AboutPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}
