/**
 * Router ciclabile della Bicipolitana.
 *
 * Due livelli, uniti in un solo grafo planarizzato costruito offline:
 *   1. grafo della Bicipolitana;
 *   2. connessioni verso la rete ciclabile/stradale OSM.
 *
 * Il calcolo avviene interamente nel browser: nessuna chiamata di rete, nessuna
 * chiave API, nessun servizio esterno da cui dipendere. Un punto scelto fuori
 * dalla rete non viene rifiutato: viene raccordato al grafo con un tratto a
 * piedi dichiarato, non con un percorso calcolato da un servizio terzo.
 */
import {
  BUSY_ROAD_ESCAPE_LADDER,
  BUSY_ROAD_WARNING_METERS,
  CONNECTOR_RIDE_COLOR,
  CONNECTOR_RIDE_THRESHOLD_METERS,
  CYCLING_SPEED_KMH,
  DEFAULT_PROFILE_ORDER,
  LAST_METERS,
  LEAD_ROUTE_MAX_DETOUR,
  LAST_METERS_MAX_DETOUR,
  MAX_ROUTE_ALTERNATIVES,
  REROUTE_ATTACH_MAX_EXTRA_SECONDS,
  REROUTE_ATTACH_TOLERANCE_METERS,
  REROUTE_RIDING_TOLERANCE_METERS,
  RIDING_BUSY_FACTOR,
  RIDING_BUSY_METERS,
  RIDING_BUSY_TURN_BACK_FACTOR,
  ROUTE_ALTERNATIVE_PENALTIES,
  ROUTE_DUPLICATE_THRESHOLD,
  ROUTE_SIMILARITY_THRESHOLD,
  ROUTE_VARIANT_MAX_BUSY_EXCESS_METERS,
  ROUTE_VARIANT_MAX_DETOUR,
  ROUTING_PROFILES,
  WALKING_SPEED_KMH,
  WALK_COLOR,
  WALK_LEG_MIN_METERS,
  WALK_ONLY_ALWAYS_METERS,
  WALK_ONLY_MAX_METERS,
  WALK_ONLY_MIN_CONNECTOR_SHARE,
  WALK_ONLY_MIN_DETOUR,
  WALK_ONLY_MIN_DETOUR_OFF_NETWORK,
} from '../../config';
import type {
  LightingSpan,
  Line,
  LngLat,
  Route,
  RouteInstruction,
  RouteSegment,
  RouteStep,
  RouteWarning,
  RoutingProfileId,
} from '../../types';
import { summarizeSurfaces } from '../surface';
import { haversine, lineLength } from '../../utils/geo';
import { findPath, type BusyRoadPolicy, type SearchStep } from './astar';
import { attachEndpoints, isWalkEdge, type AttachedGraph } from './attach';
import { turnBackCost, type Departure } from './departure';
import { busyRoadLabel, isBusyRoad } from './busy';
import type { RoutingGraphIndex } from './graph';
import { arrivalText, buildInstructions, buildSegments } from './instructions';

export class RoutingError extends Error {
  readonly code:
    | 'origin-unreachable'
    | 'destination-unreachable'
    | 'no-path'
    | 'same-point'
    | 'graph-missing';

  constructor(code: RoutingError['code'], message: string) {
    super(message);
    this.name = 'RoutingError';
    this.code = code;
  }
}

export interface RouteRequest {
  origin: LngLat;
  destination: LngLat;
  destinationLabel?: string | null;
  profiles?: RoutingProfileId[];
  /** Linea da preferire esplicitamente ("Usa questa linea"). */
  preferredLineId?: string | null;
  /**
   * Quanti percorsi restituire al massimo. Il ricalcolo in navigazione ne
   * chiede uno: cercarne altri mentre si pedala e' lavoro buttato.
   */
  maxAlternatives?: number;
  /** Verso di marcia di chi sta gia' pedalando: serve solo al ricalcolo. */
  departure?: Departure;
  /** Quanto piu' lontana puo' essere un'altra strada da cui partire, in metri. */
  originToleranceMeters?: number;
}

/** Orienta la geometria dell'arco nel verso di marcia. */
function orientedCoordinates(step: SearchStep): LngLat[] {
  const coords = step.edge.g;
  return step.reversed ? [...coords].reverse() : [...coords];
}

function toRouteSteps(steps: SearchStep[]): RouteStep[] {
  return steps.map((step) => {
    const coordinates = orientedCoordinates(step);
    return {
      edge: step.edge,
      coordinates,
      distanceMeters: step.edge.d,
      durationSeconds: step.edge.t,
    };
  });
}

function assembleGeometry(steps: RouteStep[]): LngLat[] {
  const geometry: LngLat[] = [];
  for (const step of steps) {
    if (geometry.length === 0) geometry.push(...step.coordinates);
    else geometry.push(...step.coordinates.slice(1));
  }
  return geometry;
}

/**
 * Illuminazione dichiarata lungo il percorso, tratto per tratto.
 *
 * I tratti a piedi entrano come "non dichiarato": sono raccordi calcolati per
 * la singola richiesta, non archi dei dati, e nessuno ha mai detto se quella
 * strada abbia i lampioni.
 *
 * Tratti consecutivi con lo stesso stato vengono uniti: quel che interessa
 * e' "due chilometri senza illuminazione dichiarata", non trecento archi.
 */
function collectLighting(
  steps: RouteStep[],
  startWalkSeconds: number,
  startWalkMeters: number,
  endWalkSeconds: number,
  endWalkMeters: number,
): LightingSpan[] {
  const spans: LightingSpan[] = [];
  let elapsed = 0;

  const push = (durationSeconds: number, distanceMeters: number, lit: boolean | null): void => {
    if (durationSeconds <= 0 && distanceMeters <= 0) return;
    const last = spans[spans.length - 1];
    if (last && last.lit === lit) {
      last.durationSeconds += durationSeconds;
      last.distanceMeters += distanceMeters;
    } else {
      spans.push({ fromSeconds: elapsed, durationSeconds, distanceMeters, lit });
    }
    elapsed += durationSeconds;
  };

  push(startWalkSeconds, startWalkMeters, null);
  for (const step of steps) {
    const lit = step.edge.lt === undefined ? null : step.edge.lt === 1;
    push(step.durationSeconds, step.distanceMeters, lit);
  }
  push(endWalkSeconds, endWalkMeters, null);

  return spans;
}

