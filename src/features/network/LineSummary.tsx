/** Intestazione di una linea: sigla, capolinea, lunghezza, tempo. */
import { LineBadge } from '../../components/UI';
import { lineStyle } from '../../config/lineStyle';
import type { Line } from '../../types';
import { formatKm, formatMinutes } from '../../utils/format';
import { LineSwatch } from './LineStroke';
import { branchesOfLine, terminiOfLine } from './network';

/** «Viale Parigi – Strada della Fornace Vecchia», con l'eventuale terzo capo. */
export function lineRoute(id: string): string {
  const [first, last, ...others] = terminiOfLine(id).map((station) => station.name);
  const main = `${first} – ${last}`;
  return others.length > 0 ? `${main}, con diramazione per ${others.join(' e ')}` : main;
}

export const lineLengthKm = (id: string): number =>
  branchesOfLine(id).reduce((sum, branch) => sum + branch.lengthKm, 0);

export interface LineSummaryProps {
  id: string;
  line: Line | undefined;
  headingLevel: 1 | 2;
}

export function LineSummary({ id, line, headingLevel }: LineSummaryProps): JSX.Element {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <div className="line-summary">
      <div className="line-summary__head">
        <LineBadge id={id} size="lg" />
        <Heading className="line-summary__title">
          Linea {id}
          {line?.officialName ? `, ${line.officialName}` : ''}
        </Heading>
      </div>
      <LineSwatch look={lineStyle(id)} width={96} />
      <p className="line-summary__route">{lineRoute(id)}</p>
      <dl className="facts">
        <div>
          <dt>Lunghezza</dt>
          <dd>{formatKm(line?.lengthKm ?? lineLengthKm(id))}</dd>
        </div>
        <div>
          <dt>Tempo stimato</dt>
          <dd>{line ? formatMinutes(line.estimatedMinutes) : '–'}</dd>
        </div>
      </dl>
    </div>
  );
}
