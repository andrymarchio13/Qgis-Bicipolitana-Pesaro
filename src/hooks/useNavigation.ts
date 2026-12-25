/**
 * Navigazione passo per passo.
 *
 * Le decisioni stanno in `services/guidance/tracker`: qui si passa ogni punto
 * GPS, si avvia il ricalcolo quando serve e si espone lo stato alla schermata.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import {
  advance,
  afterReroute,
  displayedCourse,
  displayedPosition,
  INITIAL_TRACKING,
  isMoving,
  needsReroute,
  turnBackPenalty,
  type Tracking,
} from '../services/guidance/tracker';
import type { Departure } from '../services/routing/departure';
import type { TripStats } from '../services/tripSummary';
import type { LngLat, NavigationState, Route, RouteInstruction } from '../types';
import type { UserPosition } from './useLocation';

/** Ogni quanto si controlla se ricalcolare: il GPS da fermi puo' tacere. */
const REROUTE_CHECK_MS = 250;
/** Una manovra e' passata quando la si e' superata di questi metri. */
const PASSED_MARGIN_METERS = 5;

export interface UseNavigationOptions {
  route: Route | null;
  position: UserPosition | null;
  active: boolean;
  /**
   * Ricalcolo dal punto in cui ci si trova, tenendo conto del verso di marcia
   * se lo si conosce. Restituisce il nuovo percorso, o null se non riesce.
   */
  onReroute?: (departure?: Departure) => Promise<Route | null> | Route | null;
}

export interface UseNavigationResult extends NavigationState {
  currentInstruction: RouteInstruction | null;
  nextInstruction: RouteInstruction | null;
  /** true finche' la posizione non e' agganciata al percorso appena ricalcolato. */
  settling: boolean;
  /** Distanza dalla manovra corrente, in metri. */
  distanceToManeuver: number;
  /** true se si procede contromano rispetto al percorso. */
  wrongWay: boolean;
  /** true se si e' fuori percorso e l'ultimo ricalcolo non ha trovato strada. */
  lost: boolean;
  /** Dove disegnare chi pedala: sul percorso solo quando ci si e' davvero. */
  displayPosition: LngLat | null;
  /** Direzione di marcia in gradi, o null se ancora sconosciuta. */
  courseDegrees: number | null;
  /** Il viaggio misurato fin qui, per il riepilogo dell'arrivo. */
  trip: TripStats;
}

function stepAt(route: Route | null, traveledMeters: number): number {
  if (!route) return 0;
  const passed = route.instructions.filter(
    (instruction) => instruction.offsetMeters <= traveledMeters + PASSED_MARGIN_METERS,
  );
  return Math.max(0, passed.length - 1);
}

/** Tempo dalla partenza, soste comprese. All'arrivo il cronometro si ferma. */
function useStopwatch(active: boolean, stopped: boolean): Pick<TripStats, 'startedAt' | 'elapsedSeconds'> {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!active) return;
    setStartedAt(Date.now());
    setElapsedSeconds(0);
  }, [active]);

  useEffect(() => {
    if (!active || startedAt === null) return;
    const read = (): void => setElapsedSeconds((Date.now() - startedAt) / 1000);
    read();
    if (stopped) return;
    const timer = window.setInterval(read, 1000);
    return () => window.clearInterval(timer);
  }, [active, stopped, startedAt]);

  return { startedAt, elapsedSeconds };
}

export function useNavigation({
  route,
  position,
  active,
  onReroute,
}: UseNavigationOptions): UseNavigationResult {
  const [tracking, setTracking] = useState<Tracking>(INITIAL_TRACKING);
  const [isRerouting, setRerouting] = useState(false);
  const [hasFailed, setFailed] = useState(false);

  // La funzione di ricalcolo puo' cambiare identita': tenerla da parte evita
  // di riavviare il controllo a ogni render.
  const reroute = useRef(onReroute);
  useEffect(() => {
    reroute.current = onReroute;
  }, [onReroute]);

  useEffect(() => {
    if (!active) {
      setTracking(INITIAL_TRACKING);
      setFailed(false);
      return;
    }
    if (!route || !position) return;
    setTracking((previous) => advance(previous, route, position, Date.now()));
  }, [active, route, position]);

  useEffect(() => {
    if (!active || isRerouting) return;
    const check = (): void => {
      const now = Date.now();
      if (!reroute.current || !needsReroute(tracking, now)) return;
      const next = afterReroute(tracking, now);
      const last = tracking.lastPosition;
      const departure =
        last && last.heading !== null && isMoving(last)
          ? { heading: last.heading, turnBackPenaltySeconds: turnBackPenalty(next) }
          : undefined;

      setTracking(next);
      setRerouting(true);
      Promise.resolve()
        .then(() => reroute.current?.(departure) ?? null)
        .then((found) => setFailed(found === null))
        .catch(() => setFailed(true))
        .finally(() => setRerouting(false));
    };
    const timer = window.setInterval(check, REROUTE_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [active, isRerouting, tracking]);

  // Subito dopo un ricalcolo lo stato descrive ancora il percorso di prima.
  const isCurrent = route !== null && tracking.routeId === route.id;
  const traveledMeters = isCurrent ? (tracking.match?.offsetMeters ?? 0) : 0;
  const totalMeters = route?.distanceMeters ?? 0;
  const remainingMeters = Math.max(0, totalMeters - traveledMeters);

  const stepIndex = stepAt(route, traveledMeters);
  const nextInstruction = route?.instructions[stepIndex + 1] ?? null;
  const isOffRoute = active && isCurrent && tracking.isOffRoute;
  const hasArrived = active && tracking.hasArrived;

  const stopwatch = useStopwatch(active, hasArrived);
  const { hasRerouted, riddenMeters, furthestMeters, topSpeed } = tracking;
  const trip = useMemo<TripStats>(
    () => ({
      startedAt: stopwatch.startedAt,
      elapsedSeconds: stopwatch.elapsedSeconds,
      traveledMeters: hasRerouted ? riddenMeters : furthestMeters,
      maxSpeedKmh: topSpeed === null ? null : topSpeed * 3.6,
      hasRerouted,
    }),
    [stopwatch.startedAt, stopwatch.elapsedSeconds, hasRerouted, riddenMeters, furthestMeters, topSpeed],
  );

  return {
    active,
    route,
    stepIndex,
    traveledMeters,
    remainingMeters,
    remainingSeconds:
      route && totalMeters > 0 ? (remainingMeters / totalMeters) * route.durationSeconds : 0,
    offRouteMeters: isCurrent ? (tracking.match?.distanceMeters ?? 0) : 0,
    offRoute: isOffRoute,
    rerouting: isRerouting,
    arrived: hasArrived,
    currentInstruction: route?.instructions[stepIndex] ?? null,
    nextInstruction,
    distanceToManeuver: nextInstruction
      ? Math.max(0, nextInstruction.offsetMeters - traveledMeters)
      : remainingMeters,
    settling: active && tracking.routeId !== null && !isCurrent,
    wrongWay: active && isCurrent && tracking.isWrongWay,
    lost: isOffRoute && hasFailed,
    displayPosition: position && isCurrent ? displayedPosition(tracking, position) : null,
    courseDegrees: isCurrent
      ? displayedCourse(tracking, position)
      : (position?.heading ?? null),
    trip,
  };
}
