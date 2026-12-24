/** Punti toccati sulla mappa: uno solo, o un gruppo troppo fitto per separarsi. */
import { poiIcon } from '../../config/poi';
import type { Poi } from '../../types';
import { Icon } from '../UI';
import { PoiFacts } from './PoiFacts';

export const poiTitle = (poi: Poi): string => poi.name ?? poi.categoryLabel;

export function PoiIcon({ poi }: { poi: Poi }): JSX.Element {
  return (
    <span className={`poi-icon poi-icon--${poi.kind}`}>
      <Icon name={poiIcon(poi.category)} />
    </span>
  );
}

interface ClusterListProps {
  pois: Poi[];
  onClose: () => void;
  onSelect: (poi: Poi) => void;
}

export function ClusterList({ pois, onClose, onSelect }: ClusterListProps): JSX.Element {
  return (
    <section className="panel-section panel-section--focus">
      <div className="panel-head">
        <h2>{pois.length} punti in questa zona</h2>
        <button type="button" className="icon-btn icon-btn--plain" onClick={onClose} aria-label="Chiudi l’elenco">
          <Icon name="x" />
        </button>
      </div>
      <ul className="plain-list">
        {pois.map((poi) => (
          <li key={poi.id}>
            <button type="button" className="list-item" onClick={() => onSelect(poi)}>
              <PoiIcon poi={poi} />
              <span className="list-item__text">
                <span className="list-item__title">{poiTitle(poi)}</span>
                {poi.name ? <span className="list-item__sub">{poi.categoryLabel}</span> : null}
              </span>
              <Icon name="chevron-right" size={18} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface PoiDetailProps {
  poi: Poi;
  onClose: () => void;
  onNavigate: () => void;
}

export function PoiDetail({ poi, onClose, onNavigate }: PoiDetailProps): JSX.Element {
  return (
    <section className="panel-section panel-section--focus">
      <div className="panel-head">
        <PoiIcon poi={poi} />
        <div>
          <h2>{poiTitle(poi)}</h2>
          {poi.name ? <p className="muted">{poi.categoryLabel}</p> : null}
        </div>
        <button type="button" className="icon-btn icon-btn--plain" onClick={onClose} aria-label="Chiudi">
          <Icon name="x" />
        </button>
      </div>
      <PoiFacts poi={poi} />
      <button type="button" className="btn btn--primary btn--block" onClick={onNavigate}>
        Naviga qui
      </button>
    </section>
  );
}
