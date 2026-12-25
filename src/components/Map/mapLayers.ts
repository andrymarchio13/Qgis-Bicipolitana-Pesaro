/** Sorgenti e livelli della mappa geografica, dal basso verso l'alto. */
import type maplibregl from 'maplibre-gl';

import { MAP_LABEL_FONT } from '../../config';
import type { LinePattern } from '../../config/lineStyle';
import { CYCLIST_ICON_ID } from './cyclistMarker';

export const SOURCE = {
  lines: 'bicipolitana-lines',
  cycle: 'cycle-roads',
  pois: 'pois',
  reports: 'user-reports',
  route: 'route',
  done: 'route-done',
  alternatives: 'route-alternatives',
  endpoints: 'endpoints',
  user: 'user-position',
};

export const EMPTY_FC = { type: 'FeatureCollection' as const, features: [] };

/** Trame bianche delle linee; `dash` e' in multipli dello spessore. */
const LINE_OVERLAYS: { pattern: LinePattern; width: number; dash?: number[] }[] = [
  { pattern: 'filetto', width: 2.2 },
  { pattern: 'tratti', width: 2.4, dash: [4, 3.2] },
  { pattern: 'punti', width: 3.6, dash: [0, 3] },
];

/** Livelli su cui agisce la messa in evidenza di una linea. */
export const LINE_LAYERS = ['lines-halo', 'lines', ...LINE_OVERLAYS.map((o) => `lines-${o.pattern}`)];

function addSources(instance: maplibregl.Map): void {
  instance.addSource(SOURCE.cycle, { type: 'geojson', data: EMPTY_FC });
  instance.addSource(SOURCE.lines, { type: 'geojson', data: EMPTY_FC });
  instance.addSource(SOURCE.alternatives, { type: 'geojson', data: EMPTY_FC });
  instance.addSource(SOURCE.done, { type: 'geojson', data: EMPTY_FC });
  instance.addSource(SOURCE.route, { type: 'geojson', data: EMPTY_FC });
  instance.addSource(SOURCE.endpoints, { type: 'geojson', data: EMPTY_FC });
  instance.addSource(SOURCE.user, { type: 'geojson', data: EMPTY_FC });
  instance.addSource(SOURCE.pois, {
    type: 'geojson',
    data: EMPTY_FC,
    cluster: true,
    clusterRadius: 46,
    clusterMaxZoom: 14,
  });

  // Le segnalazioni non vengono raggruppate: sono poche e ognuna e' un
  // fatto a se', nasconderle dentro un numero le renderebbe inutili.
  instance.addSource(SOURCE.reports, { type: 'geojson', data: EMPTY_FC });
}

function addNetworkLayers(instance: maplibregl.Map): void {
  // Rete ciclabile OSM di supporto
  instance.addLayer({
    id: 'cycle-roads',
    type: 'line',
    source: SOURCE.cycle,
    paint: {
      'line-color': '#5b6785',
      'line-width': 1.5,
      'line-dasharray': [2, 2],
      'line-opacity': 0.55,
    },
  });

  /*
   * Le linee portano sulla mappa lo stesso codice dello schema: contorno piu'
   * scuro, colore, trama bianca e sigla.
   */
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
  instance.addLayer({
    id: 'lines-halo',
    type: 'line',
    source: SOURCE.lines,
    layout: round,
    paint: {
      'line-color': ['get', 'edge'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4, 16, 9.5],
    },
  });
  instance.addLayer({
    id: 'lines',
    type: 'line',
    source: SOURCE.lines,
    layout: round,
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 16, 8],
    },
  });
  for (const { pattern, width, dash } of LINE_OVERLAYS) {
    instance.addLayer({
      id: `lines-${pattern}`,
      type: 'line',
      source: SOURCE.lines,
      filter: ['==', ['get', 'pattern'], pattern],
      layout: { 'line-cap': pattern === 'punti' ? 'round' : 'butt', 'line-join': 'round' },
      paint: {
        'line-color': '#ffffff',
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, width / 2.4, 16, width],
        ...(dash ? { 'line-dasharray': dash } : {}),
      },
    });
  }
  instance.addLayer({
    id: 'lines-label',
    type: 'symbol',
    source: SOURCE.lines,
    minzoom: 12,
    layout: {
      'symbol-placement': 'line',
      'icon-image': ['concat', 'line-', ['get', 'lineId']],
      'icon-size': 0.8,
      'icon-rotation-alignment': 'viewport',
      'symbol-spacing': 240,
    },
  });
}

