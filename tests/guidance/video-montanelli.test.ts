/**
 * Il secondo viaggio registrato in video: si parte sulla SS746, si prosegue
 * sulle strade senza seguire le indicazioni, e la guida deve starci dietro.
 */
import { beforeAll, describe, expect, it } from 'vitest';

import { APART_MS, APART_REROUTE_METERS, APPROXIMATE_MAX_METERS, REROUTE_COOLDOWN_MS } from '../../src/config';
import {
  advance,
  afterReroute,
  INITIAL_TRACKING,
  needsReroute,
  type Tracking,
} from '../../src/services/guidance/tracker';
import { RoutingGraphIndex } from '../../src/services/routing/graph';
import { BicipolitanaRouter } from '../../src/services/routing/router';
import type { LngLat, Route } from '../../src/types';
import { bearing, haversine, pointAtOffset } from '../../src/utils/geo';
import { graph, linesFile } from '../helpers';
import { metersApart, ride, roadThrough, type Moment } from './simulazione';

const MONTANELLI: LngLat = [12.8546, 43.8755];
const DIVISIONE_ACQUI: LngLat = [12.8603, 43.884];
const PERTINI_WEST: LngLat = [12.8685, 43.898];
const PERTINI_EAST: LngLat = [12.9091, 43.888];
const MIRABELLI: LngLat = [12.9174, 43.9048];
const CAR = 12;
/** Un invito a invertire ogni tanto ci sta; nel video era continuo. */
const MAX_WRONG_WAY_SHARE = 0.12;

let router: BicipolitanaRouter;

const routeTo = (origin: LngLat, destination: LngLat): Route =>
  router.route({ origin, destination, profiles: ['bicipolitana'], maxAlternatives: 1 })[0];

beforeAll(() => {
  const lines = new Map(linesFile().lines.map((line) => [line.id, line]));
  router = new BicipolitanaRouter(new RoutingGraphIndex(graph()), lines);
});

describe('il viaggio del secondo video', () => {
  const drive = (names: string[], from: LngLat, to: LngLat): Moment[] => {
    const path = roadThrough(graph(), names, from, to);
    return ride({
      router,
      route: routeTo(path[0], MIRABELLI),
      destination: MIRABELLI,
      path,
      speed: CAR,
      noise: 5,
    });
  };
  let trips: Moment[][];

  beforeAll(() => {
    trips = [
      drive(['Via Giuseppe Montanelli', 'Via Divisione Acqui'], MONTANELLI, DIVISIONE_ACQUI),
      drive(['Via Sandro Pertini'], PERTINI_WEST, PERTINI_EAST),
    ];
  });

  it('disegna la posizione dove si è davvero', () => {
    for (const moments of trips) {
      expect(Math.max(...moments.map(metersApart))).toBeLessThan(35);
    }
  });

  it('non insiste a far invertire la marcia', () => {
    for (const moments of trips) {
      const wrongWay = moments.filter((moment) => moment.state.isWrongWay).length;
      expect(wrongWay / moments.length).toBeLessThan(MAX_WRONG_WAY_SHARE);
    }
  });

  it('non resta senza un percorso valido per più di pochi secondi', () => {
    for (const moments of trips) {
      let longest = 0;
      let current = 0;
      for (const moment of moments) {
        current = moment.state.isOffRoute ? current + 1 : 0;
        longest = Math.max(longest, current);
      }
      expect(longest).toBeLessThanOrEqual(6);
    }
  });
});

describe('la strada accanto', () => {
  /** Un rettilineo di un chilometro e mezzo: attorno, niente curve da scambiare. */
  const base = (): Route => {
    const route = routeTo([12.9107, 43.9124], [12.9174, 43.9048]);
    const street = route.segments.find((segment) => segment.kind !== 'piedi')!;
    const geometry: LngLat[] = [[12.9, 43.9], [12.9187, 43.9]];
    return {
      ...route,
      geometry,
      distanceMeters: 1500,
      segments: [{ ...street, coordinates: geometry, distanceMeters: 1500 }],
    };
  };

  /** Si pedala in parallelo al percorso, a `offset` metri di distanza. */
  const rideBeside = (route: Route, offset: number, seconds: number): { state: Tracking; now: number } => {
    let state = INITIAL_TRACKING;
    let now = 1_000_000;
    for (let second = 0; second < seconds; second += 1) {
      now = 1_000_000 + second * 1000;
      const at = pointAtOffset(route.geometry, 40 + second * 4);
      const course = bearing(at, pointAtOffset(route.geometry, 45 + second * 4));
      const side = ((course + 90) * Math.PI) / 180;
      const lng = at[0] + (Math.sin(side) * offset) / (111_195 * Math.cos((at[1] * Math.PI) / 180));
      const lat = at[1] + (Math.cos(side) * offset) / 111_195;
      state = advance(state, route, { lng, lat, accuracy: 5, heading: course, speed: 4, timestamp: now }, now);
    }
    return { state, now };
  };

  it('dopo qualche secondo fa ripartire il calcolo dalla strada dove si è', () => {
    const { state, now } = rideBeside(base(), 29, APART_MS / 1000 + 4);
    expect(needsReroute(state, now)).toBe(true);
  });

  it('non riparte per l’errore normale del GPS', () => {
    const { state, now } = rideBeside(base(), 12, 30);
    expect(needsReroute(state, now)).toBe(false);
  });

  it('se il ricalcolo dà la stessa strada non riprova a ogni istante', () => {
    const { state, now } = rideBeside(base(), 29, APART_MS / 1000 + 4);
    const later = now + REROUTE_COOLDOWN_MS + APART_MS + 1000;
    const after = { ...afterReroute(state, now), apartSince: now };
    expect(needsReroute(after, later)).toBe(false);
    // Fatta abbastanza strada, si riprova.
    const further = { ...after, riddenMeters: after.riddenMeters + APART_REROUTE_METERS };
    expect(needsReroute(further, later)).toBe(true);
  });
});

describe('raccordo senza strada nei dati', () => {
  it('non basta essere su un raccordo per non accorgersi di essere lontani', () => {
    const origin: LngLat = [12.82918, 43.88528];
    const route = routeTo(origin, MIRABELLI);
    const far: LngLat = [origin[0], origin[1] - (APPROXIMATE_MAX_METERS * 3) / 111_195];
    expect(haversine(origin, far)).toBeGreaterThan(APPROXIMATE_MAX_METERS);
    let state = INITIAL_TRACKING;
    let now = 1_000_000;
    for (let second = 0; second < 12; second += 1) {
      now += 1000;
      state = advance(
        state,
        route,
        { lng: far[0], lat: far[1], accuracy: 6, heading: 180, speed: 5, timestamp: now },
        now,
      );
    }
    expect(needsReroute(state, now)).toBe(true);
  });
});
