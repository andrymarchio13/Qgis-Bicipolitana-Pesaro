/**
 * Lo schema e' disegnato a mano: questi test impediscono che racconti
 * qualcosa di diverso dai dati, o che due nomi finiscano uno sull'altro.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  distance,
  farthestPair,
  nearestOnPath,
  roundedPath,
  type Point,
} from '../../src/features/network/geometry';
import {
  LINE_BADGES,
  ROUTES,
  STATION_LAYOUT,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from '../../src/features/network/layout';
import {
  STATIONS,
  branchesOfLine,
  compareLineIds,
  connectionsOfLine,
  isInterchange,
  linesOfStation,
  terminiOfLine,
} from '../../src/features/network/network';
import { LABEL_SIZE, labelBoxes, type Box } from '../../src/features/network/labels';

interface GeoLine {
  properties: { lineId: string };
  geometry: { type: string; coordinates: Point[] | Point[][] };
}
const lines = (
  JSON.parse(readFileSync('data/geojson/linee_bicipolitana.geojson', 'utf8')) as {
    features: GeoLine[];
  }
).features;
const lineIds = lines.map((f) => f.properties.lineId);

const partsOf = (id: string): Point[][] => {
  const { geometry } = lines.find((f) => f.properties.lineId === id) as GeoLine;
  return (geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates) as Point[][];
};
const metres = ([lng, lat]: Point): Point => [
  (lng - 12.9) * Math.cos((43.9 * Math.PI) / 180) * 111320,
  (lat - 43.9) * 111132,
];
const routeOf = (line: string, part: number): readonly Point[] =>
  ROUTES.find((r) => r.line === line && r.part === part)?.points ?? [];

/** Distanza percorsa lungo la spezzata fino al punto piu' vicino a quello dato. */
const walked = (p: Point, path: readonly Point[]): number => {
  const target = nearestOnPath(p, path);
  let sum = 0;
  for (let i = 1; i < path.length; i += 1) {
    const local = nearestOnPath(target, [path[i - 1], path[i]]);
    if (distance(local, target) < 0.01) return sum + distance(path[i - 1], target);
    sum += distance(path[i - 1], path[i]);
  }
  return sum;
};

describe('stazioni ricavate dai dati', () => {
  it('ogni fermata sta davvero sulla linea che dichiara', () => {
    for (const station of STATIONS) {
      for (const stop of station.stops) {
        const path = partsOf(stop.line)[stop.part].map(metres);
        const at = metres([station.lng, station.lat]);
        const gap = distance(at, nearestOnPath(at, path));
        expect(gap, `${station.id} sulla linea ${stop.line}`).toBeLessThanOrEqual(30.5);
      }
    }
  });

  it('gli estremi di ogni tronco disegnato hanno un capolinea o una diramazione', () => {
    for (const id of lineIds) {
      const termini = terminiOfLine(id);
      expect(termini.length, `linea ${id}`).toBeGreaterThanOrEqual(2);
      expect(new Set(termini.map((t) => t.id)).size).toBe(termini.length);
    }
    expect(terminiOfLine('7').map((t) => t.id).sort()).toEqual(['lubiana', 'miralfiore', 'parlotti']);
    expect(terminiOfLine('5')).toHaveLength(3);
  });

  it('le lunghezze dei tronchi sommate danno quella dichiarata nei dati', () => {
    const file = JSON.parse(readFileSync('data/lines.json', 'utf8')) as {
      lines: { id: string; lengthKm: number }[];
    };
    for (const line of file.lines) {
      const sum = branchesOfLine(line.id).reduce((total, b) => total + b.lengthKm, 0);
      expect(Math.abs(sum - line.lengthKm), `linea ${line.id}`).toBeLessThan(0.05);
    }
  });

  it('gli interscambi sono reciproci', () => {
    for (const id of lineIds) {
      for (const other of connectionsOfLine(id)) expect(connectionsOfLine(other)).toContain(id);
    }
  });

  it('i nomi non si ripetono', () => {
    expect(new Set(STATIONS.map((s) => s.name)).size).toBe(STATIONS.length);
  });

  it('ordina le linee come le legge una persona', () => {
    expect(['B', '10', '2', 'A', '1'].sort(compareLineIds)).toEqual(['1', '2', '10', 'A', 'B']);
  });

  it('distingue interscambi e capolinea semplici', () => {
    const byId = new Map(STATIONS.map((s) => [s.id, s]));
    expect(isInterchange(byId.get('gradara')!)).toBe(true);
    expect(linesOfStation(byId.get('gradara')!)).toEqual(['3', '10', '13', 'A']);
    expect(isInterchange(byId.get('sejore')!)).toBe(false);
  });
});

