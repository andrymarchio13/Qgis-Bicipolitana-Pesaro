/** Lettura della rete: chi ferma dove, con quali coincidenze. */
import raw from './stations.json';

export interface StationStop {
  line: string;
  part: number;
  /** Chilometro progressivo lungo il tronco. */
  km: number;
  terminus: boolean;
}

export interface Station {
  id: string;
  name: string;
  lng: number;
  lat: number;
  stops: StationStop[];
}

/** Una stazione vista da una linea. */
export interface LineStop {
  station: Station;
  km: number;
  terminus: boolean;
  /** Le altre linee che si possono prendere qui. */
  transfers: string[];
}

/** Un tronco della linea, con le sue fermate in ordine di percorrenza. */
export interface LineBranch {
  part: number;
  lengthKm: number;
  stops: LineStop[];
}

export const STATIONS: readonly Station[] = raw.stations;
export const STATIONS_BY_ID: ReadonlyMap<string, Station> = new Map(
  STATIONS.map((station) => [station.id, station]),
);
const PART_LENGTHS = raw.partLengthsKm as Record<string, number[]>;

/** Prima i numeri in ordine, poi le lettere: 1, 2 … 13, A, B. */
export function compareLineIds(a: string, b: string): number {
  const [na, nb] = [Number(a), Number(b)];
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  if (Number.isFinite(na)) return -1;
  if (Number.isFinite(nb)) return 1;
  return a.localeCompare(b);
}

export const linesOfStation = (station: Station): string[] =>
  Array.from(new Set(station.stops.map((stop) => stop.line))).sort(compareLineIds);

export const isInterchange = (station: Station): boolean => linesOfStation(station).length > 1;

/**
 * Vero quando il tronco comincia o finisce su un'altra parte della stessa
 * linea: li' la linea si dirama, non termina.
 */
const isFork = (station: Station, stop: StationStop): boolean =>
  station.stops.some((other) => other.line === stop.line && other.part !== stop.part);

function stopsOfBranch(lineId: string, part: number): LineStop[] {
  return STATIONS.flatMap((station) =>
    station.stops
      .filter((stop) => stop.line === lineId && stop.part === part)
      .map((stop) => ({
        station,
        km: stop.km,
        terminus: stop.terminus && !isFork(station, stop),
        transfers: linesOfStation(station).filter((id) => id !== lineId),
      })),
  ).sort((a, b) => a.km - b.km);
}

const terminusCount = (branch: LineBranch): number =>
  branch.stops.filter((stop) => stop.terminus).length;

/** I tronchi di una linea: prima quello che va da capolinea a capolinea. */
export function branchesOfLine(lineId: string): LineBranch[] {
  return (PART_LENGTHS[lineId] ?? [])
    .map((lengthKm, part) => ({ part, lengthKm, stops: stopsOfBranch(lineId, part) }))
    .sort((a, b) => terminusCount(b) - terminusCount(a) || b.lengthKm - a.lengthKm);
}

/** I capolinea della linea: due, o tre quando c'e' una diramazione. */
export const terminiOfLine = (lineId: string): Station[] =>
  branchesOfLine(lineId).flatMap((branch) =>
    branch.stops.filter((stop) => stop.terminus).map((stop) => stop.station),
  );

export const connectionsOfLine = (lineId: string): string[] =>
  Array.from(
    new Set(branchesOfLine(lineId).flatMap((b) => b.stops.flatMap((stop) => stop.transfers))),
  ).sort(compareLineIds);
