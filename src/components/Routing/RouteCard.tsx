/** Scheda di un percorso alternativo. */
import { connectorSummary, routeRationale } from '../../services/routing/instructions';
import type { Route } from '../../types';
import { formatDistance, formatDuration } from '../../utils/geo';
import { iconOr } from '../../config/icons';
import { EstimateChip, Icon, LineBadge } from '../UI';
import { DaylightNotice } from '../Weather/DaylightNotice';

export interface RouteCardProps {
  route: Route;
  selected: boolean;
  onSelect: () => void;
  onStart: () => void;
}

export function RouteCard({ route, selected, onSelect, onStart }: RouteCardProps): JSX.Element {
  // Un raccordo di tre chilometri non e' "a piedi": si pedala, e la scheda
  // deve dirlo, altrimenti il tempo mostrato sembra sbagliato.
  const collegamento = connectorSummary(route);

  return (
    <div
      className={`route-card${selected ? ' route-card--selected' : ''}`}
      role="group"
      aria-label={`${route.profileLabel}: ${formatDuration(route.durationSeconds)}, ${formatDistance(route.distanceMeters)}`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="route-card__select"
        aria-pressed={selected}
      >
        <div className="route-card__head">
          <Icon name={iconOr(route.profileIcon, 'route')} />
          <span className="route-card__profile">{route.profileLabel}</span>
          <span className="route-card__time">{formatDuration(route.durationSeconds)}</span>
        </div>

        {/*
          Il criterio con cui questo percorso e' stato scelto. Sta subito sotto
          il nome del profilo perche' e' li' che serve: le etichette da sole non
          dicono in cosa un percorso sia "piu' veloce" o "piu' tranquillo".
        */}
        <p className="route-card__why">{routeRationale(route)}</p>

        <div className="route-card__meta">
          <span>{formatDistance(route.distanceMeters)}</span>
          <EstimateChip />
          {collegamento ? (
            <>
              <span
                className="chip"
                title={
                  route.direct
                    ? route.walkingRouted
                      ? 'Percorso diretto fuori dalla rete, calcolato sulle strade'
                      : 'Percorso diretto fuori dalla rete, indicato in linea d’aria'
                    : route.walkingRouted
                      ? 'Raccordo fra i punti scelti e la rete coperta dai dati, calcolato sulle strade'
                      : 'Raccordo fra i punti scelti e la rete coperta dai dati, indicato in linea d’aria'
                }
              >
                <Icon name={collegamento.icon} size={16} /> {formatDistance(collegamento.meters)} {collegamento.label}
              </span>
            </>
          ) : null}
        </div>

        {route.linesUsed.length > 0 ? (
          <div className="route-card__lines">
            {route.linesUsed.map((id, index) => (
              <span key={`${id}-${index}`} className="route-card__leg">
                {index > 0 ? (
                  <Icon name="chevron-right" size={16} />
                ) : null}
                <LineBadge id={id} size="sm" />
              </span>
            ))}
          </div>
        ) : (
          <p className="route-card__note">
            {route.direct
              ? 'Nessun tratto sulla rete del progetto: qui la Bicipolitana non arriva.'
              : 'Percorso su viabilità ordinaria, senza tratti di Bicipolitana.'}
          </p>
        )}

        <div className="route-card__share">
          <div className="bar">
            <div
              className="bar__fill"
              style={{ transform: `scaleX(${route.bicipolitanaPercentage / 100})` }}
              role="presentation"
            />
          </div>
          <span>
            {route.bicipolitanaPercentage}% Bicipolitana
          </span>
        </div>

        {route.warnings.length > 0 ? (
          <p className="route-card__warning">
            <Icon name="warning" size={18} /> {route.warnings[0].message}
            {route.warnings.length > 1 ? ` (+${route.warnings.length - 1})` : ''}
          </p>
        ) : null}

        {/*
          Se si arriva dopo il tramonto va detto qui, accanto al tempo che lo
          determina, non in un angolo della mappa: e' un elemento con cui si
          sceglie il percorso, non una curiosita' meteorologica.
        */}
        <DaylightNotice route={route} />
      </button>

      {selected ? (
        <button type="button" className="btn btn--primary btn--block route-card__start" onClick={onStart}>
          Avvia navigazione
        </button>
      ) : null}
    </div>
  );
}
