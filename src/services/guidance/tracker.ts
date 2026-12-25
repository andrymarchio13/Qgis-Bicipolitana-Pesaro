/**
 * Stato della guida, un punto GPS dopo l'altro.
 *
 * E' una funzione pura — stato e posizione in ingresso, nuovo stato in uscita —
 * perche' qui stanno le decisioni che si vedono guidando: se si e' ancora sul
 * percorso, se si va nel verso giusto, quando conviene ricalcolare. Cosi' un
 * tragitto intero si puo' rifare nei test, senza telefono e senza aspettare.
 */
import {
  APART_METERS,
  APART_MS,
  APART_REROUTE_METERS,
  APPROXIMATE_MAX_METERS,
  ARRIVAL_THRESHOLD_METERS,
  GPS_MAX_ACCEPTABLE_ACCURACY_METERS,
  MOVING_SPEED,
  REROUTE_COOLDOWN_MS,
  REROUTE_DEBOUNCE_MS,
  REROUTE_DISTANCE_THRESHOLD,
  SNAP_TO_ROUTE_METERS,
  TURN_BACK_PENALTY_MAX_SECONDS,
  TURN_BACK_PENALTY_SECONDS,
  WRONG_WAY_METERS,
  WRONG_WAY_MS,
  WRONG_WAY_REROUTE_METERS,
} from '../../config';
import type { LngLat, Route } from '../../types';
import { angleDelta, haversine } from '../../utils/geo';
import { isApproximateAt, matchOnRoute, type RouteMatch } from './matching';

export interface TrackedPosition {
  lng: number;
  lat: number;
  accuracy: number;
  heading: number | null;
  speed: number | null;
  timestamp: number;
}

export interface Tracking {
  routeId: string | null;
  match: RouteMatch | null;
  isOffRoute: boolean;
  isWrongWay: boolean;
  hasArrived: boolean;
  /** Metri percorsi davvero, misurati dal GPS, dall'inizio della navigazione. */
  riddenMeters: number;
  /** Punto piu' avanti raggiunto su questo percorso: il GPS oscilla, il viaggio no. */
  furthestMeters: number;
  /** Velocita' massima letta, in m/s, o null. */
  topSpeed: number | null;
  /** true se dall'inizio il percorso e' cambiato almeno una volta. */
  hasRerouted: boolean;
  /** Inviti a invertire la marcia rimasti senza seguito. */
  ignoredTurnBacks: number;

  offRouteSince: number | null;
  /** Da quando si percorre un'altra strada, accanto a quella indicata. */
  apartSince: number | null;
  /** Metri percorsi quando la guida e' ripartita dalla strada accanto. */
  apartReroutedAt: number | null;
  oppositeSince: number | null;
  oppositeFrom: number;
  lastRerouteAt: number | null;
  lastPosition: TrackedPosition | null;
  /** Ultimo punto contato nei metri percorsi. */
  rideAnchor: LngLat | null;
}

export const INITIAL_TRACKING: Tracking = {
  routeId: null,
  match: null,
  isOffRoute: false,
  isWrongWay: false,
  hasArrived: false,
  riddenMeters: 0,
  furthestMeters: 0,
  topSpeed: null,
  hasRerouted: false,
  ignoredTurnBacks: 0,
  offRouteSince: null,
  apartSince: null,
  apartReroutedAt: null,
  oppositeSince: null,
  oppositeFrom: 0,
  lastRerouteAt: null,
  lastPosition: null,
  rideAnchor: null,
};

const OPPOSITE_DEGREES = 120;
const ALIGNED_DEGREES = 90;
/** Scostamento da cui una direzione diversa basta a dire che si e' svoltato. */
const LEAVING_METERS = 25;
const LEAVING_DEGREES = 50;
/** Con un segnale scarso la tolleranza cresce, ma non senza limite. */
const MAX_TOLERANCE_METERS = 100;
/** Sotto questo spostamento un punto GPS puo' essere solo deriva. */
const RIDE_STEP_METERS = 10;
const MAX_SPEED = 25;

export const isMoving = (position: TrackedPosition): boolean =>
  (position.speed ?? 0) >= MOVING_SPEED;

const tolerance = (accuracy: number): number =>
  Math.min(MAX_TOLERANCE_METERS, Math.max(REROUTE_DISTANCE_THRESHOLD, accuracy * 1.2));

