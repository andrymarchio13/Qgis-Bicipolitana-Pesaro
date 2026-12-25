/**
 * Viaggi interi, secondo per secondo, sul grafo vero di Pesaro.
 *
 * Il primo rifa' quello registrato in video: si lascia il percorso e si
 * prosegue su Via Yuri Gagarin verso Strada di Montefeltro.
 */
import { beforeAll, describe, expect, it } from 'vitest';

import { RoutingGraphIndex } from '../../src/services/routing/graph';
import { BicipolitanaRouter } from '../../src/services/routing/router';
import type { LngLat, Route } from '../../src/types';
import { angleDelta, haversine } from '../../src/utils/geo';
import { graph, linesFile, PLACES } from '../helpers';
import { metersApart, ride, roadThrough, type Moment } from './simulazione';

const GAGARIN: LngLat = [12.87505, 43.90844];
const MONTEFELTRO: LngLat = [12.85251, 43.90223];
const CAR = 15;
const BIKE = 4.5;

let router: BicipolitanaRouter;

const routeTo = (origin: LngLat, destination: LngLat): Route =>
  router.route({ origin, destination, profiles: ['bicipolitana'], maxAlternatives: 1 })[0];

const isTurnedAround = (moment: Moment): boolean =>
  moment.course !== null && Math.abs(angleDelta(moment.course, moment.trueCourse)) > 90;

beforeAll(() => {
  const lines = new Map(linesFile().lines.map((line) => [line.id, line]));
  router = new BicipolitanaRouter(new RoutingGraphIndex(graph()), lines);
});

describe('chi lascia il percorso, come nel video', () => {
  const simulate = (speed: number, hasCompass = true): Moment[] =>
    ride({
      router,
      route: routeTo(GAGARIN, PLACES.panoramicaArdizio),
      destination: PLACES.panoramicaArdizio,
      path: roadThrough(graph(), ['Via Yuri Gagarin', 'Strada di Montefeltro'], GAGARIN, MONTEFELTRO),
      speed,
      noise: 4,
      hasCompass,
    });
  let byCar: Moment[];

  beforeAll(() => {
    byCar = simulate(CAR);
  });

  it('disegna il ciclista dov’è davvero, non fermo sul vecchio percorso', () => {
    for (const moments of [byCar, simulate(BIKE)]) {
      expect(Math.max(...moments.map(metersApart))).toBeLessThan(30);
    }
  });

  it('la mappa non si gira mai al contrario rispetto al movimento', () => {
    expect(byCar.filter(isTurnedAround)).toHaveLength(0);
    // Senza bussola il verso si impara dopo i primi metri.
    const known = simulate(CAR, false).filter((moment) => moment.second > 5);
    expect(known.filter(isTurnedAround).length / known.length).toBeLessThan(0.05);
  });

  it('non resta fuori percorso per più di pochi secondi di seguito', () => {
    let longest = 0;
    let current = 0;
    for (const moment of byCar) {
      current = moment.state.isOffRoute ? current + 1 : 0;
      longest = Math.max(longest, current);
    }
    expect(longest).toBeLessThanOrEqual(6);
  });

  it('prima di arrendersi a far tornare indietro propone di proseguire', () => {
    const reroutes = byCar.filter((moment) => moment.isNewRoute);
    expect(reroutes.length).toBeGreaterThan(3);
    expect(reroutes.slice(0, 6).filter((m) => !m.state.isWrongWay).length).toBeGreaterThanOrEqual(3);
  });

  it('se il nuovo percorso comincia alle spalle lo dice subito', () => {
    for (const moment of byCar.filter((m) => m.isNewRoute)) {
      const start = moment.state.match?.bearing ?? 0;
      const isBehind = Math.abs(angleDelta(moment.trueCourse, start)) > 125;
      if (isBehind) expect(moment.state.isWrongWay).toBe(true);
    }
  });
});

describe('chi segue il percorso', () => {
  const pairs: [LngLat, LngLat][] = [
    [PLACES.lungomareTrieste, PLACES.copparoBike],
    [PLACES.cattabrighe, PLACES.viaPantano],
    [PLACES.viaSolferino, PLACES.cattabrighe],
    [PLACES.viaLombroso, PLACES.velomarche],
    [PLACES.parcheggioBici, PLACES.panoramicaArdizio],
    [PLACES.santaMariaFabbrecce, PLACES.villaFastiggi],
  ];

  it.each([
    ['in bicicletta', { speed: BIKE, noise: 6 }],
    ['veloce', { speed: 12, noise: 6 }],
    ['senza bussola', { speed: BIKE, noise: 6, hasCompass: false }],
  ])('%s non subisce ricalcoli e arriva', (_name, options) => {
    for (const [origin, destination] of pairs) {
      const route = routeTo(origin, destination);
      const moments = ride({ router, route, destination, path: route.geometry, ...options });
      expect(moments.filter((moment) => moment.isNewRoute)).toHaveLength(0);
      expect(moments[moments.length - 1].state.hasArrived).toBe(true);
    }
  });

  it('non viene mai invitato a invertire la marcia', () => {
    for (const [origin, destination] of pairs) {
      const route = routeTo(origin, destination);
      const moments = ride({ router, route, destination, path: route.geometry, speed: BIKE, noise: 6 });
      expect(moments.some((moment) => moment.state.isWrongWay)).toBe(false);
      expect(route.instructions.some((step) => step.text.startsWith('Inverti'))).toBe(false);
    }
  });
});

describe('annunci delle linee', () => {
  it('non invita mai a prendere la linea che si sta già seguendo', () => {
    const places = Object.values(PLACES);
    for (const [i, origin] of places.entries()) {
      const route = routeTo(origin, places[(i + 5) % places.length]);
      let followed: string | null = null;
      for (const step of route.instructions) {
        const isChange = step.type === 'enter-line' || step.type === 'change-line';
        if (isChange && step.lineId !== null) {
          expect(step.lineId).not.toBe(followed);
        }
        // Senza linea vuol dire che la si e' lasciata davvero.
        followed = step.lineId;
      }
    }
  });
});

describe('ricalcolo', () => {
  const heading = 270;

  it('non dice di partire a chi è già in viaggio', () => {
    for (const place of Object.values(PLACES)) {
      const route = router.reroute(place, PLACES.velomarche, 'bicipolitana', null);
      const steps = route?.instructions.slice(1) ?? [];
      expect(steps.filter((step) => step.type === 'start' || step.text.startsWith('Parti'))).toEqual([]);
    }
  });

  it('più si insiste a proseguire, meno propone di tornare indietro', () => {
    const lengthWith = (turnBackPenaltySeconds: number): number =>
      router.reroute(GAGARIN, PLACES.panoramicaArdizio, 'bicipolitana', null, {
        heading,
        turnBackPenaltySeconds,
      })?.distanceMeters ?? 0;
    expect(lengthWith(1440)).toBeGreaterThanOrEqual(lengthWith(0));
  });

  it('finisce sempre alla destinazione scelta', () => {
    const route = router.reroute(GAGARIN, PLACES.velomarche, 'bicipolitana', null, {
      heading,
      turnBackPenaltySeconds: 600,
    });
    const end = route?.geometry[route.geometry.length - 1] ?? [0, 0];
    expect(haversine(end, PLACES.velomarche)).toBeLessThan(30);
  });
});
