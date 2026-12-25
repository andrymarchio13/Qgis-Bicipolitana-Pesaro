/**
 * A che punto del percorso ci si trova.
 *
 * Il punto piu' vicino non basta: dove il percorso ripassa accanto a se stesso
 * — un'andata e ritorno, due corsie della stessa ciclabile — sceglierebbe a
 * caso fra due punti lontani chilometri lungo la strada. Qui contano anche la
 * direzione di marcia e il punto raggiunto poco prima.
 */
import type { LngLat, Route } from '../../types';
import { angleDelta, bearing, haversine, pointAtOffset } from '../../utils/geo';

export interface RouteMatch {
  /** Punto del percorso a cui si e' agganciati. */
  point: LngLat;
  /** Distanza dal percorso, in metri. */
  distanceMeters: number;
  /** Metri dall'inizio del percorso. */
  offsetMeters: number;
  /** Direzione del percorso in quel punto, in gradi. */
  bearing: number;
}

export interface MatchHint {
  /** Direzione di marcia, o null da fermi. */
  heading: number | null;
  /** Punto raggiunto con la posizione precedente. */
  previousOffset: number;
  /** Quanto avanti ci si puo' essere spostati nel frattempo, in metri. */
  reachMeters: number;
}

/** Metri di svantaggio per un tratto che va in un'altra direzione. */
const HEADING_PENALTY = 15;
/** Metri di svantaggio per un tratto lontano da quello appena percorso. */
const JUMP_PENALTY = 30;
const BACKWARD_MARGIN = 60;
/** Direzione misurata su un tratto, non sul singolo segmento del disegno. */
const LOOK_AHEAD_METERS = 25;

const METERS_PER_DEGREE = 111_195;

function routeBearing(geometry: LngLat[], offset: number, fallback: number): number {
  const from = pointAtOffset(geometry, offset);
  const to = pointAtOffset(geometry, offset + LOOK_AHEAD_METERS);
  return haversine(from, to) < 1 ? fallback : bearing(from, to);
}

export function matchOnRoute(
  position: LngLat,
  geometry: LngLat[],
  hint: MatchHint,
): RouteMatch | null {
  if (geometry.length < 2) return null;

  // Scala locale: lontano dall'equatore un grado di longitudine e' piu' corto.
  const scale = Math.cos((position[1] * Math.PI) / 180) || 1;
  let travelled = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let best: { point: LngLat; distance: number; offset: number; bearing: number } | null = null;

  for (let i = 1; i < geometry.length; i += 1) {
    const a = geometry[i - 1];
    const b = geometry[i];
    const length = haversine(a, b);
    if (length === 0) continue;

    const dx = (b[0] - a[0]) * scale;
    const dy = b[1] - a[1];
    const px = (position[0] - a[0]) * scale;
    const py = position[1] - a[1];
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)));
    const distance = Math.hypot(px - dx * t, py - dy * t) * METERS_PER_DEGREE;

    // Il confronto completo serve solo ai tratti che possono ancora vincere.
    if (distance < bestScore) {
      const offset = travelled + length * t;
      const direction = bearing(a, b);
      const isOpposite =
        hint.heading !== null && Math.abs(angleDelta(hint.heading, direction)) > 100;
      const isFar =
        offset < hint.previousOffset - BACKWARD_MARGIN ||
        offset > hint.previousOffset + hint.reachMeters;
      const score = distance + (isOpposite ? HEADING_PENALTY : 0) + (isFar ? JUMP_PENALTY : 0);
      if (score < bestScore) {
        bestScore = score;
        const point: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        best = { point, distance, offset, bearing: direction };
      }
    }
    travelled += length;
  }

  if (!best) return null;
  return {
    point: best.point,
    distanceMeters: best.distance,
    offsetMeters: best.offset,
    bearing: routeBearing(geometry, best.offset, best.bearing),
  };
}

/**
 * True se in quel punto il percorso e' solo un collegamento in linea d'aria:
 * nessuno puo' seguirlo alla lettera, quindi scostarsene non e' un errore.
 */
export function isApproximateAt(route: Route, offsetMeters: number): boolean {
  let end = 0;
  for (const segment of route.segments) {
    end += segment.distanceMeters;
    if (offsetMeters <= end + 1) return segment.kind === 'piedi' && segment.routed !== true;
  }
  return false;
}
