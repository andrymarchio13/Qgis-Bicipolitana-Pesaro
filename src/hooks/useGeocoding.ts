/**
 * Ricerca dei luoghi.
 *
 * Mentre si scrive i suggerimenti vengono solo dai dati del progetto; il
 * servizio esterno parte con `searchAll`, cioe' quando la ricerca viene chiesta.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { GEOCODING } from '../config';
import type { GeocodingResult } from '../types';
import { useAppStore } from '../store/useAppStore';

const MIN_SUGGEST_LENGTH = 2;

export interface UseGeocodingResult {
  query: string;
  setQuery: (value: string) => void;
  results: GeocodingResult[];
  loading: boolean;
  error: string | null;
  clear: () => void;
  /** C'e' un testo che non e' ancora stato cercato fra tutti gli indirizzi. */
  canSearchAll: boolean;
  searchAll: () => void;
}

export function useGeocoding(): UseGeocodingResult {
  const geocoder = useAppStore((s) => s.geocoder);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodingResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const trimmed = query.trim();

  const clear = useCallback(() => {
    setQuery('');
    setResults([]);
    setError(null);
  }, []);

  useEffect(() => {
    // Un testo nuovo annulla la ricerca in corso su quello vecchio.
    controller.current?.abort();
    setSearched(null);
    setLoading(false);
    setError(null);
    if (!geocoder || trimmed.length < MIN_SUGGEST_LENGTH) {
      setResults([]);
      return;
    }

    let current = true;
    const timer = window.setTimeout(() => {
      void geocoder.suggest(trimmed).then((found) => {
        if (current) setResults(found);
      });
    }, GEOCODING.debounceMs);
    return () => {
      current = false;
      window.clearTimeout(timer);
      controller.current?.abort();
    };
  }, [trimmed, geocoder]);

  const canSearchAll =
    geocoder !== null &&
    GEOCODING.url !== '' &&
    trimmed.length >= GEOCODING.minQueryLength &&
    searched !== trimmed;

  const searchAll = useCallback(() => {
    if (!geocoder) return;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setSearched(trimmed);
    setLoading(true);
    setError(null);
    geocoder
      .search(trimmed, request.signal)
      .then((found) => {
        if (request.signal.aborted) return;
        setResults(found);
        setLoading(false);
        if (found.length === 0) {
          setError('Nessun indirizzo trovato nell’area di Pesaro. Controlla come è scritto.');
        }
      })
      .catch(() => {
        if (request.signal.aborted) return;
        // I suggerimenti gia' a schermo restano, e si puo' riprovare.
        setSearched(null);
        setLoading(false);
        setError('La ricerca degli indirizzi non risponde. Riprova, o scegli il punto sulla mappa.');
      });
  }, [geocoder, trimmed]);

  return { query, setQuery, results, loading, error, clear, canSearchAll, searchAll };
}