function ridden(state: Tracking, position: TrackedPosition): Pick<Tracking, 'riddenMeters' | 'rideAnchor'> {
  const here: LngLat = [position.lng, position.lat];
  if (!state.rideAnchor) return { riddenMeters: state.riddenMeters, rideAnchor: here };
  const step = haversine(state.rideAnchor, here);
  if (step < Math.max(RIDE_STEP_METERS, Math.min(position.accuracy, 30))) {
    return { riddenMeters: state.riddenMeters, rideAnchor: state.rideAnchor };
  }
  return { riddenMeters: state.riddenMeters + step, rideAnchor: here };
}

/** Il percorso e' cambiato: restano i metri fatti e gli inviti ignorati. */
const onNewRoute = (state: Tracking, route: Route): Tracking => ({
  ...state,
  routeId: route.id,
  match: null,
  furthestMeters: 0,
  hasRerouted: state.hasRerouted || state.routeId !== null,
  isOffRoute: false,
  isWrongWay: false,
  offRouteSince: null,
  apartSince: null,
  oppositeSince: null,
});

function topSpeedOf(previous: number | null, speed: number | null): number | null {
  // Oltre il massimo plausibile e' un salto del GPS, non una velocita'.
  if (speed === null || !Number.isFinite(speed) || speed > MAX_SPEED) return previous;
  return Math.max(previous ?? 0, speed);
}

function locate(state: Tracking, route: Route, position: TrackedPosition): RouteMatch | null {
  const elapsed = state.lastPosition
    ? Math.max(0, position.timestamp - state.lastPosition.timestamp) / 1000
    : 0;
  return matchOnRoute([position.lng, position.lat], route.geometry, {
    heading: isMoving(position) ? position.heading : null,
    previousOffset: state.match?.offsetMeters ?? 0,
    reachMeters: Math.min(1000, 100 + elapsed * MAX_SPEED),
  });
}

function arrivedAt(route: Route, match: RouteMatch, position: TrackedPosition): boolean {
  const end = route.geometry[route.geometry.length - 1];
  const remaining = route.distanceMeters - match.offsetMeters;
  // La fine del percorso e' anche il punto piu' vicino per chi l'ha superata
  // da lontano: si e' arrivati solo se ci si trova davvero li'.
  const nearby = Math.max(ARRIVAL_THRESHOLD_METERS, Math.min(position.accuracy, 45));
  return (
    remaining <= ARRIVAL_THRESHOLD_METERS && haversine([position.lng, position.lat], end) <= nearby
  );
}

export function advance(
  previous: Tracking,
  route: Route,
  position: TrackedPosition,
  now: number,
): Tracking {
  const state = previous.routeId === route.id ? previous : onNewRoute(previous, route);
  const match = locate(state, route, position);
  if (!match) return state;

  const isReliable = position.accuracy <= GPS_MAX_ACCEPTABLE_ACCURACY_METERS;
  const isApproximate =
    match.distanceMeters < APPROXIMATE_MAX_METERS && isApproximateAt(route, match.offsetMeters);
  const deviation =
    position.heading !== null && isMoving(position)
      ? Math.abs(angleDelta(position.heading, match.bearing))
      : null;

  const isLeaving =
    isReliable &&
    deviation !== null &&
    deviation > LEAVING_DEGREES &&
    match.distanceMeters > Math.max(LEAVING_METERS, position.accuracy);
  const isOff =
    !isApproximate && (isLeaving || match.distanceMeters > tolerance(position.accuracy));
  const offRouteSince = isOff ? (state.offRouteSince ?? now) : null;

  const isApart =
    isReliable &&
    !isApproximate &&
    match.distanceMeters > Math.max(APART_METERS, position.accuracy * 1.5);

  const isOpposite =
    isReliable && !isApproximate && deviation !== null && deviation > OPPOSITE_DEGREES;
  const isAligned = deviation !== null && deviation < ALIGNED_DEGREES;
  const ride = ridden(state, position);
  const oppositeSince = isOpposite ? (state.oppositeSince ?? now) : isAligned ? null : state.oppositeSince;
  const oppositeFrom =
    isOpposite && state.oppositeSince === null ? state.riddenMeters : state.oppositeFrom;
  // Un percorso appena ricalcolato che comincia alle spalle va detto subito;
  // altrimenti servono tempo e metri, che una direzione sbagliata non fa.
  const isFreshReroute = state.match === null && state.lastRerouteAt !== null;
  const isConfirmed =
    oppositeSince !== null &&
    (isFreshReroute ||
      (now - oppositeSince >= WRONG_WAY_MS &&
        ride.riddenMeters - oppositeFrom >= WRONG_WAY_METERS));
  const isWrongWay = !isAligned && (state.isWrongWay || isConfirmed);

  return {
    ...state,
    ...ride,
    match,
    furthestMeters: Math.max(state.furthestMeters, match.offsetMeters),
    topSpeed: topSpeedOf(state.topSpeed, position.speed),
    offRouteSince,
    apartSince: isApart ? (state.apartSince ?? now) : null,
    // Sul percorso l'avviso si spegne subito; per accendersi aspetta conferma.
    isOffRoute: offRouteSince !== null && now - offRouteSince >= REROUTE_DEBOUNCE_MS / 2,
    oppositeSince,
    oppositeFrom,
    isWrongWay,
    // L'arrivo non si disfa: un punto impreciso non deve chiudere il riepilogo.
    hasArrived: state.hasArrived || arrivedAt(route, match, position),
    ignoredTurnBacks: isAligned && !isOff ? 0 : state.ignoredTurnBacks,
    lastPosition: position,
  };
}

