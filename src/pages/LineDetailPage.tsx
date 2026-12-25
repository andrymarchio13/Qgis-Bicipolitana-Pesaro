/** Scheda di una linea, accanto al suo tracciato sulla mappa geografica. */
import { useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { PoiIcon, poiTitle } from '../components/Poi/PoiCards';
import { Icon, LineBadge, Notice, Spinner } from '../components/UI';
import { PATTERN_LABEL, lineStyle } from '../config/lineStyle';
import { LineSummary } from '../features/network/LineSummary';
import { connectionsOfLine } from '../features/network/network';
import { OFFICIAL_ROUTES } from '../features/network/officialRoutes';
import { StopStrip } from '../features/network/StopStrip';
import { NEAR_LINE_METERS, lineGeometries, poisNearLine } from '../services/nearLine';
import { useAppStore } from '../store/useAppStore';
import type { Line, Poi } from '../types';
import { formatDistance } from '../utils/geo';

/** Punti mostrati prima di chiedere di vedere il resto. */
const POI_PREVIEW = 6;

export function LineDetailPage({ id }: { id: string }): JSX.Element {
  const navigate = useNavigate();
  const data = useAppStore((s) => s.data);
  const phase = useAppStore((s) => s.phase);
  const setPreferredLine = useAppStore((s) => s.setPreferredLine);
  const setHighlightedLine = useAppStore((s) => s.setHighlightedLine);
  const line = data?.linesById.get(id);

  // Aprire la pagina di una linea la evidenzia e ci porta sopra la mappa.
  useEffect(() => {
    setHighlightedLine(id);
    return () => setHighlightedLine(null);
  }, [id, setHighlightedLine]);

  const nearby = useMemo(() => {
    if (!data) return null;
    const geometries = lineGeometries(data.linesGeoJson, id);
    if (geometries.length === 0) return null;
    return {
      services: poisNearLine(data.services, geometries),
      obstacles: poisNearLine(data.obstacles, geometries),
      leisure: poisNearLine(data.leisure, geometries),
    };
  }, [data, id]);

  if (!data) {
    // In errore la pagina che ci contiene mostra gia' il messaggio.
    return phase === 'error' ? <></> : (
      <div className="panel-section">
        <Spinner label="Carico i dati della linea…" />
      </div>
    );
  }

  if (!line) {
    return (
      <section className="panel-section">
        <Notice variant="danger">Nei dati del progetto non c’è una linea «{id}».</Notice>
        <Link to="/linee" className="btn btn--ghost btn--block stack-gap">
          Torna all’elenco delle linee
        </Link>
      </section>
    );
  }

  return (
    <>
      <section className="panel-section">
        <Link className="back-link" to="/linee">
          <Icon name="arrow-left" size={18} /> Tutte le linee
        </Link>
        <LineSummary id={id} line={line} headingLevel={1} />
        <div className="btn-row">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setPreferredLine(id);
              navigate('/percorso');
            }}
          >
            Usala in un percorso
          </button>
          <Link className="btn btn--ghost" to={`/?linea=${id}`}>
            Vedi sullo schema
          </Link>
        </div>
        <Connections id={id} />
      </section>

      <section className="panel-section">
        <h2 className="panel-title">Fermate e coincidenze</h2>
        <StopStrip lineId={id} />
      </section>

      <PoiSection title="Servizi" pois={nearby?.services ?? []} what="servizio" />
      <PoiSection title="Punti di interesse" pois={nearby?.leisure ?? []} what="punto di interesse" />
      <PoiSection title="Ostacoli" pois={nearby?.obstacles ?? []} what="ostacolo" />
      <DataNotes line={line} />
    </>
  );
}

function Connections({ id }: { id: string }): JSX.Element {
  const connections = connectionsOfLine(id);
  if (connections.length === 0) return <p className="muted">Nessuna coincidenza con altre linee.</p>;
  return (
    <div className="connections">
      <span>Coincidenze</span>
      {connections.map((other) => (
        <Link key={other} to={`/linea/${other}`}>
          <LineBadge id={other} size="sm" />
        </Link>
      ))}
    </div>
  );
}

function PoiItem({ poi }: { poi: Poi }): JSX.Element {
  return (
    <li className="poi-row">
      <PoiIcon poi={poi} />
      <span className="list-item__text">
        <span className="list-item__title">{poiTitle(poi)}</span>
        {poi.name ? <span className="list-item__sub">{poi.categoryLabel}</span> : null}
        {poi.kind === 'ostacolo' && poi.bicycleAccessLabel ? (
          <span className="list-item__sub">{poi.bicycleAccessLabel}</span>
        ) : null}
      </span>
      <span className="poi-row__distance">{formatDistance(poi.distanceMeters ?? 0)}</span>
    </li>
  );
}

function PoiSection({ title, pois, what }: { title: string; pois: Poi[]; what: string }): JSX.Element {
  const rest = pois.slice(POI_PREVIEW);
  return (
    <section className="panel-section">
      <h2 className="panel-title">
        {title}
        {pois.length > 0 ? ` (${pois.length})` : ''}
      </h2>
      {pois.length === 0 ? (
        <p className="muted">
          Nessun {what} entro {NEAR_LINE_METERS} metri nei dati.
        </p>
      ) : (
        <ul className="plain-list">
          {pois.slice(0, POI_PREVIEW).map((poi) => (
            <PoiItem key={poi.id} poi={poi} />
          ))}
        </ul>
      )}
      {rest.length > 0 ? (
        <details className="more">
          <summary>Mostra gli altri {rest.length}</summary>
          <ul className="plain-list">
            {rest.map((poi) => (
              <PoiItem key={poi.id} poi={poi} />
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

/** Quello che la mappa del Comune dice, o non dice, di questa linea. */
function OfficialMapNotes({ line }: { line: Line }): JSX.Element {
  if (!line.onOfficialMap) {
    return (
      <li>
        Questa linea non compare sulla mappa del Comune (edizione 2024). Il tracciato viene dai dati
        di partenza e va confermato.
      </li>
    );
  }
  const route = OFFICIAL_ROUTES[line.id];
  return (
    <>
      {route ? <li>Sulla mappa del Comune (edizione 2024): {route}.</li> : null}
      <li>
        {line.plannedMeters > 0
          ? `Della linea, ${formatDistance(line.plannedMeters)} risultano in progetto o in realizzazione sulla mappa del Comune.`
          : 'Sulla mappa del Comune il tracciato risulta già esistente.'}
      </li>
    </>
  );
}

/** Cosa si sa, e cosa no, di questa linea. */
function DataNotes({ line }: { line: Line }): JSX.Element {
  return (
    <section className="panel-section">
      <h2 className="panel-title">Note sui dati</h2>
      <ul className="notes">
        <OfficialMapNotes line={line} />
        {line.contiguous ? null : (
          <li>Il tracciato ha un tratto principale e {line.segments === 2 ? 'una diramazione' : `${line.segments - 1} diramazioni`}.</li>
        )}
        <li>
          Sulla mappa: {PATTERN_LABEL[lineStyle(line.id).pattern].toLowerCase()}. Il colore è stato
          scelto per distinguere le linee
          {line.gisColor ? `; nel progetto QGIS è ${line.gisColor}` : ''}.
        </li>
        {line.colorNeedsConfirmation ? (
          <li>Il progetto QGIS non assegna un colore a questa linea: quello di origine è un ripiego.</li>
        ) : null}
        {line.colorConflictsWith.length > 0 ? (
          <li>
            Nel progetto QGIS condivide il colore con la linea {line.colorConflictsWith.join(', ')}.
          </li>
        ) : null}
      </ul>
    </section>
  );
}
