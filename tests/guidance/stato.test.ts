/** Le singole decisioni della guida, su un percorso rettilineo di un chilometro. */
import { describe, expect, it } from 'vitest';

import { isApproximateAt, matchOnRoute } from '../../src/services/guidance/matching';
import { nextMotion, type Fix } from '../../src/services/guidance/motion';
import {
  advance,
  displayedCourse,
  displayedPosition,
  INITIAL_TRACKING,
  needsReroute,
  type TrackedPosition,
  type Tracking,
} from '../../src/services/guidance/tracker';
import { routeFeatures } from '../../src/components/Map/routeFeatures';
import type { LngLat, Route } from '../../src/types';
import { haversine, lineLength } from '../../src/utils/geo';

const ORIGIN: LngLat = [12.9, 43.9];
/** Punto a tanti metri a est e a nord dell'origine. */
const at = (east: number, north = 0): LngLat => [
  ORIGIN[0] + east / (111_195 * Math.cos((ORIGIN[1] * Math.PI) / 180)),
  ORIGIN[1] + north / 111_195,
];

const EAST = 90;
const WEST = 270;

const straight = (id = 'a', kind: 'strada' | 'piedi' = 'strada'): Route => {
  const geometry = [at(0), at(500), at(1000)];
  return {
    id,
    geometry,
    distanceMeters: lineLength(geometry),
    durationSeconds: 240,
    segments: [{ kind, coordinates: geometry, distanceMeters: 1000, color: '#000', lineId: null }],
    instructions: [],
  } as unknown as Route;
};

const position = (point: LngLat, over: Partial<TrackedPosition> = {}): TrackedPosition => ({
  lng: point[0], lat: point[1], accuracy: 8, heading: EAST, speed: 5, timestamp: 0, ...over,
});

/** Una posizione al secondo, a partire da `state`. */
const follow = (route: Route, points: TrackedPosition[], state: Tracking = INITIAL_TRACKING): Tracking =>
  points.reduce(
    (current, point, second) =>
      advance(current, route, { ...point, timestamp: second * 1000 }, second * 1000),
    state,
  );

const seconds = (count: number, make: (second: number) => TrackedPosition): TrackedPosition[] =>
  Array.from({ length: count }, (_, second) => make(second));

describe('stato della guida', () => {
  it('sul percorso aggancia la posizione e non ricalcola', () => {
    const state = follow(straight(), seconds(20, (s) => position(at(s * 5, 6))));
    expect(state.isOffRoute).toBe(false);
    expect(needsReroute(state, 60_000)).toBe(false);
    expect(haversine(displayedPosition(state, position(at(95, 6))), at(95))).toBeLessThan(1);
  });

  it('lontano dal percorso mostra il punto vero', () => {
    const here = position(at(300, 60), { heading: 0 });
    const state = follow(straight(), seconds(5, () => here));
    expect(state.isOffRoute).toBe(true);
    expect(displayedPosition(state, here)).toEqual([here.lng, here.lat]);
    expect(displayedCourse(state, here)).toBe(0);
    expect(needsReroute(state, 5000)).toBe(true);
  });

  it('non ricalcola per un solo punto sbagliato', () => {
    const points = seconds(10, (s) => position(at(s * 5, s === 5 ? 90 : 0)));
    const state = follow(straight(), points);
    expect(state.offRouteSince).toBeNull();
  });

  it('con un segnale impreciso tollera uno scarto maggiore', () => {
    const drifting = seconds(8, (s) => position(at(s * 5, 60), { accuracy: 55 }));
    expect(follow(straight(), drifting).isOffRoute).toBe(false);
  });

  it('si accorge di chi va nel verso opposto', () => {
    const back = seconds(8, (s) => position(at(600 - s * 5), { heading: WEST }));
    const state = follow(straight(), back);
    expect(state.isWrongWay).toBe(true);
    expect(displayedCourse(state, back[7])).toBe(WEST);
  });

  it('smette di dirlo appena ci si gira', () => {
    const back = follow(straight(), seconds(8, (s) => position(at(600 - s * 5), { heading: WEST })));
    const turned = advance(back, straight(), position(at(560), { timestamp: 9000 }), 9000);
    expect(turned.isWrongWay).toBe(false);
  });

  it('da fermi non giudica la direzione', () => {
    const still = seconds(30, () => position(at(300), { heading: WEST, speed: 0 }));
    expect(follow(straight(), still).isWrongWay).toBe(false);
  });

  it('non considera uno sbaglio scostarsi da una linea d’aria', () => {
    const route = straight('b', 'piedi');
    expect(isApproximateAt(route, 100)).toBe(true);
    const state = follow(route, seconds(10, (s) => position(at(s * 5, 80), { heading: 0 })));
    expect(needsReroute(state, 60_000)).toBe(false);
  });

  it('non dà per arrivato chi passa lontano dalla fine', () => {
    const beside = position(at(1040, 90));
    expect(follow(straight(), [beside]).hasArrived).toBe(false);
    expect(follow(straight(), [position(at(995))]).hasArrived).toBe(true);
  });

  it('dopo un ricalcolo tiene i metri fatti e riparte sul nuovo percorso', () => {
    const before = follow(straight('a'), seconds(40, (s) => position(at(s * 5))));
    const after = advance(before, straight('b'), position(at(195)), 41_000);
    expect(after.hasRerouted).toBe(true);
    expect(after.riddenMeters).toBeGreaterThan(150);
    expect(after.routeId).toBe('b');
  });
});

