/**
 * Geocoding.
 *
 * L'applicazione non e' legata a un singolo servizio: `GeocodingProvider` e'
 * l'interfaccia, e le implementazioni sono componibili.
 *
 *   - LocalGeocodingProvider: cerca nei dati del progetto (POI, linee, nomi
 *     delle vie presenti nel grafo). Funziona offline e senza chiavi.
 *   - NominatimProvider: per gli indirizzi non presenti nei dati locali.
 *     Limitato all'area di Pesaro, con timeout, cache e intervallo minimo.
 *   - AddressSearch: suggerisce dai dati locali mentre si scrive, e interroga
 *     anche il servizio esterno solo quando la ricerca viene chiesta. Le regole
 *     di Nominatim vietano di usarlo per i suggerimenti:
 *     https://operations.osmfoundation.org/policies/nominatim/
 */
import { GEOCODING, PESARO_BOUNDS } from '../../config';
import type { GeocodingProvider, GeocodingResult, Line, Poi } from '../../types';
import { haversine } from '../../utils/geo';
import { RequestPacer } from '../../utils/requestPacer';

/** Sotto questa distanza due risultati sono lo stesso luogo. */
const SAME_PLACE_METERS = 40;

/** Numero civico in coda: «12», «12/b», «, 12 bis». */
const HOUSE_NUMBER = /[\s,]+\d+(\s*\/?\s*([a-z]|bis|ter))?\s*$/i;

const normalise = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Cache LRU minimale, per non ripetere la stessa richiesta di rete. */
class QueryCache<T> {
  private readonly map = new Map<string, T>();

  constructor(private readonly maxSize: number) {}

  get(key: string): T | undefined {
    const value = this.map.get(key);
    if (value !== undefined) {
      this.map.delete(key);
      this.map.set(key, value);
    }
    return value;
  }

  set(key: string, value: T): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.maxSize) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
  }
}

// ---------------------------------------------------------------------------
// Provider locale
// ---------------------------------------------------------------------------

interface LocalEntry {
  result: GeocodingResult;
  haystack: string;
}

export class LocalGeocodingProvider implements GeocodingProvider {
  readonly name = 'Dati del progetto';

  readonly attribution = '© OpenStreetMap contributors — dati del progetto GIS';

  private readonly entries: LocalEntry[] = [];

  constructor(pois: Poi[], lines: Line[], streets: Map<string, [number, number]>) {
    for (const poi of pois) {
      const label = poi.name ?? poi.categoryLabel;
      this.entries.push({
        result: {
          id: `poi:${poi.id}`,
          label,
          sublabel: poi.name ? poi.categoryLabel : null,
          lng: poi.lng,
          lat: poi.lat,
          source: 'locale',
          kind: 'poi',
        },
        haystack: normalise(`${label} ${poi.categoryLabel} ${poi.tags['addr:street'] ?? ''}`),
      });
    }

    for (const line of lines) {
      const endpoint = line.endpoints[0]?.start;
      if (!endpoint) continue;
      const label = line.officialName ? `Linea ${line.id} — ${line.officialName}` : line.name;
      this.entries.push({
        result: {
          id: `line:${line.id}`,
          label,
          sublabel: `Linea Bicipolitana · ${line.lengthKm} km`,
          lng: endpoint[0],
          lat: endpoint[1],
          source: 'locale',
          kind: 'linea',
        },
        haystack: normalise(`${label} bicipolitana linea ${line.id}`),
      });
    }

    for (const [street, [lng, lat]] of streets) {
      this.entries.push({
        result: {
          id: `street:${normalise(street)}`,
          label: street,
          sublabel: 'Pesaro',
          lng,
          lat,
          source: 'locale',
          kind: 'indirizzo',
        },
        haystack: normalise(street),
      });
    }
  }

