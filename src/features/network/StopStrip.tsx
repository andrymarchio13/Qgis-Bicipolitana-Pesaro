/** La linea distesa: capolinea, fermate, coincidenze e chilometri progressivi. */
import { Link } from 'react-router-dom';

import { LineBadge } from '../../components/UI';
import { lineStyle } from '../../config/lineStyle';
import { formatKm } from '../../utils/format';
import { branchesOfLine, type LineBranch, type LineStop } from './network';

function Stop({ stop, lineId }: { stop: LineStop; lineId: string }): JSX.Element {
  const { station, km, terminus, transfers } = stop;
  const kind = transfers.length > 0 ? 'interchange' : terminus ? 'terminus' : 'stop';
  return (
    <li className={`strip__stop strip__stop--${kind}`}>
      <span className="strip__mark" aria-hidden="true" />
      <Link className="strip__name" to={`/?fermata=${station.id}`}>
        {station.name}
      </Link>
      <span className="strip__km">{formatKm(km)}</span>
      {transfers.length > 0 ? (
        <span className="strip__transfers" role="group" aria-label="Coincidenze">
          {transfers.map((id) => (
            <Link key={id} to={`/?linea=${id}`} aria-label={`Passa dalla linea ${lineId} alla linea ${id}`}>
              <LineBadge id={id} size="sm" />
            </Link>
          ))}
        </span>
      ) : null}
    </li>
  );
}

function branchTitle(branch: LineBranch): string {
  const first = branch.stops[0]?.station.name;
  const last = branch.stops[branch.stops.length - 1]?.station.name;
  return first && last ? `Diramazione da ${first} a ${last}` : 'Diramazione';
}

export function StopStrip({ lineId }: { lineId: string }): JSX.Element {
  const { color, edge } = lineStyle(lineId);
  return (
    <div className="strip" style={{ '--line': color, '--line-edge': edge } as React.CSSProperties}>
      {branchesOfLine(lineId).map((branch, index) => (
        <div key={branch.part}>
          {index > 0 ? (
            <h3 className="strip__title">
              {branchTitle(branch)}, {formatKm(branch.lengthKm)}
            </h3>
          ) : null}
          <ol className="strip__list">
            {branch.stops.map((stop) => (
              <Stop key={stop.station.id} stop={stop} lineId={lineId} />
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
