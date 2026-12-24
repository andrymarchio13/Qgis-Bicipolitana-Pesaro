/** Geometria dello schema: spezzate, angoli arrotondati, proiezioni. */

export type Point = readonly [number, number];

const distance = (a: Point, b: Point): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

const towards = (from: Point, to: Point, length: number): Point => {
  const d = distance(from, to) || 1;
  return [from[0] + ((to[0] - from[0]) * length) / d, from[1] + ((to[1] - from[1]) * length) / d];
};

const fmt = (n: number): string => String(Math.round(n * 10) / 10);

/**
 * Spezzata con gli angoli raccordati, come attributo `d` di un path SVG.
 * Il raggio si riduce da solo quando un lato e' troppo corto per ospitarlo.
 */
export function roundedPath(points: readonly Point[], radius: number): string {
  if (points.length < 2) return '';
  const start = points[0];
  const parts = [`M${fmt(start[0])} ${fmt(start[1])}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const [before, corner, after] = [points[i - 1], points[i], points[i + 1]];
    const r = Math.min(radius, distance(before, corner) / 2, distance(corner, after) / 2);
    const enter = towards(corner, before, r);
    const leave = towards(corner, after, r);
    parts.push(
      `L${fmt(enter[0])} ${fmt(enter[1])}`,
      `Q${fmt(corner[0])} ${fmt(corner[1])} ${fmt(leave[0])} ${fmt(leave[1])}`,
    );
  }
  const end = points[points.length - 1];
  parts.push(`L${fmt(end[0])} ${fmt(end[1])}`);
  return parts.join('');
}

export function nearestOnSegment(p: Point, a: Point, b: Point): Point {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return a;
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSquared;
  const clamped = Math.max(0, Math.min(1, t));
  return [a[0] + clamped * dx, a[1] + clamped * dy];
}

/** Punto della spezzata piu' vicino a quello dato. */
export function nearestOnPath(p: Point, path: readonly Point[]): Point {
  let best = path[0];
  for (let i = 1; i < path.length; i += 1) {
    const candidate = nearestOnSegment(p, path[i - 1], path[i]);
    if (distance(p, candidate) < distance(p, best)) best = candidate;
  }
  return best;
}

/** I due punti piu' lontani fra loro: gli estremi del simbolo di interscambio. */
export function farthestPair(points: readonly Point[]): readonly [Point, Point] {
  let pair: readonly [Point, Point] = [points[0], points[0]];
  for (const a of points) {
    for (const b of points) {
      if (distance(a, b) > distance(pair[0], pair[1])) pair = [a, b];
    }
  }
  return pair;
}

export { distance };