describe('disegno dello schema', () => {
  it('copre tutte le linee e tutti i tronchi', () => {
    for (const id of lineIds) {
      expect(ROUTES.filter((r) => r.line === id)).toHaveLength(partsOf(id).length);
      expect(LINE_BADGES.some((b) => b.line === id)).toBe(true);
    }
  });

  it('usa solo tratti orizzontali, verticali o a 45 gradi', () => {
    for (const route of ROUTES) {
      for (let i = 1; i < route.points.length; i += 1) {
        const dx = Math.abs(route.points[i][0] - route.points[i - 1][0]);
        const dy = Math.abs(route.points[i][1] - route.points[i - 1][1]);
        const off = Math.min(dx, dy, Math.abs(dx - dy));
        expect(off, `linea ${route.line}, tratto ${i}`).toBeLessThan(0.5);
      }
    }
  });

  it('ogni linea passa per le sue stazioni, nell’ordine reale', () => {
    for (const id of lineIds) {
      for (const branch of branchesOfLine(id)) {
        const path = routeOf(id, branch.part);
        const at = branch.stops.map(({ station }) => {
          const anchor = STATION_LAYOUT[station.id].at;
          const gap = distance(anchor, nearestOnPath(anchor, path));
          expect(gap, `${station.id} sulla linea ${id}`).toBeLessThanOrEqual(24);
          return walked(anchor, path);
        });
        expect(at, `ordine della linea ${id}`).toEqual([...at].sort((a, b) => a - b));
      }
    }
  });

  // Undici e' il passo fra linee affiancate: la A prosegue accanto alla 13
  // oltre il suo capolinea, e sullo schema le passa accanto senza fermarsi.
  it('nessuna linea attraversa una stazione in cui non ferma', () => {
    for (const station of STATIONS) {
      const anchor = STATION_LAYOUT[station.id].at;
      const here = linesOfStation(station);
      for (const route of ROUTES.filter((r) => !here.includes(r.line))) {
        const gap = distance(anchor, nearestOnPath(anchor, route.points));
        expect(gap, `linea ${route.line} vicino a ${station.id}`).toBeGreaterThan(10);
      }
    }
  });

  it('ogni stazione ha un posto e un nome sullo schema', () => {
    expect(Object.keys(STATION_LAYOUT).sort()).toEqual(STATIONS.map((s) => s.id).sort());
  });
});

describe('nomi leggibili', () => {
  const boxes = STATIONS.flatMap((s) =>
    labelBoxes(STATION_LAYOUT[s.id]).map((box) => ({ id: s.id, box })),
  );
  const overlap = (a: Box, b: Box): boolean =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  it('non si sovrappongono fra loro', () => {
    const clashes = boxes.flatMap((a, i) =>
      boxes
        .slice(i + 1)
        .filter((b) => b.id !== a.id && overlap(a.box, b.box))
        .map((b) => `${a.id}/${b.id}`),
    );
    expect(clashes).toEqual([]);
  });

  it('non finiscono sopra una linea', () => {
    const clashes = boxes.flatMap(({ id, box }) =>
      ROUTES.filter((route) => {
        for (let i = 1; i < route.points.length; i += 1) {
          const [a, b] = [route.points[i - 1], route.points[i]];
          const steps = Math.ceil(distance(a, b) / 2);
          for (let k = 0; k <= steps; k += 1) {
            const x = a[0] + ((b[0] - a[0]) * k) / steps;
            const y = a[1] + ((b[1] - a[1]) * k) / steps;
            const half = 4.5;
            if (x > box.left - half && x < box.right + half && y > box.top - half && y < box.bottom + half)
              return true;
          }
        }
        return false;
      }).map((route) => `${id} su linea ${route.line}`),
    );
    expect(Array.from(new Set(clashes))).toEqual([]);
  });

  it('restano dentro il foglio', () => {
    for (const { id, box } of boxes) {
      expect(box.left, id).toBeGreaterThan(0);
      expect(box.top, id).toBeGreaterThan(0);
      expect(box.right, id).toBeLessThan(VIEW_WIDTH);
      expect(box.bottom, id).toBeLessThan(VIEW_HEIGHT);
    }
    expect(LABEL_SIZE).toBeGreaterThanOrEqual(16);
  });

  it('non coprono le sigle delle linee', () => {
    const clashes = LINE_BADGES.flatMap(({ line, at }) =>
      boxes
        .filter(({ box }) =>
          overlap(box, { left: at[0] - 13, right: at[0] + 13, top: at[1] - 13, bottom: at[1] + 13 }),
        )
        .map(({ id }) => `${line}/${id}`),
    );
    expect(clashes).toEqual([]);
  });
});

describe('geometria', () => {
  it('raccorda gli angoli e resta fra gli estremi', () => {
    expect(roundedPath([[0, 0], [100, 0], [100, 100]], 20)).toBe('M0 0L80 0Q100 0 100 20L100 100');
    expect(roundedPath([[0, 0]], 20)).toBe('');
  });

  it('riduce il raggio quando il lato e’ corto', () => {
    expect(roundedPath([[0, 0], [10, 0], [10, 100]], 20)).toBe('M0 0L5 0Q10 0 10 5L10 100');
  });

  it('trova i due punti piu’ lontani', () => {
    const [a, b] = farthestPair([[0, 0], [3, 4], [1, 1]]);
    expect(distance(a, b)).toBe(5);
  });
});
