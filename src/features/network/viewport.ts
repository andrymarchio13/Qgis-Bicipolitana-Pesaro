/** Inquadratura dello schema: scala e spostamento, sempre entro limiti sensati. */
import type { Point } from './geometry';
import { VIEW_HEIGHT, VIEW_WIDTH } from './layout';

export interface View {
  /** Pixel per unita' del disegno. */
  scale: number;
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Spazio coperto dai pannelli, in pixel. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
export const MAX_SCALE = 2.4;
/** Sotto questa scala i nomi non si leggono: si mostrano solo linee e sigle. */
export const LABEL_MIN_SCALE = 0.45;
/** Scala con cui si apre lo schema sul telefono: i nomi sono alti 12 pixel. */
export const READABLE_SCALE = 0.68;
/** Fascia in alto occupata dai comandi dello schema, in pixel. */
export const TOOLS_HEIGHT = 64;
/** Centro degli interscambi, da cui parte la vista su schermo piccolo. */
const CORE: Point = [1010, 420];
const SHEET: readonly Point[] = [[0, 0], [VIEW_WIDTH, VIEW_HEIGHT]];

export const minScale = (size: Size): number =>
  Math.min(size.width / VIEW_WIDTH, size.height / VIEW_HEIGHT);

const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));

/** Se il foglio e' piu' piccolo della finestra sta al centro, altrimenti ne copre i bordi. */
const clampAxis = (offset: number, sheet: number, window: number, start: number, end: number): number =>
  sheet <= window - start - end
    ? start + (window - start - end - sheet) / 2
    : clamp(offset, window - end - sheet, start);

export function clampView(view: View, size: Size, insets: Insets = NO_INSETS): View {
  const scale = clamp(view.scale, minScale(size), MAX_SCALE);
  return {
    scale,
    x: clampAxis(view.x, VIEW_WIDTH * scale, size.width, insets.left, insets.right),
    y: clampAxis(view.y, VIEW_HEIGHT * scale, size.height, insets.top, insets.bottom),
  };
}

/** Inquadra un gruppo di punti nella parte di mappa non coperta. */
export function fitPoints(
  points: readonly Point[],
  size: Size,
  insets: Insets = NO_INSETS,
  { padding = 0, maxScale = MAX_SCALE } = {},
): View {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [left, right] = [Math.min(...xs) - padding, Math.max(...xs) + padding];
  const [top, bottom] = [Math.min(...ys) - padding, Math.max(...ys) + padding];
  const width = Math.max(1, size.width - insets.left - insets.right);
  const height = Math.max(1, size.height - insets.top - insets.bottom);
  const scale = clamp(
    Math.min(width / (right - left || 1), height / (bottom - top || 1)),
    minScale(size),
    maxScale,
  );
  return clampView(
    {
      scale,
      x: insets.left + width / 2 - ((left + right) / 2) * scale,
      y: insets.top + height / 2 - ((top + bottom) / 2) * scale,
    },
    size,
    insets,
  );
}

export const wholeSheet = (size: Size): View => fitPoints(SHEET, size);

/** Vista iniziale: tutto il foglio se si legge, altrimenti il cuore della rete. */
export function initialView(size: Size): View {
  if (minScale(size) >= LABEL_MIN_SCALE) return wholeSheet(size);
  return clampView(
    {
      scale: READABLE_SCALE,
      x: size.width / 2 - CORE[0] * READABLE_SCALE,
      y: (TOOLS_HEIGHT + size.height) / 2 - CORE[1] * READABLE_SCALE,
    },
    size,
    { ...NO_INSETS, top: TOOLS_HEIGHT },
  );
}

/** Ingrandisce tenendo fermo il punto dello schermo indicato. */
export function zoomAt(
  view: View,
  factor: number,
  at: Point,
  size: Size,
  insets: Insets = NO_INSETS,
): View {
  const scale = clamp(view.scale * factor, minScale(size), MAX_SCALE);
  const ratio = scale / view.scale;
  return clampView(
    { scale, x: at[0] - (at[0] - view.x) * ratio, y: at[1] - (at[1] - view.y) * ratio },
    size,
    insets,
  );
}
