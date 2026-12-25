/**
 * Un viaggio rifatto secondo per secondo: posizione, stato della guida e
 * ricalcoli si susseguono come sul telefono, ma senza aspettare.
 */
import { nextMotion, type Motion } from '../../src/services/guidance/motion';
import {
  advance,
  afterReroute,
  displayedCourse,
  displayedPosition,
  INITIAL_TRACKING,
  isMoving,
  needsReroute,
  turnBackPenalty,
  type TrackedPosition,
  type Tracking,
} from '../../src/services/guidance/tracker';
import type { BicipolitanaRouter } from '../../src/services/routing/router';
import type { GraphEdge, LngLat, Route, RoutingGraph } from '../../src/types';
import { bearing, haversine, lineLength, pointAtOffset } from '../../src/utils/geo';

export interface Trip {
  router: BicipolitanaRouter;
  route: Route;
  destination: LngLat;
  /** La strada fatta davvero, che puo' non essere quella indicata. */
  path: LngLat[];
  /** Metri al secondo. */
  speed: number;
  /** Errore del GPS, in metri. */
  noise?: number;
  accuracy?: number;
  /** false per i telefoni che non dichiarano direzione e velocita'. */
  hasCompass?: boolean;
}

export interface Moment {
  second: number;
  truth: LngLat;
  trueCourse: number;
  shown: LngLat;
  course: number | null;
  state: Tracking;
  route: Route;
  isNewRoute: boolean;
}

/** Rumore ripetibile: lo stesso viaggio da' sempre lo stesso risultato. */
function noiseSource(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value / 2147483647) * 2 - 1;
  };
}

function shift([lng, lat]: LngLat, east: number, north: number): LngLat {
  return [lng + east / (111_195 * Math.cos((lat * Math.PI) / 180)), lat + north / 111_195];
}

export function ride(trip: Trip): Moment[] {
  const { router, destination, path, speed, noise = 0, accuracy = 8, hasCompass = true } = trip;
  const random = noiseSource(7);
  const length = lineLength(path);
  const moments: Moment[] = [];
  let route = trip.route;
  let state = INITIAL_TRACKING;
  let motion: Motion | null = null;
  let reroutes = 0;

  for (let second = 0; second * speed <= length; second += 1) {
    const now = 1_000_000 + second * 1000;
    const truth = pointAtOffset(path, second * speed);
    const trueCourse = bearing(truth, pointAtOffset(path, second * speed + 5));
    const [lng, lat] = shift(truth, random() * noise, random() * noise);
    motion = nextMotion(motion, {
      lng,
      lat,
      accuracy,
      heading: hasCompass && speed > 0 ? trueCourse : null,
      speed: hasCompass ? speed : null,
      timestamp: now,
    });
    const position: TrackedPosition = {
      lng, lat, accuracy, heading: motion.heading, speed: hasCompass ? speed : motion.speed, timestamp: now,
    };

    state = advance(state, route, position, now);
    let isNewRoute = false;
    if (needsReroute(state, now)) {
      state = afterReroute(state, now);
      const departure =
        position.heading !== null && isMoving(position)
          ? { heading: position.heading, turnBackPenaltySeconds: turnBackPenalty(state) }
          : undefined;
      const next = router.reroute([lng, lat], destination, route.profile, null, departure);
      if (next) {
        reroutes += 1;
        route = { ...next, id: `${next.id}@${reroutes}` };
        state = advance(state, route, position, now);
        isNewRoute = true;
      }
    }
    moments.push({
      second, truth, trueCourse, route, isNewRoute, state,
      shown: displayedPosition(state, position),
      course: displayedCourse(state, position),
    });
  }
  return moments;
}

export const metersApart = (moment: Moment): number => haversine(moment.truth, moment.shown);

/**
 * Il tracciato di una strada vera, sugli archi del grafo con quei nomi. Rotatorie
 * e raccordi non hanno nome: si attraversano, ma solo dove serve.
 */
export function roadThrough(data: RoutingGraph, names: string[], from: LngLat, to: LngLat): LngLat[] {
  const isNamed = (edge: GraphEdge): boolean => names.includes(edge.n ?? '');
  const edges = data.edges.filter((edge) => edge.k === 1);
  const nodes = [...new Set(edges.filter(isNamed).flatMap((edge) => [edge.a, edge.b]))];
  const nearest = (point: LngLat): number =>
    nodes.reduce((best, node) =>
      haversine(data.nodes[node], point) < haversine(data.nodes[best], point) ? node : best,
    );
  const [start, end] = [nearest(from), nearest(to)];
  const reached = new Map<number, { meters: number; path: LngLat[] }>([
    [start, { meters: 0, path: [data.nodes[start]] }],
  ]);
  const queue = [start];
  while (queue.length > 0) {
    queue.sort((a, b) => (reached.get(a)?.meters ?? 0) - (reached.get(b)?.meters ?? 0));
    const node = queue.shift() as number;
    const current = reached.get(node);
    if (!current || node === end) break;
    for (const edge of edges) {
      if (edge.a !== node && edge.b !== node) continue;
      const next = edge.a === node ? edge.b : edge.a;
      const meters = current.meters + edge.d * (isNamed(edge) ? 1 : 8);
      if (meters >= (reached.get(next)?.meters ?? Number.POSITIVE_INFINITY)) continue;
      const coords = edge.a === node ? edge.g : [...edge.g].reverse();
      reached.set(next, { meters, path: [...current.path, ...coords.slice(1)] });
      queue.push(next);
    }
  }
  const found = reached.get(end);
  if (!found || found.path.length < 2) throw new Error('Le vie indicate non sono collegate');
  return found.path;
}
