import { Link } from 'react-router-dom';

import { useAppStore } from '../../store/useAppStore';
import { formatDate } from '../../utils/format';

/** Chi ha fatto il progetto, con quali dati, e cosa non e'. */
export function SiteFooter(): JSX.Element {
  const updated = useAppStore((s) => s.data?.metadata.layerDates?.linee);
  return (
    <footer className="site-footer">
      <p>
        Progetto universitario di Geomatica, Università degli Studi di Urbino Carlo Bo. Non è un
        servizio ufficiale del Comune di Pesaro.
      </p>
      <p>
        Dati: progetto QGIS Pesaro2026, Comune di Pesaro, Regione Marche, ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          OpenStreetMap
        </a>{' '}
        contributors.
        {updated ? ` Linee aggiornate il ${formatDate(updated)}.` : ''}
      </p>
      <p>
        <Link to="/info">Il progetto e le fonti</Link> <Link to="/privacy">Privacy</Link>
      </p>
    </footer>
  );
}
