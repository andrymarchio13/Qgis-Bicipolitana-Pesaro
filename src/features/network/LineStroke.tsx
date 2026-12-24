/** Un tratto di linea con il suo codice grafico: contorno, colore, trama. */
import type { LinePattern, LineStyle } from '../../config/lineStyle';
import { LINE_WIDTH } from './layout';

const OVERLAY: Record<LinePattern, React.SVGAttributes<SVGPathElement> | null> = {
  pieno: null,
  filetto: { strokeWidth: 2.4 },
  tratti: { strokeWidth: 2.6, strokeDasharray: '11 8' },
  punti: { strokeWidth: 4, strokeDasharray: '0 12', strokeLinecap: 'round' },
};

export interface LineStrokeProps {
  d: string;
  look: LineStyle;
}

export function LineStroke({ d, look }: LineStrokeProps): JSX.Element {
  const overlay = OVERLAY[look.pattern];
  return (
    <>
      <path className="stroke__base" d={d} pathLength={1} stroke={look.edge} strokeWidth={LINE_WIDTH + 1.6} />
      <path className="stroke__base" d={d} pathLength={1} stroke={look.color} strokeWidth={LINE_WIDTH - 0.6} />
      {overlay ? <path className="stroke__pattern" d={d} stroke="#fff" {...overlay} /> : null}
    </>
  );
}

/** Campione orizzontale per legende ed elenchi. */
export function LineSwatch({ look, width = 56 }: { look: LineStyle; width?: number }): JSX.Element {
  return (
    <svg className="swatch" width={width} height={12} viewBox={`0 0 ${width} 12`} fill="none" aria-hidden="true">
      <LineStroke d={`M0 6L${width} 6`} look={look} />
    </svg>
  );
}
