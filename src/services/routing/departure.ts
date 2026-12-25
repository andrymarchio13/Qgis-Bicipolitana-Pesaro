/**
 * Ripartire nel verso in cui si sta gia' andando.
 *
 * Un ricalcolo fatto solo sulla distanza risponde quasi sempre «torna
 * indietro»: e' la strada piu' corta, ma chi e' in movimento dovrebbe fermarsi
 * e girare la bicicletta. Qui tornare indietro costa: si propone lo stesso, ma
 * solo quando proseguire allungherebbe troppo.
 */
import { TURN_BACK_RADIUS_METERS } from '../../config';
import type { LngLat } from '../../types';
import { angleDelta, bearing, haversine, pointAtOffset } from '../../utils/geo';
import type { AdjacencyEntry } from './graph';

export interface Departure {
  /** Direzione di marcia, in gradi. */
  heading: number;
  /** Costo, in secondi, di una partenza nel verso opposto. */
  turnBackPenaltySeconds: number;
}

const OPPOSITE_DEGREES = 110;
const SAMPLE_METERS = 15;

function edgeBearing({ edge, reversed }: AdjacencyEntry): number | null {
  const coords = reversed ? [...edge.g].reverse() : edge.g;
  const end = pointAtOffset(coords, SAMPLE_METERS);
  return haversine(coords[0], end) < 0.5 ? null : bearing(coords[0], end);
}

/**
 * Costo aggiuntivo degli archi che riportano indietro vicino alla partenza.
 *
 * Vale in proporzione ai metri, su tutto il raggio e non solo sul primo arco:
 * altrimenti basterebbe avanzare di dieci metri e girarsi su una linea
 * parallela per non pagarlo.
 */
export function turnBackCost(
  nodes: LngLat[],
  origin: LngLat,
  departure: Departure,
): (from: number, entry: AdjacencyEntry) => number {
  return (from, entry) => {
    if (entry.edge.vw === 1) return 0;
    if (haversine(nodes[from], origin) > TURN_BACK_RADIUS_METERS) return 0;
    const direction = edgeBearing(entry);
    if (direction === null) return 0;
    if (Math.abs(angleDelta(departure.heading, direction)) < OPPOSITE_DEGREES) return 0;
    return departure.turnBackPenaltySeconds * Math.min(1, entry.edge.d / TURN_BACK_RADIUS_METERS);
  };
}
