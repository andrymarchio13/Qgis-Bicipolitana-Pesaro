import { describe, expect, it } from 'vitest';

import { VIEW_HEIGHT, VIEW_WIDTH } from '../../src/features/network/layout';
import {
  LABEL_MIN_SCALE,
  MAX_SCALE,
  NO_INSETS,
  READABLE_SCALE,
  clampView,
  fitPoints,
  initialView,
  minScale,
  wholeSheet,
  zoomAt,
} from '../../src/features/network/viewport';

const DESKTOP = { width: 1440, height: 836 };
const PHONE = { width: 375, height: 660 };

describe('inquadratura dello schema', () => {
  it('su schermo grande apre il foglio intero, al centro', () => {
    const view = initialView(DESKTOP);
    expect(view).toEqual(wholeSheet(DESKTOP));
    expect(view.scale).toBeGreaterThanOrEqual(LABEL_MIN_SCALE);
    expect(view.x + (VIEW_WIDTH * view.scale) / 2).toBeCloseTo(DESKTOP.width / 2);
    expect(view.y + (VIEW_HEIGHT * view.scale) / 2).toBeCloseTo(DESKTOP.height / 2);
  });

  it('sul telefono apre il centro della rete a una scala leggibile', () => {
    const view = initialView(PHONE);
    expect(minScale(PHONE)).toBeLessThan(LABEL_MIN_SCALE);
    expect(view.scale).toBe(READABLE_SCALE);
  });

  it('non lascia trascinare il foglio fuori dalla finestra', () => {
    const view = clampView({ scale: 1, x: 5000, y: -5000 }, PHONE);
    expect(view.x).toBe(0);
    expect(view.y).toBe(PHONE.height - VIEW_HEIGHT);
  });

  it('tiene la scala fra il foglio intero e il massimo', () => {
    expect(clampView({ scale: 99, x: 0, y: 0 }, PHONE).scale).toBe(MAX_SCALE);
    expect(clampView({ scale: 0, x: 0, y: 0 }, PHONE).scale).toBe(minScale(PHONE));
  });

  it('inquadra una linea nella parte non coperta dalla scheda', () => {
    const insets = { ...NO_INSETS, right: 400, top: 64 };
    const points = [[600, 200], [1000, 600]] as const;
    const view = fitPoints(points, DESKTOP, insets, { padding: 40 });
    for (const [x, y] of points) {
      expect(x * view.scale + view.x).toBeGreaterThanOrEqual(0);
      expect(x * view.scale + view.x).toBeLessThanOrEqual(DESKTOP.width - insets.right);
      expect(y * view.scale + view.y).toBeGreaterThanOrEqual(insets.top);
      expect(y * view.scale + view.y).toBeLessThanOrEqual(DESKTOP.height);
    }
  });

  it('ingrandisce tenendo fermo il punto sotto il dito', () => {
    const before = initialView(PHONE);
    const at = [180, 300] as const;
    const after = zoomAt(before, 1.3, at, PHONE);
    expect((at[0] - after.x) / after.scale).toBeCloseTo((at[0] - before.x) / before.scale);
    expect((at[1] - after.y) / after.scale).toBeCloseTo((at[1] - before.y) / before.scale);
  });
});
