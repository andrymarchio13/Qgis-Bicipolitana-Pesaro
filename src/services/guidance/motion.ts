/**
 * Direzione di marcia ricavata dal movimento reale.
 *
 * Il GPS la dichiara solo su alcuni telefoni e la perde da fermi. Quando manca
 * si ricava dallo spostamento, misurato su abbastanza metri da non scambiare
 * la deriva del segnale per una svolta.
 */
import { MOVING_SPEED } from '../../config';
import type { LngLat } from '../../types';
import { bearing, haversine } from '../../utils/geo';

/** Quanto si deve essere spostati perche' la direzione voglia dire qualcosa. */
const MIN_BASELINE_METERS = 12;
const MAX_BASELINE_METERS = 40;
/** Con uno spostamento pari all'errore dichiarato la direzione e' ancora incerta. */
const BASELINE_PER_ACCURACY = 1.8;

export interface Fix {
  lng: number;
  lat: number;
  accuracy: number;
  speed: number | null;
  /** Direzione dichiarata dal dispositivo, in gradi, o null. */
  heading: number | null;
  timestamp: number;
}

export interface Motion {
  /** Punto da cui si misura lo spostamento. */
  anchor: LngLat;
  anchoredAt: number;
  heading: number | null;
  /** Velocita' sull'ultimo spostamento misurabile, in m/s, o null. */
  speed: number | null;
}

/** Senza spostamenti misurabili per tutto questo tempo si e' fermi. */
const STILL_MS = 15_000;
/** 90 km/h: oltre e' un salto del GPS. */
const MAX_SPEED = 25;

export function nextMotion(previous: Motion | null, fix: Fix): Motion {
  const here: LngLat = [fix.lng, fix.lat];
  const at = { anchor: here, anchoredAt: fix.timestamp };
  if (fix.heading !== null && (fix.speed === null || fix.speed >= MOVING_SPEED)) {
    return { ...at, heading: fix.heading, speed: fix.speed ?? previous?.speed ?? null };
  }
  if (!previous) return { ...at, heading: null, speed: null };

  const baseline = Math.min(MAX_BASELINE_METERS, Math.max(MIN_BASELINE_METERS, fix.accuracy * BASELINE_PER_ACCURACY));
  const moved = haversine(previous.anchor, here);
  const elapsed = fix.timestamp - previous.anchoredAt;
  if (moved < baseline) return elapsed > STILL_MS ? { ...previous, speed: 0 } : previous;

  const speed = elapsed > 0 ? moved / (elapsed / 1000) : null;
  if (speed !== null && speed > MAX_SPEED) return { ...previous, ...at };
  return { ...at, heading: bearing(previous.anchor, here), speed };
}
