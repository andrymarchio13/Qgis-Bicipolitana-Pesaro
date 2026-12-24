/** Punti di interesse: descrizione in italiano e vicinanza alle linee. */
import { describe, expect, it } from 'vitest';

import { NEAR_LINE_METERS, lineGeometries, poisNearLine } from '../../src/services/nearLine';
import { poiFacts, rawTags } from '../../src/services/poiDetails';
import type { GeoJsonCollection } from '../../src/services/data';
import type { Poi } from '../../src/types';
import { geojson, linesFile } from '../helpers';

const poi = (over: Partial<Poi>): Poi =>
  ({ id: 'p', kind: 'servizio', name: null, lng: 12.9, lat: 43.9, tags: {}, ...over }) as Poi;
const lines = geojson('linee_bicipolitana.geojson') as unknown as GeoJsonCollection;

describe('descrizione dei punti', () => {
  it('traduce solo i valori di cui conosce il significato', () => {
    const facts = poiFacts(poi({ tags: { fee: 'no', access: 'qualcosa_di_nuovo' } }));
    expect(facts).toEqual([{ label: 'Costo', value: 'Gratuito' }]);
  });

  it('compone indirizzo, pagamento e data di verifica', () => {
    const facts = poiFacts(
      poi({
        tags: {
          'addr:street': 'Via Prova',
          'addr:housenumber': '3',
          'payment:cash': 'yes',
          check_date: '2024-05-09',
        },
      }),
    );
    expect(facts.map((fact) => fact.value)).toEqual(['Via Prova, 3', 'Contanti', '09/05/2024']);
  });

  it('scrive la larghezza all’italiana', () => {
    const [fact] = poiFacts(poi({ kind: 'ostacolo', maxWidthMeters: '1.5' }));
    expect(fact).toEqual({ label: 'Larghezza massima', value: '1,5 m' });
  });

  it('lascia consultabili i dati originali senza gli identificativi', () => {
    expect(rawTags(poi({ tags: { osm_id: '1', surface: 'x' } }))).toEqual([['surface', 'x']]);
  });
});

describe('punti lungo una linea', () => {
  it('trova la geometria di ogni linea', () => {
    for (const { id } of linesFile().lines) {
      expect(lineGeometries(lines, id).length, id).toBeGreaterThan(0);
    }
    expect(lineGeometries(lines, 'inesistente')).toEqual([]);
  });

  it('tiene i vicini, dal piu’ vicino, e scarta i lontani', () => {
    const parts = lineGeometries(lines, '1');
    const [lng, lat] = parts[0][0];
    const near = poisNearLine(
      [
        poi({ id: 'lontano', lng: lng + 1, lat }),
        poi({ id: 'vicino', lng, lat: lat + 0.0005 }),
        poi({ id: 'sopra', lng, lat }),
      ],
      parts,
    );
    expect(near.map((p) => p.id)).toEqual(['sopra', 'vicino']);
    expect(near[1].distanceMeters).toBeLessThanOrEqual(NEAR_LINE_METERS);
  });
});
