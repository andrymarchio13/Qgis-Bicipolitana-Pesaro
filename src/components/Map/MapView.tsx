/**
 * Mappa dell'applicazione (MapLibre GL JS).
 *
 * Scelta tecnica motivata in docs/dettagli-tecnici.md: MapLibre rende su GPU migliaia di
 * geometrie senza degrado, espone rotazione e inclinazione necessarie alla
 * modalità navigazione, ed è indipendente da provider proprietari.
 */
import maplibregl, { type LngLatBoundsLike, type MapGeoJSONFeature } from 'maplibre-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  CUSTOM_ATTRIBUTION,
  RASTER_ATTRIBUTION,
  BASEMAP_RASTER,
  BASEMAP_STYLE_URL,
  GLYPHS_URL,
  MAP_DEFAULT_ZOOM,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  PESARO_CENTER,
} from '../../config';
import { POI_KIND_COLOR } from '../../config/poi';
import { isStale, reportLook } from '../../services/reports';
import type { LngLat, Poi, PoiCategory, Route } from '../../types';
import { boundsOf } from '../../utils/geo';
import { poisAlongRoute } from '../../services/alongRoute';
import { useAppStore, LAYER_CATEGORIES } from '../../store/useAppStore';
import type { UserPosition } from '../../hooks/useLocation';
import { iconIdFor, registerIcons, reportIconIdFor } from './mapIcons';
import { EMPTY_FC, LINE_LAYERS, SOURCE, installLayers } from './mapLayers';
import { routeFeatures } from './routeFeatures';
import { useCyclist } from './useCyclist';
import { FOLLOW_PITCH, FOLLOW_ZOOM, useFollowCamera } from './useFollowCamera';
import { Icon } from '../UI';

import 'maplibre-gl/dist/maplibre-gl.css';

/** Ogni quanti metri si ridisegna il tratto di percorso gia' fatto. */
const DONE_STEP_METERS = 20;

export interface MapViewProps {
  route: Route | null;
  otherRoutes?: Route[];
  userPosition?: UserPosition | null;
  /** Dove disegnare chi pedala, se diverso dal punto letto dal GPS. */
  displayPosition?: LngLat | null;
  /** Metri di percorso gia' fatti: quel tratto si disegna attenuato. */
  traveledMeters?: number;
  /**
   * Pallino del punto di partenza. In navigazione va spento: la partenza
   * coincide con la posizione dell'utente, e disegnarli entrambi mostrerebbe
   * due pallini in punti diversi della mappa.
   */
  showOrigin?: boolean;
  followUser?: boolean;
  bearing?: number | null;
  /**
   * Mostra la posizione come ciclista animato invece che come pallino. Si
   * accende in navigazione: fuori di li' non c'e' una direzione di marcia da
   * rappresentare, e un ciclista fermo su una mappa ferma sarebbe un fregio.
   */
  cyclist?: boolean;
  /** Direzione di marcia in gradi, per orientare il ciclista. */
  course?: number | null;
  /** Velocita' in m/s: regola la cadenza della pedalata. */
  speed?: number | null;
  onMapClick?: (point: LngLat) => void;
  onPoiClick?: (poi: Poi) => void;
  /** Gruppo di POI che non si scioglie oltre: va mostrato come elenco. */
  onClusterClick?: (pois: Poi[], at: LngLat) => void;
  /** Tocco su una segnalazione dell'utente: ne arriva l'id. */
  onReportClick?: (id: string) => void;
  onLineClick?: (lineId: string) => void;
  /** Scelta di un'alternativa toccandola sulla mappa. */
  onRouteSelect?: (routeId: string) => void;
  fitTo?: LngLatBoundsLike | null;
  /**
   * Porzione di mappa coperta dall'interfaccia (in pixel). Serve a centrare
   * percorsi e linee nella parte realmente visibile invece che dietro al
   * pannello: senza questo, su schermo stretto il percorso finisce sotto il
   * foglio scorrevole.
   */
  obscured?: { top?: number; right?: number; bottom?: number; left?: number };
  interactive?: boolean;
  /** Se false, evidenziare una linea non sposta l'inquadratura. */
  zoomToHighlighted?: boolean;
}