function addRouteLayers(instance: maplibregl.Map): void {
  // --- Percorsi -----------------------------------------------------
  /*
   * Le alternative restano dietro al percorso scelto, ma devono essere
   * visibili: erano disegnate al 35% di opacita' in grigio, cioe' quasi
   * indistinguibili dallo sfondo della mappa, e chi guardava concludeva
   * che il percorso trovato fosse uno solo.
   *
   * Ora sono tratteggiate — il tratteggio dice "non e' questo il percorso
   * attivo" senza doverle spegnere — con un bordo chiaro che le stacca
   * dalle strade sottostanti.
   */
  instance.addLayer({
    id: 'alternatives-casing',
    type: 'line',
    source: SOURCE.alternatives,
    layout: { 'line-cap': 'butt', 'line-join': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.7 },
  });
  instance.addLayer({
    id: 'alternatives',
    type: 'line',
    source: SOURCE.alternatives,
    layout: { 'line-cap': 'butt', 'line-join': 'round' },
    paint: {
      'line-color': '#64748b',
      'line-width': 4,
      'line-opacity': 0.9,
      'line-dasharray': [2.5, 1.6],
    },
  });
  /*
   * Corsia di tocco: la linea disegnata e' larga quattro pixel, che su
   * schermo tattile non si centrano. Questa e' trasparente e larga
   * abbastanza da poterci puntare il dito.
   */
  instance.addLayer({
    id: 'alternatives-hit',
    type: 'line',
    source: SOURCE.alternatives,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#000000', 'line-width': 22, 'line-opacity': 0 },
  });
  // Strada gia' fatta: resta come traccia, ma non si confonde con quella
  // che manca nemmeno dove il percorso ripassa vicino a se stesso.
  instance.addLayer({
    id: 'route-done',
    type: 'line',
    source: SOURCE.done,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#8a94ab',
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 16, 6],
      'line-opacity': 0.55,
    },
  });
  // Alone luminoso: sfocato e pulsante, e' cio' che stacca il percorso
  // dal resto della rete anche dove i colori coincidono.
  instance.addLayer({
    id: 'route-glow',
    type: 'line',
    source: SOURCE.route,
    filter: ['!=', ['get', 'mode'], 'piedi'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, 16, 16, 30],
      'line-blur': 12,
      'line-opacity': 0,
    },
  });
  instance.addLayer({
    id: 'route-casing',
    type: 'line',
    source: SOURCE.route,
    filter: ['!=', ['get', 'mode'], 'piedi'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#ffffff',
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, 9, 16, 15],
    },
  });
  instance.addLayer({
    id: 'route',
    type: 'line',
    source: SOURCE.route,
    filter: ['!=', ['get', 'mode'], 'piedi'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, 5, 16, 10],
    },
  });
  /*
   * Collegamenti fuori rete: uniscono il punto scelto alla rete coperta dai
   * dati, o direttamente i due punti quando la rete non li collega. Restano
   * tratteggiati perche' non sono percorsi calcolati sui dati del progetto,
   * ma il tratteggio dice anche come si percorrono.
   *
   * A piedi: punteggiato tondo e fitto, sottile — il passo.
   * In bicicletta: trattini lunghi e linea piu' spessa, del grigio della
   * viabilita' ordinaria. Con lo stesso punteggiato di prima un raccordo di
   * dodici chilometri sembrava una camminata di due ore, che non e' cio'
   * che il calcolo dice ne' cio' che qualcuno farebbe.
   */
  instance.addLayer({
    id: 'route-walk-casing',
    type: 'line',
    source: SOURCE.route,
    filter: ['==', ['get', 'mode'], 'piedi'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#ffffff',
      'line-width': [
        'interpolate',
        ['linear'],
        ['zoom'],
        11,
        ['case', ['==', ['get', 'transport'], 'bici'], 9, 7],
        16,
        ['case', ['==', ['get', 'transport'], 'bici'], 14, 11],
      ],
    },
  });
  instance.addLayer({
    id: 'route-walk',
    type: 'line',
    source: SOURCE.route,
    filter: ['all', ['==', ['get', 'mode'], 'piedi'], ['!=', ['get', 'transport'], 'bici']],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 16, 6],
      'line-dasharray': [0, 1.9],
    },
  });
  instance.addLayer({
    id: 'route-ride',
    type: 'line',
    source: SOURCE.route,
    filter: ['all', ['==', ['get', 'mode'], 'piedi'], ['==', ['get', 'transport'], 'bici']],
    layout: { 'line-cap': 'butt', 'line-join': 'round' },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4.5, 16, 9],
      'line-dasharray': [2.2, 1.4],
    },
  });
  // Tratteggio bianco che scorre nel verso di marcia: mostra la direzione
  // senza aggiungere simboli sulla mappa.
  instance.addLayer({
    id: 'route-flow',
    type: 'line',
    source: SOURCE.route,
    filter: ['!=', ['get', 'mode'], 'piedi'],
    layout: { 'line-cap': 'butt', 'line-join': 'round' },
    paint: {
      'line-color': '#ffffff',
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 16, 5],
      'line-opacity': 0.9,
      'line-dasharray': [0, 4, 3],
    },
  });
}

