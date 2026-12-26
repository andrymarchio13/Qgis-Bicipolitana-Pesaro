/**
 * Ricerca degli indirizzi sul servizio esterno.
 *
 * Le regole di Nominatim vietano i suggerimenti mentre si scrive e ammettono
 * una richiesta al secondo: qui si controlla che l'app le rispetti.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GEOCODING } from '../../src/config';
import {
  AddressSearch,
  LocalGeocodingProvider,
  NominatimProvider,
  streetIndexFromGraph,
} from '../../src/services/geocoding';
import { GRAFO_DUE_ITINERARI } from '../fixtures/graph';
import { POI_DI_PROVA } from '../fixtures/poi';

const INDIRIZZO = {
  place_id: 7,
  name: '',
  display_name: '12, Via di prova, Pesaro, Italia',
  address: { road: 'Via di prova', house_number: '12' },
  lat: '43.9',
  lon: '12.95',
};

const risposta = (corpo: unknown, ok = true): Response =>
  ({ ok, json: async () => corpo }) as Response;

const nuovaRicerca = (): AddressSearch =>
  new AddressSearch(
    new LocalGeocodingProvider(POI_DI_PROVA, [], streetIndexFromGraph(GRAFO_DUE_ITINERARI.edges)),
    new NominatimProvider(),
  );

describe('ricerca sul servizio esterno', () => {
  const fetchFinto = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('fetch', fetchFinto);
    fetchFinto.mockReset();
    fetchFinto.mockResolvedValue(risposta([INDIRIZZO]));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('non contatta il servizio mentre si scrive', async () => {
    const ricerca = nuovaRicerca();
    for (const testo of ['Off', 'Offi', 'Officina', 'Via Branca 12']) {
      await ricerca.suggest(testo);
    }
    expect(fetchFinto).not.toHaveBeenCalled();
  });

  it('suggerisce subito dai dati del progetto', async () => {
    const [primo] = await nuovaRicerca().suggest('officina');
    expect(primo.source).toBe('locale');
  });

  it('contatta il servizio solo quando la ricerca viene chiesta', async () => {
    const trovati = await nuovaRicerca().search('Via Branca 12');
    expect(fetchFinto).toHaveBeenCalledTimes(1);
    expect(trovati.some((r) => r.source === 'esterno')).toBe(true);
  });

  it('scrive via e numero civico, non il solo numero', async () => {
    const trovati = await nuovaRicerca().search('Via Branca 12');
    expect(trovati.find((r) => r.source === 'esterno')?.label).toBe('Via di prova 12');
  });

  it('se il civico non esiste propone la via, dichiarandolo', async () => {
    fetchFinto.mockResolvedValue(risposta([]));
    const ricerca = nuovaRicerca();
    for (const trovati of [
      await ricerca.suggest('Strada di prova 12/b'),
      await ricerca.search('Strada di prova 12/b'),
    ]) {
      expect(trovati.length).toBeGreaterThan(0);
      expect(trovati[0].sublabel).toMatch(/senza numero civico/);
    }
  });

  it('non ripete una richiesta gia’ fatta', async () => {
    const ricerca = nuovaRicerca();
    await ricerca.search('Via Branca 12');
    await ricerca.search('via branca 12');
    expect(fetchFinto).toHaveBeenCalledTimes(1);
  });

  it('lascia passare almeno un secondo fra due richieste', async () => {
    const ricerca = nuovaRicerca();
    await ricerca.search('Via Branca 12');
    const seconda = ricerca.search('Via Branca 14');

    await vi.advanceTimersByTimeAsync(GEOCODING.minIntervalMs - 50);
    expect(fetchFinto).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(100);
    await seconda;
    expect(fetchFinto).toHaveBeenCalledTimes(2);
  });

  it('non invia una richiesta annullata durante l’attesa', async () => {
    const ricerca = nuovaRicerca();
    await ricerca.search('Via Branca 12');
    const annulla = new AbortController();
    const esito = ricerca.search('Via Branca 14', annulla.signal).catch(() => 'annullata');
    annulla.abort();

    await vi.advanceTimersByTimeAsync(GEOCODING.minIntervalMs * 2);
    expect(await esito).toBe('annullata');
    expect(fetchFinto).toHaveBeenCalledTimes(1);
  });

  it('dichiara il servizio non disponibile e riprova alla richiesta dopo', async () => {
    const ricerca = nuovaRicerca();
    fetchFinto.mockRejectedValueOnce(new Error('rete assente'));
    await expect(ricerca.search('Via Branca 12')).rejects.toThrow();

    const seconda = ricerca.search('Via Branca 12');
    await vi.advanceTimersByTimeAsync(GEOCODING.minIntervalMs);
    // Un guasto non deve restare in memoria come «nessun risultato».
    expect((await seconda).length).toBeGreaterThan(0);
  });

  it('considera un errore anche una risposta negativa del servizio', async () => {
    fetchFinto.mockResolvedValue(risposta(null, false));
    await expect(nuovaRicerca().search('Via Branca 12')).rejects.toThrow();
  });
});
