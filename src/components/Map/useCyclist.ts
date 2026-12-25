/** Il ciclista sulla mappa: dove si trova, dove guarda e quanto pedala. */
import maplibregl from 'maplibre-gl';
import { useEffect, useState, type RefObject } from 'react';

import type { LngLat } from '../../types';
import { createCyclistMarker, type CyclistMarker } from './cyclistMarker';

interface Rider {
  marker: maplibregl.Marker;
  cyclist: CyclistMarker;
}

export interface RiderState {
  enabled: boolean;
  point: LngLat | null;
  /** Direzione di marcia in gradi; senza, il ciclista punta verso nord. */
  course: number | null;
  /** Metri al secondo. */
  speed: number | null;
}

/** True se il ciclista c'e': altrimenti la mappa deve mostrare il pallino. */
export function useCyclist(
  map: RefObject<maplibregl.Map | null>,
  isLoaded: boolean,
  { enabled, point, course, speed }: RiderState,
): boolean {
  const [rider, setRider] = useState<Rider | null>(null);

  useEffect(() => {
    if (!isLoaded || !enabled) return;
    const cyclist = createCyclistMarker();
    if (!cyclist) return;
    const marker = new maplibregl.Marker({
      element: cyclist.element,
      // Gira con la mappa, altrimenti indicherebbe una direzione sbagliata, ma
      // non si corica con essa: schiacciato non si leggerebbe piu'.
      rotationAlignment: 'map',
      pitchAlignment: 'viewport',
    });
    setRider({ marker, cyclist });
    return () => {
      cyclist.stop();
      marker.remove();
      setRider(null);
    };
  }, [isLoaded, enabled]);

  const longitude = point?.[0];
  const latitude = point?.[1];
  useEffect(() => {
    if (!rider || !map.current) return;
    if (longitude === undefined || latitude === undefined) {
      rider.marker.remove();
      return;
    }
    rider.marker
      .setLngLat([longitude, latitude])
      .setRotation(course ?? 0)
      .addTo(map.current);
  }, [map, rider, longitude, latitude, course]);

  useEffect(() => {
    rider?.cyclist.setSpeed(speed);
  }, [rider, speed]);

  return rider !== null;
}