/**
 * Avvisi sul percorso. Riguardano solo cio' che i dati dichiarano davvero
 * lungo la strada — barriere, obbligo di scendere — non la struttura del
 * percorso: il tratto a piedi si spiega da se' con il tratteggio, la sua
 * distanza e la sua istruzione, e non ha bisogno di un avviso.
 */
function collectWarnings(steps: RouteStep[]): RouteWarning[] {
  const warnings: RouteWarning[] = [];
  const blocked = steps.filter((s) => s.edge.bk);
  const dismount = steps.filter((s) => s.edge.dm);
  const obstacles = new Set<string>();
  for (const step of steps) for (const id of step.edge.o ?? []) obstacles.add(id);

  if (blocked.length > 0) {
    warnings.push({
      type: 'blocked',
      message:
        `Il percorso passa vicino a ${blocked.length} ` +
        `${blocked.length === 1 ? 'barriera segnalata' : 'barriere segnalate'} come ` +
        'non transitabili in bicicletta secondo i dati OSM.',
      location: blocked[0].coordinates[0],
    });
  }
  if (dismount.length > 0) {
    warnings.push({
      type: 'dismount',
      message:
        `In ${dismount.length} ${dismount.length === 1 ? 'punto' : 'punti'} i dati ` +
        'segnalano l’obbligo di scendere dalla bicicletta.',
      location: dismount[0].coordinates[0],
    });
  }
  /*
   * Strade a traffico intenso. Il calcolo prova prima a non toccarle affatto,
   * ma nei dati alcune sono l'unico collegamento esistente — un ponte sul
   * Foglia, un tratto di provinciale senza parallele — e in quel caso il
   * percorso ci passa per forza. Dichiararlo e' l'unica risposta onesta: chi
   * pedala decide se accettare quel tratto o cercarne un altro, invece di
   * trovarsi la statale sotto le ruote.
   */
  const busySteps = steps.filter((s) => isBusyRoad(s.edge));
  const busyMeters = busySteps.reduce((sum, s) => sum + s.distanceMeters, 0);
  if (busyMeters >= BUSY_ROAD_WARNING_METERS) {
    // I nomi rendono l'avviso verificabile: senza, resta un'impressione. Il
    // riferimento amministrativo viene prima del nome della via, perche' "SS746"
    // dice a colpo d'occhio di che strada si tratta.
    const nomi = [
      ...new Set(
        busySteps.map((s) => busyRoadLabel(s.edge)).filter((n): n is string => !!n),
      ),
    ];
    const elenco = nomi.slice(0, 2).join(', ');
    const altre = nomi.length > 2 ? ` e altre ${nomi.length - 2}` : '';
    warnings.push({
      type: 'traffico',
      message:
        `Il percorso segue ${Math.round(busyMeters)} m di strade a traffico intenso` +
        (elenco ? ` (${elenco}${altre})` : '') +
        '. Il calcolo le esclude sempre quando esiste un’alternativa: qui, nei ' +
        'dati, non ne esiste nessuna.',
      location: busySteps[0].coordinates[0],
    });
  }

  const unbuiltSteps = steps.filter((s) => s.edge.pj === 1);
  const unbuiltMeters = unbuiltSteps.reduce((sum, s) => sum + s.distanceMeters, 0);
  if (unbuiltMeters >= BUSY_ROAD_WARNING_METERS) {
    warnings.push({
      type: 'data',
      message:
        `Per ${Math.round(unbuiltMeters)} m la linea corre sulla strada con le auto: ` +
        'lì, nei dati, la ciclabile non risulta ancora realizzata.',
      location: unbuiltSteps[0].coordinates[0],
    });
  }

  const remaining = obstacles.size - blocked.length - dismount.length;
  if (remaining > 0) {
    warnings.push({
      type: 'obstacle',
      message:
        obstacles.size === 1
          ? 'Lungo il percorso è presente una barriera ciclabile rilevata nei dati.'
          : `Lungo il percorso sono presenti ${obstacles.size} barriere ciclabili rilevate nei dati.`,
    });
  }
  return warnings;
}

/**
 * Tratto di collegamento a piedi fra il punto scelto dall'utente e il punto in
 * cui il percorso calcolato entra in rete.
 *
 * Quel punto non e' piu' un incrocio: e' la proiezione sulla strada o sulla
 * linea piu' conveniente (vedi `attach.ts`), quindi il collegamento e' il
 * tratto piu' breve che serve davvero, non una camminata fino al primo nodo
 * del grafo. Resta in linea d'aria perche' il progetto non contiene una rete
 * pedonale: se il servizio pedonale opzionale e' attivo, viene ridisegnato
 * sulle strade dopo il calcolo (`walk.ts`).
 */
function walkingLeg(path: LngLat[], streetNames: string[] = []): RouteSegment | null {
  if (path.length < 2) return null;
  const distanceMeters = lineLength(path);
  if (distanceMeters < WALK_LEG_MIN_METERS) return null;
  /*
   * Sotto la soglia il raccordo si fa spingendo la bici — attraversare, uscire
   * da un cortile. Sopra, si pedala: proporre un'ora di cammino a chi ha una
   * bicicletta solo perche' i dati del progetto finiscono prima di casa sua
   * non e' una risposta.
   */
  const transport: 'piedi' | 'bici' =
    distanceMeters > CONNECTOR_RIDE_THRESHOLD_METERS ? 'bici' : 'piedi';
  const speed = transport === 'bici' ? CYCLING_SPEED_KMH : WALKING_SPEED_KMH;
  return {
    lineId: null,
    lineName: null,
    // Il colore dice come si percorre: viola il cammino, grigio la pedalata
    // sulla viabilita' ordinaria fuori dai dati del progetto.
    color: transport === 'bici' ? CONNECTOR_RIDE_COLOR : WALK_COLOR,
    kind: 'piedi',
    transport,
    distanceMeters,
    durationSeconds: (distanceMeters / 1000 / speed) * 3600,
    coordinates: path,
    streetNames,
  };
}

