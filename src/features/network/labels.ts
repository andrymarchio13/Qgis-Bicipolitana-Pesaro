/** Ingombro dei nomi sullo schema: serve a verificare che non si tocchino. */
import type { StationLayout } from './layout';

export const LABEL_SIZE = 18;
export const LABEL_LINE_HEIGHT = 19;
/** Larghezza media di un carattere Titillium Web 600, in frazione del corpo. */
const AVERAGE_CHAR = 0.51;
const ASCENT = 0.72;
const DESCENT = 0.2;

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Un riquadro per ogni riga: la riga corta di un nome lascia libero lo spazio
 * accanto, e considerarla lunga come l'altra segnalerebbe conflitti inesistenti.
 */
export function labelBoxes({ label, labelAt, anchor }: StationLayout): Box[] {
  const [x, y] = labelAt;
  return label.map((row, index) => {
    const width = row.length * LABEL_SIZE * AVERAGE_CHAR;
    const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
    const baseline = y + index * LABEL_LINE_HEIGHT;
    return {
      left,
      right: left + width,
      top: baseline - LABEL_SIZE * ASCENT,
      bottom: baseline + LABEL_SIZE * DESCENT,
    };
  });
}