  async search(query: string): Promise<GeocodingResult[]> {
    const needle = normalise(query);
    if (needle.length < 2) return [];
    const words = needle.split(' ');

    const scored = this.entries
      .map((entry) => {
        if (!words.every((w) => entry.haystack.includes(w))) return null;
        // Un riscontro all'inizio del nome vale piu' di uno a meta' stringa.
        const position = entry.haystack.indexOf(words[0]);
        const score = position === 0 ? 0 : 1 + position / 100;
        return { entry, score };
      })
      .filter((x): x is { entry: LocalEntry; score: number } => x !== null)
      .sort((a, b) => a.score - b.score)
      .slice(0, GEOCODING.maxResults)
      .map((x) => x.entry.result);

    return scored;
  }

  async reverseGeocode(lat: number, lng: number): Promise<GeocodingResult | null> {
    let best: { result: GeocodingResult; distance: number } | null = null;
    for (const entry of this.entries) {
      const distance = haversine([lng, lat], [entry.result.lng, entry.result.lat]);
      if (!best || distance < best.distance) best = { result: entry.result, distance };
    }
    if (!best || best.distance > 250) return null;
    return { ...best.result, distanceMeters: Math.round(best.distance) };
  }
}

// ---------------------------------------------------------------------------
// Provider esterno (Nominatim / compatibile)
// ---------------------------------------------------------------------------

interface NominatimItem {
  place_id?: number | string;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  type?: string;
  address?: Record<string, string>;
}

/** Il servizio esterno non risponde: diverso da «nessun risultato». */
export class GeocodingUnavailableError extends Error {
  constructor(options?: ErrorOptions) {
    super('Servizio di ricerca degli indirizzi non raggiungibile.', options);
    this.name = 'GeocodingUnavailableError';
  }
}

/** «Via Branca 12» quando c'e' il civico: da solo il servizio dice «12». */
function describeItem(item: NominatimItem): Pick<GeocodingResult, 'label' | 'sublabel'> {
  const parts = (item.display_name ?? '').split(',').map((part) => part.trim());
  const { road, house_number: number } = item.address ?? {};
  const isHouse = Boolean(road && number) && !item.name;
  return {
    label: isHouse ? `${road} ${number}` : item.name || parts[0] || 'Risultato',
    sublabel: (isHouse ? parts.slice(2, 4) : parts.slice(1, 3)).join(', ') || null,
  };
}

export class NominatimProvider implements GeocodingProvider {
  readonly name = 'Nominatim';

  private readonly pacer = new RequestPacer(GEOCODING.minIntervalMs);

  readonly attribution = '© OpenStreetMap contributors';

  private readonly cache = new QueryCache<GeocodingResult[]>(GEOCODING.cacheSize);

  async search(query: string, signal?: AbortSignal): Promise<GeocodingResult[]> {
    if (!GEOCODING.url || query.trim().length < GEOCODING.minQueryLength) return [];
    const key = normalise(query);
    const cached = this.cache.get(key);
    if (cached) return cached;

    const [[minLng, minLat], [maxLng, maxLat]] = PESARO_BOUNDS;
    const url = new URL(GEOCODING.url);
    url.searchParams.set('q', query);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', String(GEOCODING.maxResults));
    url.searchParams.set('addressdetails', '1');
    // La ricerca e' vincolata all'area coperta dai dati del progetto.
    url.searchParams.set('viewbox', `${minLng},${maxLat},${maxLng},${minLat}`);
    url.searchParams.set('bounded', '1');
    url.searchParams.set('accept-language', 'it');
    if (GEOCODING.apiKey) url.searchParams.set('key', GEOCODING.apiKey);

    const items = await this.request<NominatimItem[]>(url, signal);
    const results = items
      .filter((item) => item.lat && item.lon)
      .map<GeocodingResult>((item, i) => ({
        id: `ext:${item.place_id ?? i}`,
        ...describeItem(item),
        lng: Number(item.lon),
        lat: Number(item.lat),
        source: 'esterno',
        kind: 'indirizzo',
      }));

    this.cache.set(key, results);
    return results;
  }

