/**
 * La mappa che segue chi pedala.
 *
 * Chi pedala sta nel terzo basso dello schermo, cosi' si vede la strada
 * davanti. Se si trascina la mappa per guardare altrove l'inseguimento si
 * ferma, e riprende con `recenter`; lo zoom scelto a mano invece resta.
 */
import type maplibregl from 'maplibre-gl';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import type { LngLat } from '../../types';

const FOLLOW_ZOOM = 16.5;
const FOLLOW_PITCH = 45;
/** Quota dell'altezza lasciata libera sopra: sposta in basso il centro. */
const TOP_PADDING_RATIO = 0.4;
/** Il GPS da' un punto al secondo: la mappa ci arriva mentre parte il dopo. */
const FOLLOW_MS = 900;

type GestureEvent = { originalEvent?: unknown };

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
  const zoom = useRef(FOLLOW_ZOOM);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !isLoaded || !enabled) return;
    // Anche `easeTo` genera questi eventi: conta solo il gesto di una persona.
    const pause = (event: GestureEvent): void => {
      if (event.originalEvent) setFollowing(false);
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
    // Uno zoom in corso va lasciato finire, altrimenti il tocco si perde.
    if (instance.isZooming() && !instance.isEasing()) return;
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
  }, [map, isLoaded, enabled, isFollowing, longitude, latitude, bearing]);

  const recenter = useCallback(() => {
    zoom.current = FOLLOW_ZOOM;
    setFollowing(true);
  }, []);

  return { isFollowing, recenter };
}
