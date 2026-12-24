/** Il disegno dello schema: mare, fiume, linee, stazioni, nomi, legenda. */
import { createElement, memo } from 'react';

import { INK, lineStyle } from '../../config/lineStyle';
import { ICONS } from '../../config/icons';
import { roundedPath } from './geometry';
import { LABEL_LINE_HEIGHT, LABEL_SIZE } from './labels';
import { LINE_BADGES, RAIL_STATION, RIVER, ROUTES, SEA, STATION_LAYOUT } from './layout';
import { LineStroke } from './LineStroke';
import { STATIONS, linesOfStation } from './network';
import { SheetLegend } from './SheetLegend';
import { STATION_MARKS, type StationMark } from './stationMarks';

const CORNER = 18;
const path = (points: readonly (readonly [number, number])[]): string =>
  points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join('');

const LINE_IDS = Array.from(new Set(ROUTES.map((route) => route.line)));

export interface NetworkSheetProps {
  /** Linee in primo piano; vuoto quando non c'e' una selezione. */
  activeLines: readonly string[];
  activeStation: string | null;
  onLine: (id: string) => void;
  onStation: (id: string) => void;
}

function Mark({ mark, isActive }: { mark: StationMark; isActive: boolean }): JSX.Element {
  const { from, to, kind } = mark;
  const d = `M${from[0]} ${from[1]}L${to[0] + 0.01} ${to[1]}`;
  const outer = kind === 'interscambio' ? 21 : kind === 'capolinea' ? 18 : 15;
  return (
    <g strokeLinecap="round">
      {isActive ? <path d={d} stroke={INK} strokeOpacity={0.18} strokeWidth={outer + 16} /> : null}
      <path d={d} stroke={INK} strokeWidth={outer} />
      <path d={d} stroke="#fff" strokeWidth={outer - 7} />
      {kind === 'capolinea' ? <path d={d} stroke={INK} strokeWidth={5} /> : null}
      <path d={d} stroke="transparent" strokeWidth={40} />
    </g>
  );
}

function StationLabel({ id }: { id: string }): JSX.Element {
  const { label, labelAt, anchor } = STATION_LAYOUT[id];
  return (
    <text textAnchor={anchor} fontSize={LABEL_SIZE}>
      {label.map((row, index) => (
        <tspan key={row} x={labelAt[0]} y={labelAt[1] + index * LABEL_LINE_HEIGHT}>
          {row}
        </tspan>
      ))}
    </text>
  );
}

function Geography(): JSX.Element {
  return (
    <g className="sheet-geo">
      <path className="sheet-geo__sea" d={`${path(SEA)}Z`} />
      <path className="sheet-geo__river" d={roundedPath(RIVER, 30)} />
      <text className="sheet-geo__name sheet-geo__name--sea" transform="translate(1440 250) rotate(45)">
        Mare Adriatico
      </text>
      <text className="sheet-geo__name" transform="translate(745 372) rotate(-45)" textAnchor="middle">
        Foglia
      </text>
    </g>
  );
}

function RailStation(): JSX.Element {
  const [x, y] = RAIL_STATION;
  return (
    <g className="sheet-rail" transform={`translate(${x} ${y})`} role="img" aria-label="Stazione FS">
      <title>Stazione ferroviaria di Pesaro</title>
      <rect x={-13} y={-13} width={26} height={26} rx={4} />
      <g transform="translate(-9 -9) scale(0.75)">
        {ICONS.train.map(([tag, attributes], i) => createElement(tag, { ...attributes, key: i }))}
      </g>
    </g>
  );
}

function NetworkSheetView({
  activeLines,
  activeStation,
  onLine,
  onStation,
}: NetworkSheetProps): JSX.Element {
  const hasFocus = activeLines.length > 0;
  const state = (isOn: boolean): string => (!hasFocus ? '' : isOn ? ' is-on' : ' is-off');
  const isServed = (id: string): boolean => {
    const station = STATIONS.find((s) => s.id === id);
    return station ? linesOfStation(station).some((line) => activeLines.includes(line)) : false;
  };

  return (
    <>
      <Geography />
      <SheetLegend />
      {LINE_IDS.map((id) => (
        <g
          key={id}
          className={`sheet-line${state(activeLines.includes(id))}`}
          onClick={() => onLine(id)}
          data-line={id}
        >
          <title>{`Linea ${id}`}</title>
          {ROUTES.filter((route) => route.line === id).map((route) => {
            const d = roundedPath(route.points, CORNER);
            return (
              <g key={route.part} fill="none" strokeLinejoin="round">
                <LineStroke d={d} look={lineStyle(id)} />
                <path d={d} stroke="transparent" strokeWidth={20} />
              </g>
            );
          })}
        </g>
      ))}
      <RailStation />
      {STATION_MARKS.map((mark) => {
        const { id, name } = mark.station;
        return (
          <g
            key={id}
            className={`sheet-station sheet-station--${mark.kind}${state(isServed(id))}${
              activeStation === id ? ' is-current' : ''
            }`}
            onClick={() => onStation(id)}
            data-station={id}
          >
            <title>{name}</title>
            <Mark mark={mark} isActive={activeStation === id} />
            <StationLabel id={id} />
          </g>
        );
      })}
      {LINE_BADGES.map(({ line, at }) => (
        <g
          key={`${line}-${at[0]}-${at[1]}`}
          className={`sheet-badge${state(activeLines.includes(line))}`}
          transform={`translate(${at[0]} ${at[1]})`}
          onClick={() => onLine(line)}
        >
          <g className="sheet-badge__body">
            <rect x={-13} y={-12} width={26} height={24} rx={5} fill={lineStyle(line).color} />
            <text y={6} textAnchor="middle" fill={lineStyle(line).ink}>
              {line}
            </text>
          </g>
        </g>
      ))}
    </>
  );
}

/** Lo spostamento della mappa non deve ridisegnare duecento elementi. */
export const NetworkSheet = memo(NetworkSheetView);