/** Testo dell'istruzione del raccordo, secondo come lo si percorre. */
const startConnectorText = (segment: RouteSegment): string =>
  segment.transport === 'bici'
    ? 'Raggiungi in bicicletta l’inizio del percorso ciclabile'
    : 'Raggiungi a piedi l’inizio del percorso ciclabile';

const endConnectorText = (segment: RouteSegment, destinationLabel: string | null): string =>
  segment.transport === 'bici'
    ? `Pedala fino ${toDestination(destinationLabel)}, fuori dalla rete del progetto`
    : `Prosegui a piedi fino ${toDestination(destinationLabel)}`;

const toDestination = (label: string | null): string =>
  label ? `a ${label}` : 'alla destinazione';

/** «Parti sulla Linea 1» in cima al percorso, «Immettiti sulla Linea 1» dopo un raccordo. */
const joinAfterConnector = (
  instruction: RouteInstruction,
): Pick<RouteInstruction, 'type' | 'text'> => ({
  type: 'enter-line',
  text:
    instruction.text === 'Parti'
      ? 'Immettiti sul percorso'
      : instruction.text.replace(/^Parti/, 'Immettiti'),
});

/** I due collegamenti a piedi, gia' orientati nel verso di marcia. */
interface WalkLegs {
  start: { path: LngLat[]; streetNames: string[] } | null;
  end: { path: LngLat[]; streetNames: string[] } | null;
}

function buildRoute(
  id: string,
  profileId: RoutingProfileId,
  searchSteps: SearchStep[],
  lines: Map<string, Line>,
  destinationLabel: string | null,
  walkLegs: WalkLegs,
  variant: { index: number } | null = null,
): Route {
  const profile = ROUTING_PROFILES[profileId];
  const steps = toRouteSteps(searchSteps);
  const ridden = assembleGeometry(steps);
  const cyclingSegments = buildSegments(steps, lines, '#16a34a');
  const cyclingInstructions = buildInstructions(steps, cyclingSegments, lines, destinationLabel);

  // I due tratti scoperti diventano segmenti a piedi espliciti.
  const startWalk = walkLegs.start
    ? walkingLeg(walkLegs.start.path, walkLegs.start.streetNames)
    : null;
  const endWalk = walkLegs.end ? walkingLeg(walkLegs.end.path, walkLegs.end.streetNames) : null;

  const segments: RouteSegment[] = [
    ...(startWalk ? [startWalk] : []),
    ...cyclingSegments,
    ...(endWalk ? [endWalk] : []),
  ];

  // La geometria completa unisce i tre pezzi senza ripetere i punti di giunzione.
  const geometry: LngLat[] = [
    ...(startWalk ? startWalk.coordinates.slice(0, -1) : []),
    ...ridden,
    ...(endWalk ? endWalk.coordinates.slice(1) : []),
  ];

  const startWalkMeters = startWalk?.distanceMeters ?? 0;
  const endWalkMeters = endWalk?.distanceMeters ?? 0;
  const walkingMeters = startWalkMeters + endWalkMeters;

  // Le istruzioni della parte in bici scalano della lunghezza del primo
  // tratto a piedi, così le progressive restano coerenti con la geometria.
  const instructions: RouteInstruction[] = [];
  if (startWalk) {
    instructions.push({
      index: 0,
      type: 'walk-start',
      text: startConnectorText(startWalk),
      transport: startWalk.transport,
      distanceMeters: startWalkMeters,
      durationSeconds: startWalk.durationSeconds,
      location: startWalk.coordinates[0],
      lineId: null,
      color: WALK_COLOR,
      streetName: null,
      offsetMeters: 0,
    });
  }
  for (const instruction of cyclingInstructions) {
    instructions.push({
      ...instruction,
      // Dopo un raccordo non si parte: si e' gia' in viaggio.
      ...(startWalk && instruction.type === 'start' ? joinAfterConnector(instruction) : {}),
      offsetMeters: instruction.offsetMeters + startWalkMeters,
    });
  }
  if (endWalk) {
    // L'arrivo si sposta in fondo, dopo il tratto a piedi.
    const arriveIndex = instructions.findIndex((i) => i.type === 'arrive');
    const arrive = arriveIndex >= 0 ? instructions.splice(arriveIndex, 1)[0] : null;
    instructions.push({
      index: instructions.length,
      type: 'walk-end',
      text: endConnectorText(endWalk, destinationLabel),
      transport: endWalk.transport,
      distanceMeters: endWalkMeters,
      durationSeconds: endWalk.durationSeconds,
      location: endWalk.coordinates[0],
      lineId: null,
      color: WALK_COLOR,
      streetName: null,
      offsetMeters: arrive?.offsetMeters ?? startWalkMeters,
    });
    if (arrive) {
      instructions.push({
        ...arrive,
        distanceMeters: 0,
        location: endWalk.coordinates[endWalk.coordinates.length - 1],
        offsetMeters: arrive.offsetMeters + endWalkMeters,
      });
    }
  }
  instructions.forEach((instruction, index) => {
    instruction.index = index;
  });

  const distanceMeters =
    steps.reduce((sum, s) => sum + s.distanceMeters, 0) + walkingMeters;
  const durationSeconds =
    steps.reduce((sum, s) => sum + s.durationSeconds, 0) +
    (startWalk?.durationSeconds ?? 0) +
    (endWalk?.durationSeconds ?? 0);
  const bicipolitanaMeters = steps
    .filter((s) => s.edge.k === 0)
    .reduce((sum, s) => sum + s.distanceMeters, 0);

  const linesUsed: string[] = [];
  for (const segment of segments) {
    if (segment.lineId && linesUsed[linesUsed.length - 1] !== segment.lineId) {
      linesUsed.push(segment.lineId);
    }
  }

  const obstacleIds = Array.from(
    new Set(steps.flatMap((s) => s.edge.o ?? [])),
  );

  return {
    id,
    profile: profileId,
    // Un percorso nato evitando i tratti gia' proposti non e' "piu' veloce"
    // ne' "piu' tranquillo": dichiararlo con l'etichetta del profilo da cui
    // e' uscito direbbe una cosa falsa su come e' stato scelto.
    profileLabel: variant ? `Alternativa ${variant.index}` : profile.label,
    profileIcon: variant ? 'shuffle' : profile.icon,
    isVariant: variant !== null,
    distanceMeters: Math.round(distanceMeters),
    durationSeconds: Math.round(durationSeconds),
    durationMinutes: Math.max(1, Math.round(durationSeconds / 60)),
    geometry,
    segments,
    instructions,
    linesUsed,
    bicipolitanaMeters: Math.round(bicipolitanaMeters),
    walkingMeters: Math.round(walkingMeters),
    bicipolitanaPercentage:
      distanceMeters > 0 ? Math.round((bicipolitanaMeters / distanceMeters) * 100) : 0,
    warnings: collectWarnings(steps),
    obstacleIds,
    surfaces: summarizeSurfaces([
      ...steps.map((s) => ({ surface: s.edge.sf, meters: s.distanceMeters })),
      // I raccordi fuori rete non hanno un fondo dichiarato: entrano fra i
      // metri su cui i dati non dicono nulla, non fra quelli asfaltati.
      { meters: walkingMeters },
    ]),
    lighting: collectLighting(
      steps,
      startWalk?.durationSeconds ?? 0,
      startWalkMeters,
      endWalk?.durationSeconds ?? 0,
      endWalkMeters,
    ),
    durationIsEstimate: true,
  };
}

