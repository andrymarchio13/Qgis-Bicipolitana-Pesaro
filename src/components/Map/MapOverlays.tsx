/** Quel che sta sopra la mappa: meteo, dintorni, comandi, avvisi di scelta. */
import type { UseLocationResult } from '../../hooks/useLocation';
import { useAppStore } from '../../store/useAppStore';
import { Icon } from '../UI';
import { WeatherBadge } from '../Weather/WeatherBadge';
import { NearbyBadge } from './NearbyBadge';

const PICKING_TEXT = {
  report: 'Tocca sulla mappa il punto da segnalare',
  origin: 'Tocca sulla mappa il punto di partenza',
  destination: 'Tocca sulla mappa la destinazione',
} as const;

export function MapOverlays({ location }: { location: UseLocationResult }): JSX.Element {
  const pickingMode = useAppStore((s) => s.pickingMode);
  const setPickingMode = useAppStore((s) => s.setPickingMode);
  const { position } = location;
  const isReporting = pickingMode === 'report';

  return (
    <>
      <WeatherBadge />
      <NearbyBadge position={position ? [position.lng, position.lat] : null} />

      {/* Finche' la mappa aspetta un tocco, la fascia lo dice. */}
      {pickingMode ? (
        <div className="picking-hint" role="status">
          <Icon name="pin" size={18} />
          <span>{PICKING_TEXT[pickingMode]}</span>
          <button type="button" onClick={() => setPickingMode(null)}>
            Annulla
          </button>
        </div>
      ) : null}

      <div className="map-controls">
        <button
          type="button"
          className={`icon-btn${isReporting ? ' icon-btn--active' : ''}`}
          onClick={() => setPickingMode(isReporting ? null : 'report')}
          aria-pressed={isReporting}
          aria-label="Segnala un punto sulla mappa"
          title="Segnala un punto (buca, cantiere, ostacolo…)"
        >
          <Icon name="pin" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => void location.locate()}
          aria-label="Centra sulla mia posizione"
          title="La mia posizione"
        >
          <Icon name="locate" />
        </button>
      </div>
    </>
  );
}
