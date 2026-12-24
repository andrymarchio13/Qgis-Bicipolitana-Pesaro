/** Elenco delle linee: l'equivalente in testo dello schema. */
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Icon, LineBadge } from '../../components/UI';
import { PATTERN_LABEL, lineStyle } from '../../config/lineStyle';
import type { Line } from '../../types';
import { formatKm, formatMinutes } from '../../utils/format';
import { LineSwatch } from './LineStroke';
import { lineLengthKm, lineRoute } from './LineSummary';
import { compareLineIds, connectionsOfLine } from './network';
import { ROUTES } from './layout';

const LINE_IDS = Array.from(new Set(ROUTES.map((route) => route.line))).sort(compareLineIds);

type Order = 'sigla' | 'lunghezza';

export interface LineIndexProps {
  linesById: ReadonlyMap<string, Line> | null;
}

export function LineIndex({ linesById }: LineIndexProps): JSX.Element {
  const [order, setOrder] = useState<Order>('sigla');
  const ids =
    order === 'sigla' ? LINE_IDS : [...LINE_IDS].sort((a, b) => lineLengthKm(b) - lineLengthKm(a));

  return (
    <>
      <div className="line-index__order" role="group" aria-label="Ordina le linee">
        {(['sigla', 'lunghezza'] as const).map((key) => (
          <button
            key={key}
            type="button"
            className="tab"
            aria-pressed={order === key}
            onClick={() => setOrder(key)}
          >
            Per {key}
          </button>
        ))}
      </div>
      <div className="line-index__row line-index__legend" aria-hidden="true">
        <span>Capolinea</span>
        <span>Trama</span>
        <span>Lunghezza</span>
        <span>Tempo</span>
        <span>Coincidenze</span>
      </div>
      <ul className="line-index">
        {ids.map((id) => {
          const line = linesById?.get(id);
          const look = lineStyle(id);
          return (
            <li key={id} className="line-index__row">
              <Link className="line-index__link" to={`/linea/${id}`}>
                <LineBadge id={id} size="lg" />
                <span className="line-index__route">{lineRoute(id)}</span>
              </Link>
              <span className="line-index__swatch">
                <LineSwatch look={look} />
                <span className="sr-only">{PATTERN_LABEL[look.pattern]}</span>
              </span>
              <span className="line-index__number">{formatKm(line?.lengthKm ?? lineLengthKm(id))}</span>
              <span className="line-index__number">
                {line ? formatMinutes(line.estimatedMinutes) : '–'}
              </span>
              <span className="line-index__transfers">
                <span className="sr-only">Coincidenze: </span>
                {connectionsOfLine(id).map((other) => (
                  <LineBadge key={other} id={other} size="sm" />
                ))}
              </span>
              <Link className="line-index__show" to={`/?linea=${id}`}>
                <Icon name="route" size={18} />
                <span className="sr-only">Mostra la linea {id} sullo schema</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
