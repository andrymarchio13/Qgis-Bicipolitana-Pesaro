/** Il percorso diviso in cio' che resta da fare e cio' che si e' gia' fatto. */
import type { LngLat, Route } from '../../types';
import { lineLength, sliceLine } from '../../utils/geo';

export interface RouteFeatures {
  ahead: GeoJSON.FeatureCollection;
  done: GeoJSON.FeatureCollection;
}

const line = (
  coordinates: LngLat[],
  properties: GeoJSON.GeoJsonProperties,
): GeoJSON.Feature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'LineString', coordinates },
});

export function routeFeatures(route: Route | null, traveledMeters = 0): RouteFeatures {
  const ahead: GeoJSON.Feature[] = [];
  const done: GeoJSON.Feature[] = [];
  let start = 0;

  for (const [index, segment] of (route?.segments ?? []).entries()) {
    const length = lineLength(segment.coordinates);
    const cut = Math.min(length, Math.max(0, traveledMeters - start));
    start += length;

    if (cut > 0) done.push(line(sliceLine(segment.coordinates, 0, cut), {}));
    if (cut >= length) continue;
    ahead.push(
      line(cut > 0 ? sliceLine(segment.coordinates, cut, length) : segment.coordinates, {
        color: segment.color,
        lineId: segment.lineId,
        mode: segment.kind,
        // Un collegamento fuori rete lungo chilometri si pedala, e la mappa
        // deve dirlo: con il punteggiato del cammino sembrava una camminata.
        transport: segment.transport ?? 'piedi',
        index,
      }),
    );
  }

  return {
    ahead: { type: 'FeatureCollection', features: ahead },
    done: { type: 'FeatureCollection', features: done },
  };
}
