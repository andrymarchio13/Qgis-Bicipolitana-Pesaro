/** Trascinamento, pizzico e zoom dello schema. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { Point } from './geometry';
import {
  clampView,
  initialView,
  wholeSheet,
  zoomAt,
  type Insets,
  type Size,
  type View,
} from './viewport';

/** Sotto questo spostamento il gesto e' un tocco, non un trascinamento. */
const TAP_SLOP = 6;
const ZOOM_STEP = 1.45;

export interface UseMapViewResult {
  containerRef: React.RefObject<HTMLDivElement>;
  size: Size | null;
  view: View | null;
  /** true quando l'ultimo cambio va accompagnato da una transizione. */
  isAnimated: boolean;
  moveTo: (next: (size: Size) => View) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  showAll: () => void;
  /** Da chiamare nel click: vero se il dito stava trascinando. */
  wasDragged: () => boolean;
}

export function useMapView(insets: Insets): UseMapViewResult {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [isAnimated, setAnimated] = useState(false);
  const pointers = useRef(new Map<number, Point>());
  const travelled = useRef(0);
  /** Letti dai gesti in corso, che non vanno riagganciati a ogni apertura. */
  const covered = useRef(insets);

  useLayoutEffect(() => {
    covered.current = insets;
  });

  useLayoutEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const measure = (): void => {
      const next = { width: node.clientWidth, height: node.clientHeight };
      if (next.width === 0 || next.height === 0) return;
      setAnimated(false);
      setSize(next);
      setView((current) => (current ? clampView(current, next, covered.current) : initialView(next)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || !size) return;
    const local = (event: PointerEvent | WheelEvent): Point => {
      const box = node.getBoundingClientRect();
      return [event.clientX - box.left, event.clientY - box.top];
    };
    const onDown = (event: PointerEvent): void => {
      if (event.button !== 0) return;
      if (pointers.current.size === 0) travelled.current = 0;
      pointers.current.set(event.pointerId, local(event));
    };
    const onMove = (event: PointerEvent): void => {
      const before = pointers.current.get(event.pointerId);
      if (!before) return;
      const now = local(event);
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
      pointers.current.set(event.pointerId, now);
      const [dx, dy] = [now[0] - before[0], now[1] - before[1]];
      travelled.current += Math.hypot(dx, dy);
      if (travelled.current < TAP_SLOP) return;
      setAnimated(false);
      setView((current) => {
        if (!current) return current;
        if (!other) return clampView({ ...current, x: current.x + dx, y: current.y + dy }, size, covered.current);
        const spread = (p: Point): number => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
        const middle: Point = [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2];
        const zoomed = zoomAt(current, spread(now) / spread(before), middle, size, covered.current);
        return clampView({ ...zoomed, x: zoomed.x + dx / 2, y: zoomed.y + dy / 2 }, size, covered.current);
      });
    };
    const onUp = (event: PointerEvent): void => {
      pointers.current.delete(event.pointerId);
    };
    // La rotella da sola scorre la pagina; con Ctrl, o con il pizzico del
    // touchpad che il browser traduce in Ctrl, ingrandisce lo schema.
    const onWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setAnimated(false);
      setView((current) =>
        current ? zoomAt(current, Math.exp(-event.deltaY * 0.01), local(event), size, covered.current) : current,
      );
    };
    node.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      node.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      node.removeEventListener('wheel', onWheel);
    };
  }, [size]);

  const moveTo = useCallback(
    (next: (size: Size) => View) => {
      if (!size) return;
      setAnimated(true);
      setView(next(size));
    },
    [size],
  );
  const wasDragged = useCallback(() => travelled.current >= TAP_SLOP, []);
  const zoomBy = (factor: number): void => {
    if (!view) return;
    moveTo((s) => zoomAt(view, factor, [s.width / 2, s.height / 2], s, insets));
  };

  return {
    containerRef,
    size,
    view,
    isAnimated,
    moveTo,
    zoomIn: () => zoomBy(ZOOM_STEP),
    zoomOut: () => zoomBy(1 / ZOOM_STEP),
    showAll: () => moveTo(wholeSheet),
    wasDragged,
  };
}