/**
 * Come si percorre un collegamento diretto, secondo la sua lunghezza.
 *
 * Un cammino di qualche chilometro e' una cosa che si fa; uno di dodici no — e
 * mostrarlo come tale non descrive un viaggio che qualcuno farebbe davvero.
 * Oltre la soglia lo stesso collegamento resta, ma dichiarato per come si
 * percorre: in bicicletta, sulla viabilita' ordinaria fuori dai dati.
 */
export function transportForDistance(distanceMeters: number): 'piedi' | 'bici' {
  return distanceMeters > WALK_ONLY_MAX_METERS ? 'bici' : 'piedi';
}

/** Etichette del percorso diretto, secondo il mezzo con cui si percorre. */
const DIRECT_LABELS = {
  piedi: { id: 'piedi', label: 'A piedi', icon: 'footprints' },
  bici: { id: 'diretto', label: 'In bicicletta, fuori rete', icon: 'bike' },
} as const;

const directStartText = (
  transport: 'piedi' | 'bici',
  destinationLabel: string | null,
): string => {
  const meta = toDestination(destinationLabel);
  return transport === 'bici'
    ? `Pedala fino ${meta}, fuori dalla rete del progetto`
    : `Vai a piedi fino ${meta}`;
};

/**
 * Riscrive un percorso diretto secondo il mezzo con cui va percorso.
 *
 * Serve due volte: quando il percorso nasce, e di nuovo dopo che il tratto e'
 * stato ridisegnato sulle strade reali — li' la lunghezza cambia, e un
 * collegamento che in linea d'aria stava nei limiti del cammino puo' uscirne.
 */
export function withDirectTransport(route: Route, transport: 'piedi' | 'bici'): Route {
  const meta = DIRECT_LABELS[transport];
  const speed = transport === 'bici' ? CYCLING_SPEED_KMH : WALKING_SPEED_KMH;
  const color = transport === 'bici' ? CONNECTOR_RIDE_COLOR : WALK_COLOR;

  const segments = route.segments.map((segment) => ({
    ...segment,
    transport,
    color,
    durationSeconds: (segment.distanceMeters / 1000 / speed) * 3600,
  }));
  const durationSeconds = segments.reduce((sum, segment) => sum + segment.durationSeconds, 0);
  const distanceMeters = segments.reduce((sum, segment) => sum + segment.distanceMeters, 0);

  const instructions = route.instructions.map((instruction) =>
    instruction.type === 'walk-start'
      ? {
          ...instruction,
          text: directStartText(transport, route.destinationLabel ?? null),
          transport,
          color,
          durationSeconds,
        }
      : { ...instruction, color },
  );

  return {
    ...route,
    id: meta.id,
    profile: transport === 'bici' ? 'diretto' : 'piedi',
    profileLabel: meta.label,
    profileIcon: meta.icon,
    direct: true,
    onFoot: transport === 'piedi' ? true : undefined,
    segments,
    instructions,
    durationSeconds: Math.round(durationSeconds),
    durationMinutes: Math.max(1, Math.round(durationSeconds / 60)),
    // I metri fuori rete sono tutti: nessuno di questi e' un arco dei dati.
    walkingMeters: Math.round(distanceMeters),
    lighting: [{ fromSeconds: 0, durationSeconds, distanceMeters, lit: null }],
  };
}

/**
 * Percorso diretto fra i due punti, senza passare dalla rete.
 *
 * Serve dove la Bicipolitana non arriva, o non collega. Il calcolo aggancia
 * comunque i due estremi alla rete coperta dai dati, e fra due punti che
 * stanno entrambi fuori — le frazioni attorno a Pesaro — il giro che ne esce
 * puo' valere il triplo della distanza reale, per toccare poche centinaia di
 * metri di linea. Qui si dice l'altra cosa vera: fra quei due punti si va
 * dritti, e sono questi metri.
 *
 * Il mezzo lo decide la distanza: a piedi finche' e' un cammino che qualcuno
 * farebbe davvero, in bicicletta quando sono chilometri. Il tratto resta in
 * linea d'aria come tutti i collegamenti fuori rete: se il servizio opzionale
 * risponde, viene ridisegnato sulle strade dopo il calcolo (`walk.ts`).
 */