  async reverseGeocode(
    lat: number,
    lng: number,
    signal?: AbortSignal,
  ): Promise<GeocodingResult | null> {
    if (!GEOCODING.reverseUrl) return null;
    const url = new URL(GEOCODING.reverseUrl);
    url.searchParams.set('lat', String(lat));
    url.searchParams.set('lon', String(lng));
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('accept-language', 'it');
    if (GEOCODING.apiKey) url.searchParams.set('key', GEOCODING.apiKey);

    const item = await this.request<NominatimItem>(url, signal);
    if (!item.display_name) return null;
    const parts = item.display_name.split(',').map((s) => s.trim());
    return {
      id: `ext:${item.place_id ?? 'reverse'}`,
      label: parts.slice(0, 2).join(', '),
      sublabel: parts.slice(2, 4).join(', ') || null,
      lng,
      lat,
      source: 'esterno',
      kind: 'indirizzo',
    };
  }

  private async request<T>(url: URL, signal?: AbortSignal): Promise<T> {
    await this.pacer.takeTurn(signal);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), GEOCODING.timeoutMs);
    const onAbort = (): void => controller.abort();
    signal?.addEventListener('abort', onAbort);
    try {
      const response = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`Risposta ${response.status}`);
      return (await response.json()) as T;
    } catch (cause) {
      // Rete assente, timeout, risposta negativa o richiesta annullata.
      throw new GeocodingUnavailableError({ cause });
    } finally {
      window.clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
    }
  }
}

// ---------------------------------------------------------------------------
// Composizione
// ---------------------------------------------------------------------------

/** Unisce due elenchi: lo stesso luogo puo' arrivare da entrambe le fonti. */
function mergeResults(local: GeocodingResult[], external: GeocodingResult[]): GeocodingResult[] {
  return [...local, ...external]
    .reduce<GeocodingResult[]>((kept, result) => {
      const known = kept.some(
        (other) =>
          normalise(other.label) === normalise(result.label) ||
          haversine([other.lng, other.lat], [result.lng, result.lat]) < SAME_PLACE_METERS,
      );
      return known ? kept : [...kept, result];
    }, [])
    .slice(0, GEOCODING.maxResults);
}

export class AddressSearch {
  constructor(
    private readonly local: GeocodingProvider,
    private readonly external: GeocodingProvider,
  ) {}

  /** Suggerimenti mentre si scrive: solo dai dati del progetto. */
  async suggest(query: string): Promise<GeocodingResult[]> {
    const local = await this.local.search(query);
    return local.length > 0 ? mergeResults(local, []) : this.streetOnly(query);
  }

  /**
   * Ricerca completa, da chiamare solo su richiesta esplicita.
   * Fallisce con `GeocodingUnavailableError` se il servizio non risponde.
   */
  async search(query: string, signal?: AbortSignal): Promise<GeocodingResult[]> {
    const [local, external] = await Promise.all([
      this.local.search(query),
      this.external.search(query, signal),
    ]);
    const found = mergeResults(local, external);
    return found.length > 0 ? found : this.streetOnly(query);
  }

  /** Il progetto non conosce i civici: propone la via, e lo dichiara. */
  private async streetOnly(query: string): Promise<GeocodingResult[]> {
    const street = query.replace(HOUSE_NUMBER, '');
    if (street === query) return [];
    const found = await this.local.search(street);
    return mergeResults(
      found
        .filter((result) => result.kind === 'indirizzo')
        .map((result) => ({ ...result, sublabel: 'Solo la via, senza numero civico' })),
      [],
    );
  }
}

/** Estrae dal grafo un indice dei nomi di via, con un punto rappresentativo. */
export function streetIndexFromGraph(
  edges: { n?: string; g: [number, number][] }[],
): Map<string, [number, number]> {
  const accumulator = new Map<string, { lng: number; lat: number; count: number }>();
  for (const edge of edges) {
    if (!edge.n || edge.g.length === 0) continue;
    const middle = edge.g[Math.floor(edge.g.length / 2)];
    const current = accumulator.get(edge.n);
    if (current) {
      current.lng += middle[0];
      current.lat += middle[1];
      current.count += 1;
    } else {
      accumulator.set(edge.n, { lng: middle[0], lat: middle[1], count: 1 });
    }
  }
  const index = new Map<string, [number, number]>();
  for (const [name, value] of accumulator) {
    index.set(name, [value.lng / value.count, value.lat / value.count]);
  }
  return index;
}
