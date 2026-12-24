/** Dove cade il simbolo di una stazione sulle linee affiancate dello schema. */
import { farthestPair, nearestOnPath, type Point } from './geometry';
import { ROUTES, STATION_LAYOUT } from './layout';
import { STATIONS, isInterchange, type Station } from './network';

export interface StationMark {
  station: Station;
  from: Point;
  to: Point;
  kind: 'interscambio' | 'capolinea' | 'fermata';
}

function markOf(station: Station): StationMark {
  const { at } = STATION_LAYOUT[station.id];
  const points = station.stops.flatMap((stop) =>
    ROUTES.filter((route) => route.line === stop.line && route.part === stop.part).map((route) =>
      nearestOnPath(at, route.points),
    ),
  );
  const [from, to] = farthestPair(points);
  if (isInterchange(station)) return { station, from, to, kind: 'interscambio' };
  const isTerminus = station.stops.some((stop) => stop.terminus);
  return { station, from, to, kind: isTerminus ? 'capolinea' : 'fermata' };
}

export const STATION_MARKS: readonly StationMark[] = STATIONS.map(markOf);
