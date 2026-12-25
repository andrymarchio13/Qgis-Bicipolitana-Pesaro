/** Ricalcoli chiesti mentre si pedala: strade trafficate e ultimi metri. */
import { beforeAll, describe, expect, it } from 'vitest';

import { LAST_METERS, LEAD_ROUTE_MAX_DETOUR } from '../../src/config';
import { RoutingGraphIndex } from '../../src/services/routing/graph';
import { BicipolitanaRouter, orderRoutes } from '../../src/services/routing/router';
import type { GraphEdge, LngLat, Route } from '../../src/types';
import { angleDelta, bearing, haversine } from '../../src/utils/geo';
import { graph, linesFile, PLACES } from '../helpers';

let router: BicipolitanaRouter;

beforeAll(() => {
  const lines = new Map(linesFile().lines.map((line) => [line.id, line]));
  router = new BicipolitanaRouter(new RoutingGraphIndex(graph()), lines);
});

describe('chi e’ gia’ su una strada trafficata', () => {
  it('di solito viene fatto proseguire, non girare in mezzo alle auto', () => {
    const busy = graph().edges.filter(
      (edge: GraphEdge) => edge.k === 1 && edge.rf === 'SS746' && edge.ow !== -1 && edge.d > 60,
    );
    expect(busy.length).toBeGreaterThan(5);
    const ahead = busy.filter((edge) => {
      const middle = edge.g[Math.floor(edge.g.length / 2)];
      const next = edge.g[Math.floor(edge.g.length / 2) + 1] ?? edge.b;
      const from: LngLat = middle;
      const heading =
        edge.g.length > 2 && Array.isArray(next)
          ? bearing(middle, next)
          : bearing(edge.g[0], edge.g[edge.g.length - 1]);
      const route = router.reroute(from, PLACES.panoramicaArdizio, 'bicipolitana', null, {
        heading,
        turnBackPenaltySeconds: 60,
      });
      if (!route) return false;
      const start = bearing(route.geometry[0], route.geometry[1]);
      return Math.abs(angleDelta(heading, start)) < 120;
    });
    expect(ahead.length / busy.length).toBeGreaterThan(0.7);
  });
});

describe('gli ultimi metri', () => {
  it('non fa fare il giro dell’isolato a chi ha la destinazione davanti', () => {
    for (const destination of [PLACES.viaPantano, PLACES.velomarche, PLACES.vialeVittoria]) {
      const near: LngLat = [destination[0] + 0.0009, destination[1] + 0.0004];
      const straight = haversine(near, destination);
      expect(straight).toBeLessThan(LAST_METERS);
      const route = router.reroute(near, destination, 'bicipolitana', 'Casa');
      expect(route?.distanceMeters).toBeLessThan(straight * 2.6);
      // Chi si allontana di nuovo deve tornare al criterio che aveva scelto.
      expect(route?.resumeProfile ?? route?.profile).toBe('bicipolitana');
    }
  });
});

describe('la prima proposta', () => {
  const route = (id: string, meters: number, seconds: number): Route =>
    ({
      id,
      profile: id === 'linee' ? 'bicipolitana' : 'fast',
      distanceMeters: meters,
      durationSeconds: seconds,
      walkingMeters: 0,
    }) as Route;

  it('resta la Bicipolitana se allunga di poco', () => {
    const list = [route('corta', 1000, 240), route('linee', 1000 * LEAD_ROUTE_MAX_DETOUR, 420)];
    expect(orderRoutes(list).map((r) => r.id)).toEqual(['linee', 'corta']);
  });

  it('non e’ la Bicipolitana quando fa un giro sproporzionato', () => {
    const list = [route('linee', 3400, 820), route('corta', 1900, 460)];
    expect(orderRoutes(list).map((r) => r.id)).toEqual(['corta', 'linee']);
  });
});