/** Quanto restano aperti i crediti della mappa sul telefono. */
const CREDITS_MS = 5000;

/**
 * Stile raster di ripiego, usato se lo stile vettoriale non e' raggiungibile.
 * Mantiene la mappa utilizzabile anche con il provider principale offline.
 */
function rasterStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    sources: {
      basemap: {
        type: 'raster',
        tiles: [BASEMAP_RASTER.url],
        tileSize: BASEMAP_RASTER.tileSize,
        maxzoom: BASEMAP_RASTER.maxZoom,
        attribution: RASTER_ATTRIBUTION,
      },
    },
    layers: [{ id: 'basemap', type: 'raster', source: 'basemap' }],
  };
}

/** Etichette dei comandi della mappa, lette anche dagli screen reader. */
const MAP_LABELS = {
  'AttributionControl.ToggleAttribution': 'Mostra o nascondi i crediti della mappa',
  'Map.Title': 'Mappa',
  'Marker.Title': 'La tua posizione',
  'NavigationControl.ResetBearing': 'Orienta la mappa a nord',
  'NavigationControl.ZoomIn': 'Ingrandisci',
  'NavigationControl.ZoomOut': 'Riduci',
} as const;

/**
 * Sul telefono i crediti si leggono all'apertura e poi si riducono al pulsante
 * informativo, che li riapre: altrimenti coprono un terzo della mappa visibile.
 */
function collapseCreditsOnPhone(instance: maplibregl.Map): void {
  if (!window.matchMedia('(max-width: 760px)').matches) return;
  window.setTimeout(() => {
    const credits = instance.getContainer().querySelector('.maplibregl-ctrl-attrib');
    credits?.classList.remove('maplibregl-compact-show');
    credits?.removeAttribute('open');
  }, CREDITS_MS);
}

