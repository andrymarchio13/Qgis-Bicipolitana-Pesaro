import { poiFacts, rawTags } from '../../services/poiDetails';
import type { Poi } from '../../types';

/** Quel che si sa di un punto: prima in italiano, poi i dati come sono scritti. */
export function PoiFacts({ poi }: { poi: Poi }): JSX.Element {
  const facts = poiFacts(poi);
  const raw = rawTags(poi);
  return (
    <>
      {facts.length > 0 ? (
        <dl className="def-list">
          {facts.map(({ label, value }) => (
            <div key={`${label}-${value}`}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="muted">I dati non riportano altri dettagli.</p>
      )}
      {raw.length > 0 ? (
        <details className="raw">
          <summary>Dati originali di OpenStreetMap</summary>
          <dl className="def-list">
            {raw.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
    </>
  );
}
