/** Servizi, ostacoli e punti di svago, con ordinamento per distanza. */
import { useMemo, useState } from 'react';

import { PoiIcon, poiTitle } from '../components/Poi/PoiCards';
import { PoiFacts } from '../components/Poi/PoiFacts';
import { Icon, Notice, Spinner } from '../components/UI';
import { useLocation } from '../hooks/useLocation';
import { useAppStore } from '../store/useAppStore';
import type { Poi, PoiKind } from '../types';
import { formatDistance, haversine } from '../utils/geo';

const TABS: { key: PoiKind; label: string }[] = [
  { key: 'servizio', label: 'Servizi' },
  { key: 'ostacolo', label: 'Ostacoli' },
  { key: 'svago', label: 'Svago' },
];

const byTitle = (a: Poi, b: Poi): number => {
  // Chi ha un nome proprio viene prima: e' cio' che si riconosce.
  if (Boolean(a.name) !== Boolean(b.name)) return a.name ? -1 : 1;
  return poiTitle(a).localeCompare(poiTitle(b), 'it');
};

export function ServicesPage({ onNavigateTo }: { onNavigateTo: (poi: Poi) => void }): JSX.Element {
  const data = useAppStore((s) => s.data);
  const phase = useAppStore((s) => s.phase);
  const [tab, setTab] = useState<PoiKind>('servizio');
  const [isNearMe, setNearMe] = useState(false);
  const location = useLocation();

  const groups = useMemo(
    () => ({
      servizio: data?.services ?? [],
      ostacolo: data?.obstacles ?? [],
      svago: data?.leisure ?? [],
    }),
    [data],
  );

  const items = useMemo(() => {
    const source = groups[tab];
    if (!isNearMe || !location.position) return [...source].sort(byTitle);
    const here: [number, number] = [location.position.lng, location.position.lat];
    return source
      .map((poi) => ({ ...poi, distanceMeters: haversine(here, [poi.lng, poi.lat]) }))
      .sort((a, b) => a.distanceMeters - b.distanceMeters);
  }, [groups, tab, isNearMe, location.position]);

  const toggleNearMe = async (): Promise<void> => {
    if (isNearMe) {
      setNearMe(false);
      return;
    }
    if (await location.locate()) setNearMe(true);
  };

  if (!data) {
    return phase === 'error' ? <></> : (
      <div className="panel-section">
        <Spinner label="Carico i servizi…" />
      </div>
    );
  }

  return (
    <>
      <section className="panel-section">
        <h1 className="panel-heading">Servizi lungo la rete</h1>
        <div className="tabs" role="group" aria-label="Tipo di punto">
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className="tab"
              onClick={() => setTab(key)}
              aria-pressed={tab === key}
            >
              {label} <span className="tab__count">{groups[key].length}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`btn btn--block btn--sm ${isNearMe ? 'btn--primary' : 'btn--ghost'}`}
          onClick={() => void toggleNearMe()}
          aria-pressed={isNearMe}
        >
          <Icon name="locate" size={18} />
          {isNearMe ? 'Ordinati per distanza da te' : 'Ordina per distanza da me'}
        </button>
        {location.message ? (
          <div className="stack-gap">
            <Notice variant="warning" icon="satellite">
              {location.message}
            </Notice>
          </div>
        ) : null}
      </section>

      <ul className="plain-list">
        {items.map((poi) => (
          <PoiRow key={poi.id} poi={poi} onNavigate={() => onNavigateTo(poi)} />
        ))}
      </ul>
      {items.length === 0 ? (
        <p className="panel-section muted">Nei dati non ci sono punti di questo tipo.</p>
      ) : null}
    </>
  );
}

function PoiRow({ poi, onNavigate }: { poi: Poi; onNavigate: () => void }): JSX.Element {
  const setFocusPoint = useAppStore((s) => s.setFocusPoint);
  const [isOpen, setOpen] = useState(false);

  const toggle = (): void => {
    if (!isOpen) setFocusPoint([poi.lng, poi.lat]);
    setOpen(!isOpen);
  };

  return (
    <li className="poi-entry">
      <button type="button" className="list-item" onClick={toggle} aria-expanded={isOpen}>
        <PoiIcon poi={poi} />
        <span className="list-item__text">
          <span className="list-item__title">{poiTitle(poi)}</span>
          {poi.name ? <span className="list-item__sub">{poi.categoryLabel}</span> : null}
        </span>
        {poi.distanceMeters !== undefined ? (
          <span className="poi-row__distance">{formatDistance(poi.distanceMeters)}</span>
        ) : null}
        <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={18} />
      </button>
      {isOpen ? (
        <div className="poi-entry__body">
          <PoiFacts poi={poi} />
          <button type="button" className="btn btn--primary btn--block" onClick={onNavigate}>
            Naviga qui
          </button>
        </div>
      ) : null}
    </li>
  );
}
