/**
 * La mappa che segue chi pedala.
 *
 * Chi pedala sta nel terzo basso dello schermo, cosi' si vede la strada
 * davanti. Se si trascina la mappa per guardare altrove l'inseguimento si
 * ferma, e riprende con `recenter` o da solo dopo qualche secondo: chi pedala
 * non deve ricordarsi di premere un bottone. Lo zoom scelto a mano resta.
 */
import type maplibregl from 'maplibre-gl';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import type { LngLat } from '../../types';

export const FOLLOW_ZOOM = 16.5;
export const FOLLOW_PITCH = 45;
/** Quota dell'altezza lasciata libera sopra: sposta in basso il centro. */
const TOP_PADDING_RATIO = 0.4;
/** Il GPS da' un punto al secondo: la mappa ci arriva mentre parte il dopo. */
const FOLLOW_MS = 900;
/** Senza altri tocchi, dopo questo tempo si torna a seguire. */
export const RESUME_MS = 8000;
/** La rotellina non ha un inizio e una fine: ogni scatto vale per un po'. */
const WHEEL_MS = 400;
/** Oltre questi pixel il dito ha trascinato, non toccato. */
const DRAG_PIXELS = 10;

type GestureEvent = { originalEvent?: unknown };

/** Due dita servono a ingrandire, non a guardare altrove. */
const isPinch = (event: unknown): boolean =>
  typeof TouchEvent !== 'undefined' && event instanceof TouchEvent && event.touches.length > 1;

/**
 * Dice se la mappa e' sotto le dita. Spostarla in quel momento annullerebbe il
 * gesto: MapLibre abbandona il tocco in corso a ogni `easeTo`.
 *
 * Un trascinamento veloce puo' cominciare e finire prima che la mappa ridisegni
 * e se ne accorga: per questo lo si riconosce anche da qui.
 */
function useTouched(
  map: RefObject<maplibregl.Map | null>,
  isActive: boolean,
  onRelease: (isDrag: boolean) => void,
): () => boolean {
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const wheelAt = useRef(0);

  useEffect(() => {
    const container = map.current?.getCanvasContainer();
    if (!container || !isActive) return;
    const held = pointers.current;
    let isPinching = false;
    const press = (event: PointerEvent): void => {
      held.set(event.pointerId, { x: event.clientX, y: event.clientY });
      isPinching = held.size > 1 || (isPinching && held.size > 0);
    };
    const release = (event: PointerEvent): void => {
      const start = held.get(event.pointerId);
      if (!start) return;
      held.delete(event.pointerId);
      if (held.size > 0) return;
      const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      onRelease(!isPinching && moved > DRAG_PIXELS);
      isPinching = false;
    };
    const wheel = (): void => {
      wheelAt.current = Date.now();
    };
    container.addEventListener('pointerdown', press);
    container.addEventListener('wheel', wheel, { passive: true });
    // Il dito puo' sollevarsi fuori dalla mappa.
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      container.removeEventListener('pointerdown', press);
      container.removeEventListener('wheel', wheel);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      held.clear();
    };
  }, [map, isActive, onRelease]);

  return useCallback(
    () => pointers.current.size > 0 || Date.now() - wheelAt.current < WHEEL_MS,
    [],
  );
}

export interface FollowCamera {
  /** false se la mappa e' stata spostata a mano. */
  isFollowing: boolean;
  recenter: () => void;
}

export function useFollowCamera(
  map: RefObject<maplibregl.Map | null>,
  isLoaded: boolean,
  { enabled, point, bearing }: { enabled: boolean; point: LngLat | null; bearing: number | null },
): FollowCamera {
  const [isFollowing, setFollowing] = useState(true);
  /** Cresce a ogni rilascio: fa ripartire l'attesa prima di tornare a seguire. */
  const [releases, setReleases] = useState(0);
  const zoom = useRef(FOLLOW_ZOOM);
  const onRelease = useCallback((isDrag: boolean) => {
    if (isDrag) setFollowing(false);
    setReleases((count) => count + 1);
  }, []);
  const isTouched = useTouched(map, isLoaded && enabled, onRelease);

  useEffect(() => {
    if (!enabled || isFollowing) return;
    const timer = window.setInterval(() => {
      if (!isTouched()) setFollowing(true);
    }, RESUME_MS);
    return () => window.clearInterval(timer);
  }, [enabled, isFollowing, releases, isTouched]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !isLoaded || !enabled) return;
    // Anche `easeTo` genera questi eventi: conta solo il gesto di una persona.
    const pause = (event: GestureEvent): void => {
      if (event.originalEvent && !isPinch(event.originalEvent)) setFollowing(false);
    };
    const keepZoom = (event: GestureEvent): void => {
      if (event.originalEvent) zoom.current = instance.getZoom();
    };
    instance.on('dragstart', pause);
    instance.on('rotatestart', pause);
    instance.on('zoomend', keepZoom);
    return () => {
      instance.off('dragstart', pause);
      instance.off('rotatestart', pause);
      instance.off('zoomend', keepZoom);
    };
  }, [map, isLoaded, enabled]);

  const longitude = point?.[0];
  const latitude = point?.[1];
  useEffect(() => {
    const instance = map.current;
    if (!instance || !isLoaded || !enabled || !isFollowing) return;
    if (longitude === undefined || latitude === undefined) return;
    if (isTouched()) return;
    instance.easeTo({
      center: [longitude, latitude],
      zoom: zoom.current,
      bearing: bearing ?? instance.getBearing(),
      pitch: FOLLOW_PITCH,
      padding: {
        top: instance.getContainer().clientHeight * TOP_PADDING_RATIO,
        right: 0,
        bottom: 0,
        left: 0,
      },
      duration: FOLLOW_MS,
      easing: (t) => t,
    });
  }, [map, isLoaded, enabled, isFollowing, longitude, latitude, bearing, releases, isTouched]);

  const recenter = useCallback(() => {
    zoom.current = FOLLOW_ZOOM;
    setFollowing(true);
  }, []);

  return { isFollowing, recenter };
}