export function MapView({
  route,
  otherRoutes = [],
  userPosition,
  displayPosition,
  traveledMeters = 0,
  showOrigin = true,
  followUser = false,
  bearing = null,
  cyclist = false,
  course = null,
  speed = null,
  onMapClick,
  onPoiClick,
  onClusterClick,
  onReportClick,
  onLineClick,
  onRouteSelect,
  fitTo,
  obscured,
  interactive = true,
  zoomToHighlighted = true,
}: MapViewProps): JSX.Element {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const ready = useRef(false);
  /** Come `ready`, ma fa ripartire gli effetti che dipendono dai livelli. */
  const [isLoaded, setLoaded] = useState(false);
  const popup = useRef<maplibregl.Popup | null>(null);
  const fallbackApplied = useRef(false);

  const data = useAppStore((s) => s.data);
  const layers = useAppStore((s) => s.layers);
  const onlyAlongRoute = useAppStore((s) => s.onlyAlongRoute);
  const reports = useAppStore((s) => s.reports);
  const highlightedLineId = useAppStore((s) => s.highlightedLineId);
  const origin = useAppStore((s) => s.origin);
  const destination = useAppStore((s) => s.destination);

  /** Margini della vista: il minimo tecnico piu' la parte coperta dall'UI. */
  const viewportPadding = useMemo(
    () => ({
      top: 24 + (obscured?.top ?? 0),
      right: 24 + (obscured?.right ?? 0),
      bottom: 24 + (obscured?.bottom ?? 0),
      left: 24 + (obscured?.left ?? 0),
    }),
    [obscured?.top, obscured?.right, obscured?.bottom, obscured?.left],
  );

  // ---------------------------------------------------------------- init
  useEffect(() => {
    if (!container.current || map.current) return;

    // In guida si apre gia' dove si e': partire dal centro citta' farebbe
    // scaricare una mappa che non serve e aspettare per vedersi.
    const start = followUser ? (displayPosition ?? null) : null;
    const instance = new maplibregl.Map({
      container: container.current,
      style: BASEMAP_STYLE_URL || rasterStyle(),
      center: start ?? PESARO_CENTER,
      zoom: start ? FOLLOW_ZOOM : MAP_DEFAULT_ZOOM,
      pitch: start ? FOLLOW_PITCH : 0,
      minZoom: MAP_MIN_ZOOM,
      maxZoom: MAP_MAX_ZOOM,
      interactive,
      attributionControl: false,
      locale: MAP_LABELS,
    });

    instance.addControl(
      new maplibregl.AttributionControl({ compact: true, customAttribution: CUSTOM_ATTRIBUTION }),
      'bottom-right',
    );
    if (interactive) {
      instance.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
      instance.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
    }

    const setUp = (): void => {
      if (instance.getSource(SOURCE.lines)) return;
      ready.current = true;

      registerIcons(instance);
      installLayers(instance);
      setLoaded(true);
      collapseCreditsOnPhone(instance);
    };

    instance.on('load', setUp);
    // Se lo stile vettoriale non e' raggiungibile si passa allo stile raster:
    // la mappa resta usabile anche con il provider principale offline.
    instance.on('error', (event) => {
      const message = String(event?.error?.message ?? '');
      const styleFailed =
        !instance.getSource(SOURCE.lines) &&
        (message.includes('style') || message.includes('Failed to fetch'));
      if (!styleFailed || fallbackApplied.current) return;
      fallbackApplied.current = true;
      instance.setStyle(rasterStyle());
      instance.once('styledata', setUp);
    });

    map.current = instance;

    return () => {
      instance.remove();
      map.current = null;
      ready.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -------------------------------------------------------------- eventi
  useEffect(() => {
    const instance = map.current;
    if (!instance || !interactive) return;

    const handleClick = (event: maplibregl.MapMouseEvent): void => {
      const layers = [
        // Le segnalazioni stanno per prime: sono disegnate sopra i punti dei
        // dati, e toccando dove si sovrappongono si intende quella.
        'report-points',
        'poi-points',
        'poi-clusters',
        'alternatives-hit',
        'lines',
      ].filter(
        (id) => instance.getLayer(id),
      );
      const features = instance.queryRenderedFeatures(event.point, { layers });
      const hit = features[0] as MapGeoJSONFeature | undefined;

      if (hit?.layer.id === 'poi-clusters') {
        const clusterId = hit.properties?.cluster_id as number;
        const source = instance.getSource(SOURCE.pois) as maplibregl.GeoJSONSource;
        const centre = (hit.geometry as GeoJSON.Point).coordinates as [number, number];

        // Si apre esattamente allo zoom che scioglie il gruppo, così i
        // simboli dei singoli punti diventano subito visibili.
        void source
          .getClusterExpansionZoom(clusterId)
          .then((zoom) => {
            const target = Math.min(zoom, MAP_MAX_ZOOM);
            if (target > instance.getZoom() + 0.2) {
              instance.easeTo({ center: centre, zoom: target, duration: 600 });
              return;
            }
            // Il gruppo non si scioglie oltre (punti quasi sovrapposti):
            // si elencano i suoi contenuti invece di zoomare a vuoto.
            void source.getClusterLeaves(clusterId, 25, 0).then((leaves) => {
              const ids = leaves.map((leaf) => String(leaf.properties?.id));
              const pois = (data?.pois ?? []).filter((p) => ids.includes(p.id));
              if (pois.length > 0) onClusterClick?.(pois, centre);
            });
          })
          .catch(() => {
            instance.easeTo({ center: centre, zoom: instance.getZoom() + 2 });
          });
        return;
      }
      if (hit?.layer.id === 'report-points') {
        const id = hit.properties?.id as string;
        if (id) onReportClick?.(id);
        return;
      }
      if (hit?.layer.id === 'poi-points') {
        const id = hit.properties?.id as string;
        const poi = data?.pois.find((p) => p.id === id);
        if (poi) onPoiClick?.(poi);
        return;
      }
      /*
       * Toccare un'alternativa la sceglie. E' il gesto che ci si aspetta da
       * una mappa con piu' percorsi disegnati, e senza di esso le linee
       * tratteggiate sarebbero un disegno e basta: per cambiare percorso
       * bisognerebbe cercare la scheda corrispondente nel pannello.
       */
      if (hit?.layer.id === 'alternatives-hit') {
        const routeId = hit.properties?.id as string;
        if (routeId) onRouteSelect?.(routeId);
        return;
      }
      if (hit?.layer.id === 'lines') {
        const lineId = hit.properties?.lineId as string;
        if (lineId) onLineClick?.(lineId);
        return;
      }
      onMapClick?.([event.lngLat.lng, event.lngLat.lat]);
    };

    const setPointer = (): void => {
      instance.getCanvas().style.cursor = 'pointer';
    };
    const resetPointer = (): void => {
      instance.getCanvas().style.cursor = '';
    };

    const hoverable = ['poi-points', 'poi-clusters', 'alternatives-hit', 'lines'];
    instance.on('click', handleClick);
    for (const layer of hoverable) {
      instance.on('mouseenter', layer, setPointer);
      instance.on('mouseleave', layer, resetPointer);
    }

    return () => {
      instance.off('click', handleClick);
      for (const layer of hoverable) {
        instance.off('mouseenter', layer, setPointer);
        instance.off('mouseleave', layer, resetPointer);
      }
    };
  }, [
    data,
    interactive,
    onMapClick,
    onPoiClick,
    onClusterClick,
    onReportClick,
    onLineClick,
    onRouteSelect,
  ]);

  // --------------------------------------------------------------- dati
  const setData = useCallback((id: string, value: GeoJSON.FeatureCollection) => {
    const source = map.current?.getSource(id) as maplibregl.GeoJSONSource | undefined;
    source?.setData(value);
  }, []);

  const visiblePois = useMemo(() => {
    if (!data) return [];
    const allowed = new Set<string>();
    for (const [key, categories] of Object.entries(LAYER_CATEGORIES)) {
      if (layers[key as keyof typeof layers] && categories) {
        for (const c of categories) allowed.add(c);
      }
    }
    const shown = data.pois.filter((poi) => {
      if (poi.kind === 'servizio' && !layers.servizi) return false;
      return allowed.has(poi.category);
    });

    /*
     * Filtro "solo lungo il percorso": si applica solo quando un percorso
     * c'e' davvero. Senza percorso l'interruttore non nasconde niente —
     * svuotare la mappa sarebbe una risposta sbagliata a una domanda che
     * l'utente non ha ancora posto.
     */
    if (!onlyAlongRoute || !route || route.geometry.length < 2) return shown;

    const vicini = new Set(
      poisAlongRoute(shown, route.geometry, {
        categories: [...allowed] as PoiCategory[],
      }).map((item) => item.poi.id),
    );
    return shown.filter((poi) => vicini.has(poi.id));
  }, [data, layers, onlyAlongRoute, route]);

  useEffect(() => {
    if (!map.current) return;
    const apply = (): void => {
      if (!data) return;
      setData(SOURCE.lines, layers.linee ? (data.linesGeoJson as never) : EMPTY_FC);
      setData(SOURCE.cycle, layers.ciclabili ? (data.cycleRoadsGeoJson as never) : EMPTY_FC);
      setData(
        SOURCE.reports,
        layers.segnalazioni
          ? {
              type: 'FeatureCollection',
              features: reports.map((report) => ({
                type: 'Feature' as const,
                properties: {
                  id: report.id,
                  icon: reportIconIdFor(report.type),
                  color: reportLook(report.type).color,
                  stale: isStale(report),
                },
                geometry: { type: 'Point' as const, coordinates: [report.lng, report.lat] },
              })),
            }
          : EMPTY_FC,
      );
      setData(SOURCE.pois, {
        type: 'FeatureCollection',
        features: visiblePois.map((poi) => ({
          type: 'Feature' as const,
          properties: {
            id: poi.id,
            kind: poi.kind,
            category: poi.category,
            icon: iconIdFor(poi.category),
            markerColor: POI_KIND_COLOR[poi.kind],
          },
          geometry: { type: 'Point' as const, coordinates: [poi.lng, poi.lat] },
        })),
      });
    };
    if (ready.current) apply();
    else map.current.once('load', apply);
  }, [data, layers, visiblePois, reports, setData]);

  // La mappa deve sapere quale parte di se' e' coperta dall'interfaccia. Questo
  // effetto precede le inquadrature, che partono da questi margini: passarli
  // anche a `fitBounds` li conterebbe due volte e sul telefono, dove il foglio
  // copre mezza mappa, l'inquadratura fallirebbe.
  useEffect(() => {
    if (isLoaded) map.current?.setPadding(viewportPadding);
  }, [viewportPadding, isLoaded]);

  // Evidenziare una linea porta la mappa sulla sua estensione.
  // L'opacita' dei livelli e' gestita dall'effetto di messa in evidenza piu'
  // sotto, che tiene conto anche del percorso attivo.
  useEffect(() => {
    const instance = map.current;
    if (!instance || !isLoaded) return;
    if (!highlightedLineId || !data || zoomToHighlighted === false) return;

    const feature = data.linesGeoJson.features.find(
      (f) => f.properties.lineId === highlightedLineId,
    );
    if (!feature) return;

    const coordinates =
      feature.geometry.type === 'MultiLineString'
        ? (feature.geometry.coordinates as LngLat[][]).flat()
        : (feature.geometry.coordinates as LngLat[]);
    const bounds = boundsOf(coordinates);
    if (bounds) {
      instance.fitBounds(bounds, { maxZoom: 15, duration: 700 });
    }
  }, [highlightedLineId, data, zoomToHighlighted, viewportPadding, isLoaded]);

  // Percorso attivo e alternative
  useEffect(() => {
    if (!map.current) return;
    const apply = (): void => {
      setData(SOURCE.alternatives, {
        type: 'FeatureCollection',
        features: otherRoutes
          .filter((r) => r.id !== route?.id && r.geometry.length > 1)
          .map((r) => ({
            type: 'Feature' as const,
            properties: { id: r.id, label: `${r.durationMinutes} min` },
            geometry: { type: 'LineString' as const, coordinates: r.geometry },
          })),
      });

    };
    if (ready.current) apply();
    else map.current.once('load', apply);
  }, [route, otherRoutes, setData]);

  // Il tratto gia' fatto si aggiorna a passi: rifarlo a ogni punto GPS, su un
  // telefono lento, non lascia alla mappa il tempo di disegnarlo.
  const drawnMeters = Math.floor(traveledMeters / DONE_STEP_METERS) * DONE_STEP_METERS;
  useEffect(() => {
    if (!isLoaded) return;
    const { ahead, done } = routeFeatures(route, drawnMeters);
    setData(SOURCE.route, ahead);
    setData(SOURCE.done, done);
  }, [route, drawnMeters, isLoaded, setData]);

  /*
   * Messa in evidenza del percorso consigliato.
   *
   * Tre effetti combinati, tutti a tempo:
   *   1. la rete e i POI vengono attenuati, così il percorso non si confonde
   *      con le linee che ha appena percorso;
   *   2. un lampo iniziale di circa un secondo segnala il percorso appena
   *      calcolato;
   *   3. dopo il lampo resta una pulsazione lenta dell'alone e un tratteggio
   *      che scorre nel verso di marcia.
   *
   * L'animazione viene disattivata durante la guida e se il sistema chiede
   * meno movimento.
   */
  useEffect(() => {
    const instance = map.current;
    if (!instance || !isLoaded || !instance.getLayer('route-glow')) return;

    const hasRoute = Boolean(route && route.geometry.length > 1);
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // 1. attenuazione del contorno
    const dim = hasRoute ? 0.28 : 1;
    for (const id of LINE_LAYERS) {
      if (!instance.getLayer(id)) continue;
      instance.setPaintProperty(
        id,
        'line-opacity',
        highlightedLineId
          ? ['case', ['==', ['get', 'lineId'], highlightedLineId], 1, 0.18]
          : dim,
      );
    }
    // I punti di interesse restano leggibili: arretrano appena, perche'
    // servono proprio mentre si guarda il percorso (fontanelle, ostacoli).
    const poiDim = hasRoute ? 0.85 : 1;
    const POI_OPACITY: [string, string][] = [
      ['poi-points', 'circle-opacity'],
      ['poi-glyph', 'icon-opacity'],
      ['poi-clusters', 'circle-opacity'],
      ['poi-cluster-count', 'text-opacity'],
    ];
    for (const [id, property] of POI_OPACITY) {
      if (!instance.getLayer(id)) continue;
      instance.setPaintProperty(id, property, poiDim);
      if (property === 'circle-opacity') {
        instance.setPaintProperty(id, 'circle-stroke-opacity', poiDim);
      }
    }

    if (!hasRoute) {
      instance.setPaintProperty('route-glow', 'line-opacity', 0);
      return;
    }

    // In marcia l'occhio va sulla strada, e un'animazione continua occuperebbe
    // il telefono proprio mentre deve spostare la mappa.
    if (reduceMotion || cyclist) {
      instance.setPaintProperty('route-glow', 'line-opacity', 0.35);
      return;
    }

    // 2 e 3. lampo iniziale, poi pulsazione e tratteggio in movimento
    const DASH_STEPS: [number, number, number][] = [
      [0, 4, 3],
      [1, 4, 2],
      [2, 4, 1],
      [3, 4, 0],
      [0, 1, 3, 3] as unknown as [number, number, number],
      [0, 2, 3, 2] as unknown as [number, number, number],
      [0, 3, 3, 1] as unknown as [number, number, number],
    ];
    const FLASH_MS = 1100;
    const PULSE_MS = 2600;

    const start = performance.now();
    let frame = 0;
    let lastDash = -1;

    const tick = (now: number): void => {
      if (!instance.getLayer('route-glow')) return;
      const elapsed = now - start;

      const flash = elapsed < FLASH_MS ? 1 - elapsed / FLASH_MS : 0;
      const pulse = 0.22 + 0.16 * (1 + Math.sin((elapsed / PULSE_MS) * Math.PI * 2)) * 0.5;
      instance.setPaintProperty('route-glow', 'line-opacity', Math.min(0.95, pulse + flash * 0.6));

      if (instance.getLayer('route-flow')) {
        const step = Math.floor(elapsed / 90) % DASH_STEPS.length;
        if (step !== lastDash) {
          lastDash = step;
          instance.setPaintProperty('route-flow', 'line-dasharray', DASH_STEPS[step]);
        }
      }

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [route, highlightedLineId, isLoaded, cyclist]);

  // Origine / destinazione
  useEffect(() => {
    if (!map.current) return;
    const apply = (): void => {
      const features: GeoJSON.Feature[] = [];
      if (origin && showOrigin) {
        features.push({
          type: 'Feature',
          properties: { color: '#2447a8', role: 'origin' },
          geometry: { type: 'Point', coordinates: [origin.lng, origin.lat] },
        });
      }
      if (destination) {
        features.push({
          type: 'Feature',
          properties: { color: '#c8102e', role: 'destination' },
          geometry: { type: 'Point', coordinates: [destination.lng, destination.lat] },
        });
      }
      setData(SOURCE.endpoints, { type: 'FeatureCollection', features });
    };
    if (ready.current) apply();
    else map.current.once('load', apply);
  }, [origin, destination, showOrigin, setData]);

  // Posizione utente
  const point = useMemo<LngLat | null>(
    () => displayPosition ?? (userPosition ? [userPosition.lng, userPosition.lat] : null),
    [displayPosition, userPosition],
  );
  const hasCyclist = useCyclist(map, isLoaded, { enabled: cyclist, point, course, speed });
  useEffect(() => {
    if (!isLoaded) return;
    // Un solo segno di posizione: niente alone di precisione, che con la
    // posizione agganciata al percorso appariva come un secondo pallino.
    const isDot = point !== null && !hasCyclist;
    setData(
      SOURCE.user,
      isDot
        ? {
            type: 'FeatureCollection',
            features: [
              { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: point } },
            ],
          }
        : EMPTY_FC,
    );
  }, [point, hasCyclist, isLoaded, setData]);

  // Inquadratura
  useEffect(() => {
    if (!isLoaded || !fitTo) return;
    map.current?.fitBounds(fitTo, { maxZoom: 16, duration: 600 });
  }, [fitTo, viewportPadding, isLoaded]);

  const { isFollowing, recenter } = useFollowCamera(map, isLoaded, {
    enabled: followUser,
    point,
    bearing,
  });

  useEffect(
    () => () => {
      popup.current?.remove();
    },
    [],
  );

  return (
    <>
      <div
        ref={container}
        className="map-root"
        role="application"
        aria-label="Mappa della Bicipolitana di Pesaro"
      />
      {followUser && !isFollowing ? (
        <button type="button" className="btn btn--primary btn--sm map-recenter" onClick={recenter}>
          <Icon name="locate" size={20} />
          Ricentra
        </button>
      ) : null}
    </>
  );
}
