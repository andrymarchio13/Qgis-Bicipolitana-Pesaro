/** Pagina d'ingresso: lo schema della rete e, sotto, l'elenco delle linee. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';

import { Icon } from '../../components/UI';
import { SiteFooter } from '../../components/Layout/SiteFooter';
import { LINE_STYLES } from '../../config/lineStyle';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useAppStore } from '../../store/useAppStore';
import { LineIndex } from './LineIndex';
import { NetworkMap } from './NetworkMap';
import { LinePanel, StationPanel } from './NetworkPanels';
import { STATIONS, STATIONS_BY_ID, linesOfStation } from './network';
import { NO_INSETS, TOOLS_HEIGHT, type Insets } from './viewport';

const PANEL_WIDTH = 400;
/** Quota dello schermo che la scheda occupa sul telefono. */
const SHEET_SHARE = 0.46;
const STATIONS_BY_NAME = [...STATIONS].sort((a, b) => a.name.localeCompare(b.name, 'it'));

/** Le linee si tracciano una volta sola per visita. */
let introPlayed = false;

function StationPicker({ value, onPick }: { value: string; onPick: (id: string) => void }): JSX.Element {
  return (
    <label className="station-picker">
      <Icon name="search" size={18} />
      <span className="sr-only">Cerca una fermata</span>
      <select value={value} onChange={(event) => onPick(event.target.value)}>
        <option value="">Trova una fermata</option>
        {STATIONS_BY_NAME.map((station) => (
          <option key={station.id} value={station.id}>
            {station.name} ({linesOfStation(station).join(', ')})
          </option>
        ))}
      </select>
    </label>
  );
}

function useSelection() {
  const [params, setParams] = useSearchParams();
  const lineParam = params.get('linea');
  const stationParam = params.get('fermata');
  const lineId = lineParam && Object.hasOwn(LINE_STYLES, lineParam) ? lineParam : null;
  const stationId = !lineId && stationParam && STATIONS_BY_ID.has(stationParam) ? stationParam : null;
  const showLine = useCallback((id: string) => setParams({ linea: id }), [setParams]);
  const showStation = useCallback(
    (id: string) => setParams(id ? { fermata: id } : {}),
    [setParams],
  );
  const clear = useCallback(() => setParams({}), [setParams]);
  return { lineId, stationId, showLine, showStation, clear };
}

/** Parte dello schema coperta da comandi e scheda. */
function coveredArea(isOpen: boolean, isNarrow: boolean): Insets {
  if (isNarrow) {
    const bottom = isOpen ? Math.round(window.innerHeight * SHEET_SHARE) : 0;
    return { ...NO_INSETS, top: TOOLS_HEIGHT, bottom };
  }
  return isOpen ? { ...NO_INSETS, top: TOOLS_HEIGHT, right: PANEL_WIDTH } : NO_INSETS;
}

export function NetworkPage(): JSX.Element {
  const data = useAppStore((s) => s.data);
  const { pathname } = useLocation();
  const { lineId, stationId, showLine, showStation, clear } = useSelection();
  const isNarrow = useMediaQuery('(max-width: 760px)');
  const [hasIntro] = useState(() => !introPlayed && !lineId && !stationId);
  const page = useRef<HTMLElement>(null);
  const index = useRef<HTMLElement>(null);
  const isOpen = Boolean(lineId ?? stationId);

  useEffect(() => {
    introPlayed = true;
  }, []);

  // Una scelta fatta dall'elenco in fondo riporta allo schema; `/linee` apre
  // direttamente l'elenco.
  useEffect(() => {
    // Si scorre la pagina e non con scrollIntoView, che sposterebbe anche la
    // finestra facendo sparire l'intestazione.
    if (isOpen) page.current?.scrollTo({ top: 0 });
    else if (pathname === '/linee') page.current?.scrollTo({ top: index.current?.offsetTop ?? 0 });
  }, [isOpen, lineId, stationId, pathname]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') clear();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, clear]);

  const activeLines = useMemo(() => {
    if (lineId) return [lineId];
    const station = stationId ? STATIONS_BY_ID.get(stationId) : undefined;
    return station ? linesOfStation(station) : [];
  }, [lineId, stationId]);

  const insets = coveredArea(isOpen, isNarrow);

  return (
    <main className="page network" ref={page}>
      <div className="network__stage">
        <h1 className="network__title">Bicipolitana di Pesaro</h1>
        <NetworkMap
          activeLines={activeLines}
          lineId={lineId}
          stationId={stationId}
          insets={insets}
          hasIntro={hasIntro}
          onLine={showLine}
          onStation={showStation}
          onClear={clear}
        >
          <StationPicker value={stationId ?? ''} onPick={showStation} />
          <button
            type="button"
            className="icon-btn network__print"
            onClick={() => window.print()}
            aria-label="Stampa lo schema"
            title="Stampa lo schema"
          >
            <Icon name="printer" />
          </button>
        </NetworkMap>
        {lineId ? <LinePanel key={lineId} id={lineId} onClose={clear} /> : null}
        {stationId ? <StationPanel key={stationId} id={stationId} onClose={clear} /> : null}
      </div>

      <section className="network__index" ref={index} aria-labelledby="linee">
        <div className="network__index-head">
          <h2 id="linee">Le linee</h2>
          <p>
            Tempi stimati a 15 km/h. Le fermate prendono il nome dalla via più vicina: non sono
            denominazioni ufficiali.
          </p>
          <Link className="btn btn--primary" to="/percorso">
            Calcola un percorso
          </Link>
        </div>
        <LineIndex linesById={data?.linesById ?? null} />
      </section>
      <SiteFooter />
    </main>
  );
}