export function directRoute(
  origin: LngLat,
  destination: LngLat,
  destinationLabel: string | null,
): Route | null {
  const coordinates: LngLat[] = [origin, destination];
  const distanceMeters = lineLength(coordinates);
  if (distanceMeters < WALK_LEG_MIN_METERS) return null;

  const base: Route = {
    id: 'piedi',
    profile: 'piedi',
    profileLabel: 'A piedi',
    profileIcon: 'footprints',
    direct: true,
    destinationLabel,
    distanceMeters: Math.round(distanceMeters),
    durationSeconds: 0,
    durationMinutes: 1,
    geometry: coordinates,
    segments: [
      {
        lineId: null,
        lineName: null,
        color: WALK_COLOR,
        kind: 'piedi',
        transport: 'piedi',
        distanceMeters,
        durationSeconds: 0,
        coordinates,
        streetNames: [],
      },
    ],
    instructions: [
      {
        index: 0,
        type: 'walk-start',
        text: directStartText('piedi', destinationLabel),
        transport: 'piedi',
        distanceMeters,
        durationSeconds: 0,
        location: origin,
        lineId: null,
        color: WALK_COLOR,
        streetName: null,
        offsetMeters: 0,
      },
      {
        index: 1,
        type: 'arrive',
        text: arrivalText(destinationLabel),
        distanceMeters: 0,
        durationSeconds: 0,
        location: destination,
        lineId: null,
        color: WALK_COLOR,
        streetName: null,
        offsetMeters: distanceMeters,
      },
    ],
    linesUsed: [],
    bicipolitanaMeters: 0,
    walkingMeters: Math.round(distanceMeters),
    bicipolitanaPercentage: 0,
    /*
     * Sotto questo percorso non c'e' nessun arco dei dati: nessun ostacolo
     * dichiarato, nessuna strada trafficata, nessun fondo e nessun lampione di
     * cui il progetto sappia qualcosa. Lasciare gli elenchi vuoti e' l'unica
     * risposta onesta; l'illuminazione entra come "non dichiarata", che e'
     * esattamente cio' che i dati dicono.
     */
    warnings: [],
    obstacleIds: [],
    surfaces: summarizeSurfaces([{ meters: distanceMeters }]),
    lighting: [],
    durationIsEstimate: true,
  };

  return withDirectTransport(base, transportForDistance(distanceMeters));
}

/**
 * Separa i due collegamenti a piedi dalla parte pedalata.
 *
 * Il cammino e la pedalata escono da un'unica ricerca — e' cosi' che il
 * calcolo puo' preferire venti metri a piedi in piu' per entrare su una linea
 * invece che su una statale — ma nel percorso mostrato sono cose diverse:
 * hanno velocita', colore e istruzioni proprie.
 */
function splitWalkLegs(steps: SearchStep[]): { cycling: SearchStep[]; walk: WalkLegs } {
  const cycling = [...steps];
  const walk: WalkLegs = { start: null, end: null };

  if (cycling.length > 0 && isWalkEdge(cycling[0].edge)) {
    const step = cycling.shift() as SearchStep;
    walk.start = {
      path: orientedCoordinates(step),
      // Il nome della via e' quello del tratto su cui si entra in rete: e'
      // l'informazione che serve a chi cammina ("raggiungi via Tal dei Tali").
      streetNames: cycling[0]?.edge.n ? [cycling[0].edge.n] : [],
    };
  }

  if (cycling.length > 0 && isWalkEdge(cycling[cycling.length - 1].edge)) {
    const step = cycling.pop() as SearchStep;
    walk.end = {
      path: orientedCoordinates(step),
      streetNames: cycling[cycling.length - 1]?.edge.n
        ? [cycling[cycling.length - 1].edge.n as string]
        : [],
    };
  }

  return { cycling, walk };
}

/**
 * Quanto due percorsi si sovrappongono, come frazione di lunghezza in comune.
 *
 * Il confronto va fatto nei due versi e si tiene il valore piu' alto: un
 * percorso breve interamente contenuto in uno lungo condivide il 100% di se'
 * ma solo una parte dell'altro, e mostrarli entrambi sarebbe comunque
 * proporre due volte la stessa strada.
 */