/** Su un'altra strada, vicina a quella indicata, da abbastanza tempo e metri. */
function isFollowingAnotherRoad(state: Tracking, now: number): boolean {
  if (state.apartSince === null || now - state.apartSince < APART_MS) return false;
  if (!state.lastPosition || !isMoving(state.lastPosition)) return false;
  return (
    state.apartReroutedAt === null ||
    state.riddenMeters - state.apartReroutedAt >= APART_REROUTE_METERS
  );
}

/** True quando il percorso non descrive piu' quello che si sta facendo. */
export function needsReroute(state: Tracking, now: number): boolean {
  if (state.hasArrived) return false;
  if (state.lastRerouteAt !== null && now - state.lastRerouteAt < REROUTE_COOLDOWN_MS) return false;
  if (state.offRouteSince !== null && now - state.offRouteSince >= REROUTE_DEBOUNCE_MS) return true;
  if (isFollowingAnotherRoad(state, now)) return true;
  return (
    state.isWrongWay &&
    state.oppositeSince !== null &&
    state.riddenMeters - state.oppositeFrom >= WRONG_WAY_REROUTE_METERS
  );
}

/** Da chiamare quando il ricalcolo parte. */
export const afterReroute = (state: Tracking, now: number): Tracking => ({
  ...state,
  lastRerouteAt: now,
  apartReroutedAt: isFollowingAnotherRoad(state, now) ? state.riddenMeters : state.apartReroutedAt,
  apartSince: null,
  offRouteSince: null,
  oppositeSince: null,
  oppositeFrom: state.riddenMeters,
  ignoredTurnBacks: state.isWrongWay ? state.ignoredTurnBacks + 1 : state.ignoredTurnBacks,
});

/** Quanto pesa, nel prossimo ricalcolo, chiedere di tornare indietro. */
export const turnBackPenalty = (state: Tracking): number =>
  Math.min(
    TURN_BACK_PENALTY_MAX_SECONDS,
    TURN_BACK_PENALTY_SECONDS * 2 ** Math.min(state.ignoredTurnBacks, 10),
  );

/** Dove disegnare chi pedala: sul percorso se ci si e', altrimenti dov'e'. */
export function displayedPosition(state: Tracking, position: TrackedPosition): LngLat {
  const here: LngLat = [position.lng, position.lat];
  if (!state.match || state.isOffRoute) return here;
  return state.match.distanceMeters <= SNAP_TO_ROUTE_METERS ? state.match.point : here;
}

/**
 * Verso in cui si procede. Sul percorso e' quello della strada, piu' stabile
 * della bussola; appena non coincide col movimento vale il movimento.
 */
export function displayedCourse(state: Tracking, position: TrackedPosition | null): number | null {
  const heading = position?.heading ?? null;
  if (!state.match) return heading;
  if (heading === null) return state.isOffRoute ? null : state.match.bearing;
  const isFollowing =
    !state.isOffRoute &&
    !state.isWrongWay &&
    state.match.distanceMeters <= SNAP_TO_ROUTE_METERS &&
    Math.abs(angleDelta(heading, state.match.bearing)) < LEAVING_DEGREES;
  return isFollowing ? state.match.bearing : heading;
}