function addPoiLayers(instance: maplibregl.Map): void {
  // --- POI ----------------------------------------------------------
  instance.addLayer({
    id: 'poi-clusters',
    type: 'circle',
    source: SOURCE.pois,
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': '#2447a8',
      'circle-radius': ['step', ['get', 'point_count'], 16, 10, 21, 25, 26],
      'circle-stroke-width': 3,
      'circle-stroke-color': '#ffffff',
    },
  });
  instance.addLayer({
    id: 'poi-cluster-count',
    type: 'symbol',
    source: SOURCE.pois,
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-size': 13,
      'text-font': MAP_LABEL_FONT,
      'text-allow-overlap': true,
    },
    paint: { 'text-color': '#ffffff' },
  });
  // Pastiglia bianca dietro l'icona: rende il simbolo leggibile su
  // qualsiasi sfondo e mantiene un'area di tocco ampia.
  instance.addLayer({
    id: 'poi-points',
    type: 'circle',
    source: SOURCE.pois,
    filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-color': '#ffffff',
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 6, 14, 12, 17, 15],
      'circle-stroke-width': 2.5,
      'circle-stroke-color': ['get', 'markerColor'],
    },
  });
  instance.addLayer({
    id: 'poi-glyph',
    type: 'symbol',
    source: SOURCE.pois,
    filter: ['!', ['has', 'point_count']],
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.45, 14, 0.7, 17, 0.95],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  });
}

