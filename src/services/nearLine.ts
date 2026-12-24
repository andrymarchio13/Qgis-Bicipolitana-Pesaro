/** Punti di interesse a ridosso di una linea, misurati sulla geometria reale. */
import type { LngLat, Poi } from '../types';
import { projectOnLine } from '../utils/geo';
import type { GeoJsonCollection } from './data';

export const NEAR_LINE_METERS = 150;

/** Tracciati di una linea, uno per tratto. */
export function lineGeometries(lines: GeoJsonCollection, lineId: string): LngLat[][] {
  return lines.features
    .filter((feature) => String(feature.properties.lineId) === lineId)
    .flatMap((feature) => {
      const { type, coordinates } = feature.geometry;
      if (type === 'LineString') return [coordinates as LngLat[]];
      if (type === 'MultiLineString') return coordinates as LngLat[][];
      return [];
    })
    .filter((part) => part.length > 1);
}

/** POI entro la distanza data, dal piu' vicino alla linea. */
export function poisNearLine(
  pois: readonly Poi[],
  geometries: readonly LngLat[][],
  maxMeters: number = NEAR_LINE_METERS,
): Poi[] {
  return pois
    .map((poi) => ({
      ...poi,
      distanceMeters: Math.min(
        ...geometries.map((part) => projectOnLine([poi.lng, poi.lat], part).distanceMeters),
      ),
    }))
    .filter((poi) => poi.distanceMeters <= maxMeters)
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}
