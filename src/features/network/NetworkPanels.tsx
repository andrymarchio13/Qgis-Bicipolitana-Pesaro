/** Schede che si aprono sullo schema scegliendo una linea o una fermata. */
import { Link, useNavigate } from 'react-router-dom';

import { Icon, LineBadge } from '../../components/UI';
import { useAppStore } from '../../store/useAppStore';
import { LineSummary, lineRoute } from './LineSummary';
import { STATIONS_BY_ID, linesOfStation, type Station } from './network';
import { StopStrip } from './StopStrip';

interface PanelProps {
  id: string;
  onClose: () => void;
}

function CloseButton({ onClose }: { onClose: () => void }): JSX.Element {
  return (
    <button type="button" className="icon-btn icon-btn--plain panel-card__close" onClick={onClose} aria-label="Chiudi la scheda">
      <Icon name="x" />
    </button>
  );
}

export function LinePanel({ id, onClose }: PanelProps): JSX.Element {
  const line = useAppStore((s) => s.data?.linesById.get(id));
  return (
    <section className="panel-card" aria-label={`Linea ${id}`}>
      <CloseButton onClose={onClose} />
      <LineSummary id={id} line={line} headingLevel={2} />
      <Link className="btn btn--primary btn--block" to={`/linea/${id}`}>
        Apri la scheda della linea
      </Link>
      <h3 className="panel-card__title">Fermate e coincidenze</h3>
      <StopStrip lineId={id} />
    </section>
  );
}

const toLocation = (station: Station) => ({
  lng: station.lng,
  lat: station.lat,
  label: station.name,
  source: 'line' as const,
});

export function StationPanel({ id, onClose }: PanelProps): JSX.Element | null {
  const navigate = useNavigate();
  const setOrigin = useAppStore((s) => s.setOrigin);
  const setDestination = useAppStore((s) => s.setDestination);
  const station = STATIONS_BY_ID.get(id);
  if (!station) return null;
  const lines = linesOfStation(station);

  return (
    <section className="panel-card" aria-label={station.name}>
      <CloseButton onClose={onClose} />
      <h2 className="panel-card__station">{station.name}</h2>
      <p className="muted">
        {lines.length > 1 ? `Interscambio fra ${lines.length} linee` : 'Fermata di una sola linea'}
      </p>
      <ul className="line-links">
        {lines.map((line) => (
          <li key={line}>
            <Link to={`/?linea=${line}`}>
              <LineBadge id={line} />
              <span>{lineRoute(line)}</span>
              <Icon name="chevron-right" size={18} />
            </Link>
          </li>
        ))}
      </ul>
      <div className="btn-row">
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => {
            setOrigin(toLocation(station));
            navigate('/percorso');
          }}
        >
          Parti da qui
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => {
            setDestination(toLocation(station));
            navigate('/percorso');
          }}
        >
          Arriva qui
        </button>
      </div>
    </section>
  );
}