describe('aggancio al percorso', () => {
  it('su un’andata e ritorno sceglie il tratto nel verso giusto', () => {
    const loop = [at(0), at(500), at(500, 6), at(0, 6)];
    const hint = { previousOffset: 300, reachMeters: 1000 };
    const forth = matchOnRoute(at(250, 3), loop, { ...hint, heading: EAST });
    const back = matchOnRoute(at(250, 3), loop, { ...hint, heading: WEST });
    expect(forth?.offsetMeters).toBeLessThan(300);
    expect(back?.offsetMeters).toBeGreaterThan(700);
  });

  it('non inventa un aggancio senza percorso', () => {
    expect(matchOnRoute(at(0), [], { heading: null, previousOffset: 0, reachMeters: 0 })).toBeNull();
  });
});

describe('direzione ricavata dal movimento', () => {
  const fix = (east: number, second: number, over: Partial<Fix> = {}): Fix => {
    const [lng, lat] = at(east);
    return { lng, lat, accuracy: 8, speed: null, heading: null, timestamp: second * 1000, ...over };
  };

  it('usa quella del dispositivo quando c’è', () => {
    expect(nextMotion(null, fix(0, 0, { heading: 33, speed: 5 })).heading).toBe(33);
  });

  it('la ricava dallo spostamento quando manca', () => {
    const motion = nextMotion(nextMotion(null, fix(0, 0)), fix(20, 4));
    expect(motion.heading).toBeCloseTo(EAST, 0);
    expect(motion.speed).toBeCloseTo(5, 0);
  });

  it('non scambia la deriva per movimento e tiene l’ultima direzione', () => {
    const moving = nextMotion(null, fix(0, 0, { heading: 33, speed: 5 }));
    expect(nextMotion(moving, fix(6, 3)).heading).toBe(33);
    expect(nextMotion(moving, fix(6, 30)).speed).toBe(0);
  });

  it('ignora un salto del GPS', () => {
    const moving = nextMotion(null, fix(0, 0, { heading: 33, speed: 5 }));
    expect(nextMotion(moving, fix(900, 1)).heading).toBe(33);
  });
});

describe('percorso sulla mappa', () => {
  it('separa la strada fatta da quella che resta', () => {
    const { ahead, done } = routeFeatures(straight(), 400);
    const length = (features: GeoJSON.Feature[]): number =>
      features.reduce((sum, f) => sum + lineLength((f.geometry as GeoJSON.LineString).coordinates as LngLat[]), 0);
    expect(length(done.features)).toBeCloseTo(400, 0);
    expect(length(ahead.features)).toBeCloseTo(600, 0);
  });

  it('all’inizio è tutto da fare, e senza percorso non c’è niente', () => {
    expect(routeFeatures(straight()).done.features).toHaveLength(0);
    expect(routeFeatures(null).ahead.features).toHaveLength(0);
  });
});