function overlap(a: SearchStep[], b: SearchStep[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const fraction = (from: SearchStep[], to: SearchStep[]): number => {
    const ids = new Set(to.map((s) => s.edge.i));
    let shared = 0;
    let total = 0;
    for (const step of from) {
      total += step.edge.d;
      if (ids.has(step.edge.i)) shared += step.edge.d;
    }
    return total > 0 ? shared / total : 0;
  };
  return Math.max(fraction(a, b), fraction(b, a));
}

/** Metri percorsi su statali, provinciali e grandi arterie. */
function busyMeters(steps: SearchStep[]): number {
  let meters = 0;
  for (const step of steps) {
    if (isBusyRoad(step.edge)) meters += step.edge.d;
  }
  return meters;
}

/** Lunghezza complessiva di un cammino, in metri. */
function pathMeters(steps: SearchStep[]): number {
  let meters = 0;
  for (const step of steps) meters += step.edge.d;
  return meters;
}

/**
 * Ordine in cui le proposte vanno mostrate.
 *
 * Fra i percorsi pedalati vale la regola di sempre: la Bicipolitana in cima,
 * perche' e' la proposta che il progetto rivendica, e dietro gli altri per
 * tempo stimato. Perde il posto solo quando, per restare sulle linee, fa un
 * giro sproporzionato rispetto alla proposta piu' breve.
 *
 * Il percorso diretto — quello che unisce i due punti senza passare dalla
 * rete, a piedi o pedalando secondo la distanza — non appartiene a quel
 * gruppo, e trova il suo posto in due modi diversi a seconda di cosa lo ha
 * generato.
 *
 *   - Se il viaggio in bicicletta e' per lo piu' raccordo fuori rete, va
 *     davanti a tutti, e non per tempo: proprio sul tempo il confronto sarebbe
 *     falsato. Quei minuti valgono la velocita' della bicicletta su strade che
 *     il progetto non contiene, e sono la parte piu' lunga del viaggio; un
 *     giro che triplica la distanza reale riesce cosi' a dichiarare meno
 *     minuti di una camminata diretta, e verrebbe mostrato per primo — proprio
 *     il giro che la proposta a piedi esiste per evitare.
 *   - Se invece la rete c'e' e semplicemente gira, i minuti sono confrontabili
 *     e decidono loro: il cammino passa davanti solo se costa meno tempo della
 *     migliore proposta pedalata, altrimenti resta in fondo all'elenco come
 *     l'alternativa che e'.
 *
 * Serve anche dopo la rifinitura dei raccordi sulle strade reali (`walk.ts`):
 * li' le lunghezze cambiano — un raccordo in linea d'aria puo' raddoppiare — e
 * un ordine calcolato prima non descrive piu' i percorsi che si mostrano.
 */
export function orderRoutes(routes: Route[]): Route[] {
  const diretti = routes.filter((route) => route.direct);
  const pedalati = routes.filter((route) => !route.direct);

  // Il rango e' calcolato una volta per percorso: un confronto che risponde
  // "prima" a entrambi gli argomenti non e' un ordinamento.
  const shortest = Math.min(...pedalati.map((route) => route.distanceMeters));
  const rank = (route: Route): number =>
    route.profile === 'bicipolitana' &&
    !route.isVariant &&
    route.distanceMeters <= shortest * LEAD_ROUTE_MAX_DETOUR
      ? 0
      : 1;
  const ordinati = [...pedalati].sort(
    (a, b) => rank(a) - rank(b) || a.durationSeconds - b.durationSeconds,
  );

  if (diretti.length === 0) return ordinati;
  if (ordinati.length === 0) return diretti;

  const migliore = ordinati.reduce((a, b) => (a.distanceMeters <= b.distanceMeters ? a : b));
  const fuoriRete =
    migliore.distanceMeters > 0 ? migliore.walkingMeters / migliore.distanceMeters : 0;
  const davanti =
    fuoriRete >= WALK_ONLY_MIN_CONNECTOR_SHARE ||
    diretti.some((route) => route.durationSeconds < ordinati[0].durationSeconds);

  return davanti ? [...diretti, ...ordinati] : [...ordinati, ...diretti];
}

/** La strada accanto vale solo se fa risparmiare parecchio. */
const shorterIfWorth = (here: Route, nearby: Route): Route =>
  here.durationSeconds - nearby.durationSeconds > REROUTE_ATTACH_MAX_EXTRA_SECONDS ? nearby : here;

/**
 * La ripartenza, sapendo su che strada si e'. Su una strada a traffico intenso
 * proseguire fino alla prima uscita e' meglio che girarsi in mezzo alle auto.
 */
function departureOn(
  graph: AttachedGraph,
  departure: Departure | undefined,
): (Departure & { isBusy: boolean }) | null {
  if (!departure) return null;
  const road = graph.origin.attachments[0]?.edge;
  const isBusy = road !== undefined && isBusyRoad(road);
  const factor = isBusy ? RIDING_BUSY_TURN_BACK_FACTOR : 1;
  return {
    ...departure,
    turnBackPenaltySeconds: departure.turnBackPenaltySeconds * factor,
    isBusy,
  };
}

export class BicipolitanaRouter {
  constructor(
    private readonly index: RoutingGraphIndex,
    private readonly lines: Map<string, Line>,
  ) {}

  /**
   * Calcola una o piu' alternative fra origine e destinazione.
   * Le alternative troppo simili fra loro vengono scartate.
   */
  route(request: RouteRequest): Route[] {
    const { origin, destination } = request;

    if (haversine(origin, destination) < 30) {
      throw new RoutingError(
        'same-point',
        'Origine e destinazione coincidono: sei già sul posto.',
      );
    }

    /*
     * Il grafo viene ampliato per questa sola richiesta: origine e
     * destinazione si innestano sulla rete nel punto in cui la incontrano, non
     * al primo incrocio utile, e fra piu' innesti possibili sceglie il calcolo
     * del percorso — che vede insieme il cammino e la pedalata.
     */
    const attached = attachEndpoints(
      this.index,
      origin,
      destination,
      request.originToleranceMeters,
    );
    if (!attached.ok) {
      throw attached.side === 'origin'
        ? new RoutingError(
            'origin-unreachable',
            'Il punto di partenza è fuori dall’area coperta dai dati del progetto.',
          )
        : new RoutingError(
            'destination-unreachable',
            'La destinazione è fuori dall’area coperta dai dati del progetto.',
          );
    }
    const graph = attached.graph;

    const departure = departureOn(graph, request.departure);

    const profileIds = request.profiles ?? DEFAULT_PROFILE_ORDER;
    const maxAlternatives = Math.max(1, request.maxAlternatives ?? MAX_ROUTE_ALTERNATIVES);
    const results: Route[] = [];
    const accepted: SearchStep[][] = [];

    /*
     * "Usa questa linea": le altre linee della Bicipolitana vengono rese meno
     * convenienti, cosi' il calcolo preferisce quella chiesta senza che le
     * altre diventino impossibili.
     */
    const preferred = request.preferredLineId ?? null;
    const preferredPenalty = preferred
      ? graph.edges.filter((e) => e.k === 0 && e.l !== preferred).map((e) => e.i)
      : [];

    /**
     * Un tentativo di ricerca. `avoid` contiene gli archi gia' proposti dagli
     * altri percorsi: non sono vietati, solo resi piu' cari, altrimenti dove
     * la strada e' una sola non si troverebbe piu' nulla.
     */
    const attempt = (
      profileId: RoutingProfileId,
      avoid: Iterable<number>,
      penaltyFactor: number,
      busyRoads: BusyRoadPolicy,
      busyEscapeMeters?: number,
    ): { cycling: SearchStep[]; walk: WalkLegs } | null => {
      const penalisedEdges = new Set<number>([...preferredPenalty, ...avoid]);
      const found = findPath(graph, graph.origin.node, graph.destination.node, {
        profile: { ...ROUTING_PROFILES[profileId] },
        cyclingSpeedKmh: CYCLING_SPEED_KMH,
        penalisedEdges: penalisedEdges.size > 0 ? penalisedEdges : undefined,
        penaltyFactor: penalisedEdges.size > 0 ? penaltyFactor : undefined,
        busyRoads,
        busyEscapeMeters,
        busyAhead: departure?.isBusy
          ? { radiusMeters: RIDING_BUSY_METERS, factor: RIDING_BUSY_FACTOR }
          : undefined,
        extraCost: departure ? turnBackCost(graph.nodes, origin, departure) : undefined,
      });
      if (!found || found.steps.length === 0) return null;
      const split = splitWalkLegs(found.steps);
      return split.cycling.length > 0 ? split : null;
    };

    /**
     * Ricerca a gradini rispetto alle strade a traffico intenso.
     *
     * La Statale 746 e la Provinciale 423 non sono un itinerario ciclabile, e
     * un progetto che le propone come tale non descrive un percorso che
     * qualcuno farebbe davvero. Quindi si parte dal divieto pieno, e ogni
     * gradino successivo concede il meno possibile:
     *
     *   1. vietate, con il margine di uscita piu' stretto attorno ai due capi;
     *   2. vietate, allargando il margine finche' il percorso non esiste: serve
     *      ai punti che sulla rete ordinaria non hanno nessuno sbocco — a
     *      Chiusa di Ginestreto il nodo del grafo non ha un solo arco che non
     *      sia la SS746 — e tiene comunque la statale confinata ai primi metri,
     *      invece di riaprirla per tutto il viaggio;
     *   3. permesse ovunque a caro prezzo: l'ultima risorsa, quando fra i due
     *      punti non esiste proprio nient'altro. L'avviso lo dichiara.
     */
    const search = (
      profileId: RoutingProfileId,
      avoid: Iterable<number>,
      penaltyFactor: number,
    ): { cycling: SearchStep[]; walk: WalkLegs } | null => {
      for (const margine of BUSY_ROAD_ESCAPE_LADDER) {
        const trovato = attempt(profileId, avoid, penaltyFactor, 'forbid', margine);
        if (trovato) return trovato;
      }
      return attempt(profileId, avoid, penaltyFactor, 'penalise');
    };

    /** Registra un percorso se aggiunge davvero una strada diversa. */
    const accept = (
      profileId: RoutingProfileId,
      candidate: { cycling: SearchStep[]; walk: WalkLegs },
      variant: { index: number } | null,
    ): boolean => {
      const threshold = variant ? ROUTE_SIMILARITY_THRESHOLD : ROUTE_DUPLICATE_THRESHOLD;
      const tooSimilar = accepted.some(
        (other) => overlap(candidate.cycling, other) > threshold,
      );
      if (tooSimilar) return false;

      /*
       * Una variante deve restare lo stesso viaggio per un'altra strada. I
       * profili no: sono i criteri che l'utente ha scelto, e vanno mostrati
       * anche quando costano di piu' — e' il senso di chiedere "il piu'
       * sicuro". Le varianti invece nascono dalla ricerca stessa, e senza un
       * limite continuano a proporne finche' non finiscono le strade: le
       * ultime sono lunghi giri sulla viabilita' a scorrimento, cioe' proprio
       * cio' che l'applicazione dovrebbe evitare.
       */
      if (variant && accepted.length > 0) {
        const migliore = Math.min(...accepted.map(pathMeters));
        if (pathMeters(candidate.cycling) > migliore * ROUTE_VARIANT_MAX_DETOUR) return false;

        const trafficoMigliore = Math.min(...accepted.map(busyMeters));
        if (
          busyMeters(candidate.cycling) >
          trafficoMigliore + ROUTE_VARIANT_MAX_BUSY_EXCESS_METERS
        ) {
          return false;
        }
      }

      accepted.push(candidate.cycling);
      results.push(
        buildRoute(
          variant ? `${profileId}-alt-${variant.index}` : `${profileId}-${results.length}`,
          profileId,
          candidate.cycling,
          this.lines,
          request.destinationLabel ?? null,
          candidate.walk,
          variant,
        ),
      );
      return true;
    };

    // 1. Un percorso per profilo: sono i criteri dichiarati all'utente.
    for (const profileId of profileIds) {
      if (results.length >= maxAlternatives) break;
      const candidate = search(profileId, [], 1.6);
      if (candidate) accept(profileId, candidate, null);
    }

    /*
     * 2. Altre strade per lo stesso viaggio.
     *
     * I profili guardano lo stesso grafo con pesi diversi, ma dove esiste un
     * corridoio evidente ci finiscono tutti: a quel punto l'utente vede un
     * percorso solo e non ha nulla da scegliere. Qui si rifa' la ricerca
     * rendendo piu' cari i tratti gia' proposti — a penalita' crescente,
     * perche' una leggera ritrova quasi la stessa strada e una pesante manda
     * subito troppo lontano — finche' non si raggiunge il numero voluto.
     */
    const usedEdges = new Set<number>();
    for (const path of accepted) for (const step of path) usedEdges.add(step.edge.i);

    for (const penalty of ROUTE_ALTERNATIVE_PENALTIES) {
      if (results.length >= maxAlternatives) break;
      for (const profileId of profileIds) {
        if (results.length >= maxAlternatives) break;
        const candidate = search(profileId, usedEdges, penalty);
        if (!candidate) continue;
        const number = results.filter((r) => r.isVariant).length + 1;
        if (accept(profileId, candidate, { index: number })) {
          for (const step of candidate.cycling) usedEdges.add(step.edge.i);
        }
      }
    }

    if (results.length === 0) {
      /*
       * Nessun percorso ciclabile fra i due punti: i dati non contengono una
       * strada percorribile che li unisca — due tratti di rete scollegati fra
       * loro, un senso unico che chiude l'unico sbocco, un capo isolato.
       *
       * Dirlo e basta lascia chi guarda davanti a una mappa vuota e a un
       * messaggio, che non e' una risposta alla domanda "come ci arrivo".
       * Fra due punti a piedi si passa quasi sempre, e quel cammino il
       * progetto puo' mostrarlo: dichiarato per quello che e', senza tetto di
       * distanza — se sono dieci chilometri il percorso lo dice, e chi guarda
       * decide. Il tetto dei cinque chilometri vale per la proposta a piedi
       * messa *accanto* a un percorso ciclabile che esiste: qui non esiste.
       */
      const ripiego = directRoute(origin, destination, request.destinationLabel ?? null);
      if (ripiego) return [ripiego];
      throw new RoutingError(
        'no-path',
        'Non è stato trovato un percorso fra i due punti con i dati disponibili.',
      );
    }

    /*
     * 3. Andare a piedi, quando la rete obbliga a un giro sproporzionato.
     *
     * Fra due punti fuori dalla rete — le frazioni attorno a Pesaro — il
     * calcolo aggancia comunque la Bicipolitana, e per toccare poche centinaia
     * di metri di linea puo' proporre il triplo della distanza reale. La
     * proposta in bicicletta resta: accanto si mette quella a piedi, con i
     * metri che separano davvero i due punti, e la scelta la fa chi parte.
     *
     * La prima condizione e' sempre la stessa: i due punti devono essere
     * abbastanza vicini da poterli unire a piedi. Su un tratto corto tanto
     * basta — camminare e' un'alternativa che si valuta comunque, e l'ordine
     * per tempo la mettera' al posto che le spetta. Oltre quella distanza
     * servono due situazioni diverse, perche' il giro disastroso ha due cause
     * distinte.
     *
     *   - La rete non passa di li': meta' del viaggio e' raccordo fuori rete,
     *     e allora anche un allungamento modesto basta — quel percorso e' gia'
     *     un cammino con in mezzo qualche centinaio di metri di ciclabile.
     *   - La rete c'e' ma gira: fra Villa Ceccolini e Case Bruciate sono due
     *     chilometri e mezzo, e il percorso ciclabile ne misura dodici, perche'
     *     le linee esistenti fanno un altro giro. Di raccordi non ce n'e'
     *     quasi, ma il giro resta un giro.
     *
     * Il percorso in bicicletta che si allunga poco — per evitare una statale,
     * per girare attorno al Foglia — sta facendo il suo mestiere, e sotto
     * queste soglie non si vede proporre accanto di scendere di sella.
     *
     * Non durante la navigazione: li' si chiede un percorso solo, ed e' il
     * ricalcolo di quello che si sta gia' percorrendo. Cambiare mezzo a chi e'
     * in sella perche' ha sbagliato una svolta non e' una risposta.
     */
    if (maxAlternatives > 1) {
      const direct = haversine(origin, destination);
      const migliore = results.reduce((a, b) => (a.distanceMeters <= b.distanceMeters ? a : b));
      const allungamento = direct > 0 ? migliore.distanceMeters / direct : 0;
      const fuoriRete =
        migliore.distanceMeters > 0 ? migliore.walkingMeters / migliore.distanceMeters : 0;
      const trattoCorto = direct <= WALK_ONLY_ALWAYS_METERS;
      const giroSproporzionato = allungamento > WALK_ONLY_MIN_DETOUR;
      const viaggioFuoriRete =
        fuoriRete >= WALK_ONLY_MIN_CONNECTOR_SHARE &&
        allungamento > WALK_ONLY_MIN_DETOUR_OFF_NETWORK;
      if (
        direct <= WALK_ONLY_MAX_METERS &&
        (trattoCorto || giroSproporzionato || viaggioFuoriRete)
      ) {
        const diretto = directRoute(origin, destination, request.destinationLabel ?? null);
        if (diretto) results.push(diretto);
      }
    }

    /*
     * Il numero massimo vale sulle proposte in bicicletta: sono quelle che,
     * senza un tetto, continuerebbero a moltiplicarsi finche' non finiscono le
     * strade. Il cammino e' uno solo ed e' l'altro modo di fare lo stesso
     * viaggio: tagliarlo via perche' cinque percorsi ciclabili hanno gia'
     * riempito l'elenco vorrebbe dire nasconderlo proprio dove serve.
     */
    const sullaRete = results.filter((route) => !route.direct);
    const diretti = results.filter((route) => route.direct);
    return orderRoutes([...orderRoutes(sullaRete).slice(0, maxAlternatives), ...diretti]);
  }

  /** Ricalcolo durante la navigazione: mantiene il profilo in uso. */
  reroute(
    current: LngLat,
    destination: LngLat,
    profile: RoutingProfileId | 'piedi' | 'diretto',
    destinationLabel: string | null,
    departure?: Departure,
  ): Route | null {
    // Chi sta camminando continua a camminare: il percorso a piedi non passa
    // dal grafo ciclabile, e ricalcolarlo e' ridisegnare la linea dal punto in
    // cui ci si trova.
    if (profile === 'piedi' || profile === 'diretto') {
      return directRoute(current, destination, destinationLabel);
    }
    const from = (originToleranceMeters?: number): Route | null =>
      this.rerouteFrom({
        origin: current,
        destination,
        destinationLabel,
        profiles: [profile],
        maxAlternatives: 1,
        departure,
        originToleranceMeters,
      });

    const here = from(REROUTE_ATTACH_TOLERANCE_METERS);
    const nearby = from(departure ? REROUTE_RIDING_TOLERANCE_METERS : undefined);
    const best = !here || !nearby ? (here ?? nearby) : shorterIfWorth(here, nearby);

    const straight = haversine(current, destination);
    const isDetour = !best || best.distanceMeters > straight * LAST_METERS_MAX_DETOUR;
    if (straight > LAST_METERS || !isDetour) return best;
    const direct = directRoute(current, destination, destinationLabel);
    return direct ? { ...direct, resumeProfile: profile } : best;
  }

  private rerouteFrom(request: RouteRequest): Route | null {
    try {
      const [route] = this.route(request);
      // Una linea d'aria non e' un ricalcolo, salvo che negli ultimi metri.
      const isRideable = route && (!route.direct || route.distanceMeters <= WALK_ONLY_ALWAYS_METERS);
      return isRideable ? route : null;
    } catch (error) {
      if (error instanceof RoutingError) return null;
      throw error;
    }
  }

  /** Lunghezza reale della geometria calcolata, per i test di coerenza. */
  static geometryLength(route: Route): number {
    return lineLength(route.geometry);
  }
}
