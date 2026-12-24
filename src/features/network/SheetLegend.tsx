/** Titolo e legenda, composti nell'angolo libero del foglio. */
import { INK } from '../../config/lineStyle';
import { STATIONS } from './network';
import { ROUTES } from './layout';

const LINES = new Set(ROUTES.map((route) => route.line)).size;
const ROW = 36;

const ENTRIES = [
  { key: 'interscambio', text: 'Interscambio fra linee' },
  { key: 'capolinea', text: 'Capolinea' },
  { key: 'fermata', text: 'Fermata di una sola linea' },
] as const;

function Symbol({ kind }: { kind: (typeof ENTRIES)[number]['key'] }): JSX.Element {
  const outer = kind === 'interscambio' ? 21 : kind === 'capolinea' ? 18 : 15;
  // L'interscambio e' una capsula: si allunga quanto le linee che unisce.
  const d = kind === 'interscambio' ? 'M-26 0L-25.99 0M-2 0L12 0' : 'M0 0L0.01 0';
  return (
    <g strokeLinecap="round" fill="none">
      <path d={d} stroke={INK} strokeWidth={outer} />
      <path d={d} stroke="#fff" strokeWidth={outer - 7} />
      {kind === 'capolinea' ? <path d={d} stroke={INK} strokeWidth={5} /> : null}
    </g>
  );
}

export function SheetLegend(): JSX.Element {
  return (
    <g className="sheet-title">
      <text className="sheet-title__name" x={36} y={856}>
        Bicipolitana
      </text>
      <text className="sheet-title__name" x={36} y={912}>
        di Pesaro
      </text>
      <text className="sheet-title__sub" x={38} y={944}>
        {`Schema della rete: ${LINES} linee, ${STATIONS.length} fermate. Non in scala.`}
      </text>
      <g transform="translate(74 984)">
        {ENTRIES.map((entry, index) => (
          <g key={entry.key} transform={`translate(0 ${index * ROW})`}>
            <Symbol kind={entry.key} />
            <text className="sheet-title__entry" x={34} y={6}>
              {entry.text}
            </text>
          </g>
        ))}
      </g>
    </g>
  );
}