function addReportLayers(instance: maplibregl.Map): void {
  /*
   * Segnalazioni di chi usa l'app.
   *
   * Devono distinguersi a colpo d'occhio dai punti del GeoPackage: qui
   * la pastiglia e' colorata e non bianca, e sotto c'e' un alone chiaro.
   * Un dato scritto da una persona ieri non deve poter essere scambiato
   * per un rilievo del progetto.
   */
  instance.addLayer({
    id: 'report-halo',
    type: 'circle',
    source: SOURCE.reports,
    paint: {
      'circle-color': ['get', 'color'],
      'circle-opacity': 0.18,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 10, 14, 18, 17, 24],
    },
  });
  instance.addLayer({
    id: 'report-points',
    type: 'circle',
    source: SOURCE.reports,
    paint: {
      'circle-color': ['get', 'color'],
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 6, 14, 12, 17, 15],
      'circle-stroke-width': 2.5,
      'circle-stroke-color': '#ffffff',
      // Una segnalazione vecchia sbiadisce: e' ancora li', ma dichiara
      // di essere da verificare anche prima che la si apra.
      'circle-opacity': ['case', ['get', 'stale'], 0.55, 1],
    },
  });
  instance.addLayer({
    id: 'report-glyph',
    type: 'symbol',
    source: SOURCE.reports,
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.4, 14, 0.62, 17, 0.85],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  });
}

function addPositionLayers(instance: maplibregl.Map): void {
  // Origine / destinazione
  instance.addLayer({
    id: 'endpoints',
    type: 'circle',
    source: SOURCE.endpoints,
    paint: {
      'circle-color': ['get', 'color'],
      'circle-radius': 8,
      'circle-stroke-width': 3,
      'circle-stroke-color': '#ffffff',
    },
  });

  /*
   * Posizione utente. Due rappresentazioni sulla stessa sorgente: il
   * pallino sulla mappa normale, dove non c'e' una marcia in corso, e il
   * ciclista animato in navigazione. Il filtro sceglie quale disegnare,
   * cosi' non se ne vedono mai due sovrapposti.
   */
  instance.addLayer({
    id: 'user-dot',
    type: 'circle',
    source: SOURCE.user,
    filter: ['all', ['==', ['get', 'kind'], 'position'], ['!=', ['get', 'rider'], true]],
    paint: {
      'circle-color': '#2447a8',
      'circle-radius': 8,
      'circle-stroke-width': 3,
      'circle-stroke-color': '#ffffff',
    },
  });

  instance.addLayer({
    id: 'user-cyclist',
    type: 'symbol',
    source: SOURCE.user,
    filter: ['all', ['==', ['get', 'kind'], 'position'], ['==', ['get', 'rider'], true]],
    layout: {
      'icon-image': CYCLIST_ICON_ID,
      'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.7, 16, 1, 19, 1.15],
      'icon-rotate': ['get', 'course'],
      // Gira con la mappa, altrimenti indicherebbe una direzione sbagliata,
      // ma non si corica con essa: schiacciata non si leggerebbe piu'.
      'icon-rotation-alignment': 'map',
      'icon-pitch-alignment': 'viewport',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  });
}

function addRouteLabels(instance: maplibregl.Map): void {
  /*
   * Tempo stimato di ogni alternativa, scritto sulla linea.
   *
   * Sta in fondo all'elenco dei livelli perche' il testo deve restare
   * leggibile sopra qualsiasi cosa passi li' sotto. Senza il tempo, due
   * linee tratteggiate parallele non dicono perche' si dovrebbe
   * preferire l'una o l'altra.
   */
  instance.addLayer({
    id: 'alternatives-label',
    type: 'symbol',
    source: SOURCE.alternatives,
    minzoom: 11,
    layout: {
      'symbol-placement': 'line-center',
      'text-field': ['get', 'label'],
      'text-font': MAP_LABEL_FONT,
      'text-size': 12,
      'text-allow-overlap': false,
    },
    paint: {
      'text-color': '#334155',
      'text-halo-color': '#ffffff',
      'text-halo-width': 2,
    },
  });
}

export function installLayers(instance: maplibregl.Map): void {
  addSources(instance);
  addNetworkLayers(instance);
  addRouteLayers(instance);
  addPoiLayers(instance);
  addReportLayers(instance);
  addPositionLayers(instance);
  addRouteLabels(instance);
}
