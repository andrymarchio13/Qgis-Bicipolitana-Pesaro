/**
 * Campo di ricerca di origine o destinazione.
 *
 * Le modalità previste sono tutte disponibili: digitazione con suggerimenti,
 * posizione GPS, scelta di un punto sulla mappa, POI e linee Bicipolitana.
 * I suggerimenti vengono dai dati del progetto; gli altri indirizzi si cercano
 * con Invio o con il pulsante in fondo all'elenco.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useGeocoding } from '../../hooks/useGeocoding';
import type { GeocodingResult, Location } from '../../types';
import { formatDistance } from '../../utils/geo';
import type { IconName } from '../../config/icons';
import { Icon, Spinner } from '../UI';

export interface SearchFieldProps {
  role: 'origin' | 'destination';
  label: string;
  placeholder: string;
  value: Location | null;
  onChange: (location: Location | null) => void;
  onUseCurrentPosition?: () => void;
  onPickOnMap?: () => void;
  picking?: boolean;
  locating?: boolean;
  /**
   * Chiamata quando il campo si apre o si chiude. Su schermo stretto serve a
   * far salire il foglio: altrimenti l'elenco dei suggerimenti resterebbe
   * fuori dallo schermo.
   */
  onOpenChange?: (open: boolean) => void;
}

const KIND_ICON: Record<GeocodingResult['kind'], IconName> = {
  poi: 'place',
  linea: 'route',
  indirizzo: 'house',
  luogo: 'map',
};

const resultCount = (count: number): string =>
  count === 1 ? '1 risultato' : `${count} risultati`;

export function SearchField({
  role,
  label,
  placeholder,
  value,
  onChange,
  onUseCurrentPosition,
  onPickOnMap,
  picking = false,
  locating = false,
  onOpenChange,
}: SearchFieldProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const { query, setQuery, results, loading, error, clear, canSearchAll, searchAll } = useGeocoding();

  const changeOpen = useCallback(
    (next: boolean): void => {
      setOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );
  const wrapper = useRef<HTMLDivElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    if (!open) return;
    const onDocumentClick = (event: MouseEvent): void => {
      if (!wrapper.current?.contains(event.target as Node)) changeOpen(false);
    };
    document.addEventListener('mousedown', onDocumentClick);
    return () => document.removeEventListener('mousedown', onDocumentClick);
  }, [open, changeOpen]);

  const select = (result: GeocodingResult): void => {
    onChange({
      lng: result.lng,
      lat: result.lat,
      label: result.label,
      source: result.kind === 'linea' ? 'line' : result.kind === 'poi' ? 'poi' : 'geocoder',
    });
    clear();
    changeOpen(false);
    setActiveIndex(-1);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter' && activeIndex >= 0 && results[activeIndex]) {
      event.preventDefault();
      select(results[activeIndex]);
    } else if (event.key === 'Enter' && canSearchAll) {
      event.preventDefault();
      searchAll();
    } else if (event.key === 'Escape') {
      changeOpen(false);
    }
  };

  const listId = `search-results-${role}`;

  return (
    <div ref={wrapper} className="search">
      {open ? (
        <div className="field field--active">
          <span className={`field__dot field__dot--${role}`} aria-hidden="true" />
          <input
            ref={input}
            type="text"
            role="combobox"
            value={query}
            placeholder={placeholder}
            enterKeyHint="search"
            aria-label={label}
            aria-autocomplete="list"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
            autoComplete="off"
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(-1);
            }}
            onKeyDown={onKeyDown}
          />
          {query ? (
            <button
              type="button"
              className="icon-btn icon-btn--plain"
              onClick={() => clear()}
              aria-label="Cancella la ricerca"
            >
              <Icon name="x" size={18} />
            </button>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          className={`field${value ? ' field--filled' : ''}`}
          onClick={() => {
            changeOpen(true);
            window.setTimeout(() => input.current?.focus(), 120);
          }}
        >
          <span className={`field__dot field__dot--${role}`} aria-hidden="true" />
          <span className="field__text">
            <span className="field__label">{label}</span>
            <span className={`field__value${value ? '' : ' field__value--empty'}`}>
              {value?.label ?? placeholder}
            </span>
          </span>
        </button>
      )}

      {!open && value ? (
        <button
          type="button"
          className="field__clear"
          aria-label={`Rimuovi ${label.toLowerCase()}`}
          onClick={() => onChange(null)}
        >
          <Icon name="x" size={18} />
        </button>
      ) : null}

      {open ? (
        <div className="search__results">
          <div className="search__tools">
            {onUseCurrentPosition ? (
              <button
                type="button"
                className="btn btn--subtle btn--sm"
                onClick={() => {
                  onUseCurrentPosition();
                  changeOpen(false);
                }}
                disabled={locating}
              >
                <Icon name="locate" size={18} /> {locating ? 'Cerco la posizione…' : 'La mia posizione'}
              </button>
            ) : null}
            {onPickOnMap ? (
              <button
                type="button"
                className={`btn btn--sm ${picking ? 'btn--primary' : 'btn--ghost'}`}
                onClick={() => {
                  onPickOnMap();
                  changeOpen(false);
                }}
              >
                <Icon name="map" size={18} /> Scegli sulla mappa
              </button>
            ) : null}
          </div>

          {loading ? <Spinner label="Ricerca in corso…" /> : null}

          {!loading && error ? (
            <p className="search__message" role="status">{error}</p>
          ) : null}

          <p className="sr-only" role="status">
            {results.length > 0 ? resultCount(results.length) : ''}
          </p>

          <div id={listId} role="listbox" aria-label={`Risultati per ${label}`}>
            {results.map((result, index) => (
              <button
                key={result.id}
                id={`${listId}-${index}`}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                className={`list-item${index === activeIndex ? ' is-active' : ''}`}
                onClick={() => select(result)}
              >
                <Icon name={KIND_ICON[result.kind]} />
                <span className="list-item__text">
                  <span className="list-item__title">{result.label}</span>
                  <span className="list-item__sub">
                    {result.sublabel ?? (result.source === 'locale' ? 'Dati del progetto' : 'Pesaro')}
                    {result.distanceMeters !== undefined
                      ? `, a ${formatDistance(result.distanceMeters)}`
                      : ''}
                  </span>
                </span>
              </button>
            ))}
          </div>

          {canSearchAll && !loading ? (
            <button type="button" className="list-item search__all" onClick={searchAll}>
              <Icon name="search" />
              <span className="list-item__text">
                <span className="list-item__title">Cerca «{query.trim()}» fra tutti gli indirizzi</span>
                <span className="list-item__sub">Anche con il numero civico</span>
              </span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
