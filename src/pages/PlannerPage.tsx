/**
 * Calcolo del percorso: scelta di origine e destinazione, calcolo dei
 * percorsi, alternative e avvio della navigazione.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { FiltersPanel } from '../components/Map/FiltersPanel';
import { ItineraryExport, ItineraryImport } from '../components/Routing/Itinerary';
import { ReportsPanel } from '../components/Reports/ReportsPanel';
import { RoadAhead } from '../components/Routing/RoadAhead';
import { RouteCard } from '../components/Routing/RouteCard';
import { SearchField } from '../components/Search/SearchField';
import { InstructionList } from '../components/Navigation/NavigationScreen';
import { Icon, LineBadge, Notice, Spinner } from '../components/UI';
import type { UseLocationResult } from '../hooks/useLocation';
import { connectorSummary } from '../services/routing/instructions';
import { useAppStore, useSelectedRoute } from '../store/useAppStore';
import type { Location } from '../types';
import { formatDistance } from '../utils/geo';

export interface PlannerPageProps {
  location: UseLocationResult;
  onStartNavigation: () => void;
  /** Richiede al contenitore di aprire (true) o ridurre (false) il pannello. */
  onRequestPanel?: (expanded: boolean) => void;
}

export function PlannerPage({
  location,
  onStartNavigation,
  onRequestPanel,
}: PlannerPageProps): JSX.Element {
  const {
    data,
    origin,
    destination,
    routes,
    routingError,
    calculating,
    phase,
    pickingMode,
    preferredLineId,
    setOrigin,
    setDestination,
    swapEndpoints,
    calculateRoutes,
    selectRoute,
    setPickingMode,
    setPreferredLine,
    setHighlightedLine,
  } = useAppStore();
  const selectedRoute = useSelectedRoute();
  const [showInstructions, setShowInstructions] = useState(false);
  const resultsRef = useRef<HTMLElement | null>(null);

  // Raccordi fuori dalla rete coperta dai dati: il riepilogo deve dire quanto
  // sono lunghi e come si percorrono, perche' un collegamento di chilometri si
  // pedala e chiamarlo "a piedi" renderebbe il tempo mostrato incomprensibile.
  const collegamento = selectedRoute ? connectorSummary(selectedRoute) : null;

  /*
   * Appena arrivano i percorsi il pannello si porta sui risultati: su schermo
   * stretto altrimenti resterebbe visibile il modulo di ricerca, con le
   * schede fuori dallo schermo.
   */
  useEffect(() => {
    if (routes.length === 0) return;
    const node = resultsRef.current;
    if (!node) return;

    // Si scorre esplicitamente il pannello e non con scrollIntoView, che
    // trascinerebbe anche la finestra facendo sparire l'intestazione.
    const panel = node.closest('.app__panel') as HTMLElement | null;
    if (!panel) return;

    const timer = window.setTimeout(() => {
      panel.scrollTo({ top: node.offsetTop - panel.offsetTop, behavior: 'smooth' });
    }, 340);
    return () => window.clearTimeout(timer);
  }, [routes]);

  const applyCurrentPosition = useCallback(
    async (role: 'origin' | 'destination') => {
      const position = await location.locate();
      if (!position) return;
      const value: Location = {
        lng: position.lng,
        lat: position.lat,
        label: 'La mia posizione',
        source: 'gps',
        accuracy: position.accuracy,
      };
      if (role === 'origin') setOrigin(value);
      else setDestination(value);
    },
    [location, setOrigin, setDestination],
  );

  const canCalculate = Boolean(origin && destination) && phase === 'ready';

  return (
    <>
      <section className="panel-section">
        <h1 className="panel-heading">Calcola un percorso</h1>

        <div className="endpoints">
          <SearchField
            role="origin"
            label="Partenza"
            placeholder="Via, luogo o punto sulla mappa"
            value={origin}
            onChange={setOrigin}
            onUseCurrentPosition={() => void applyCurrentPosition('origin')}
            onPickOnMap={() => setPickingMode('origin')}
            picking={pickingMode === 'origin'}
            locating={location.status === 'requesting'}
            onOpenChange={onRequestPanel}
          />

          <button
            type="button"
            className="icon-btn endpoints__swap"
            onClick={swapEndpoints}
            aria-label="Inverti partenza e destinazione"
            title="Inverti"
            disabled={!origin && !destination}
          >
            <Icon name="swap" size={18} />
          </button>

          <SearchField
            role="destination"
            label="Destinazione"
            placeholder="Via, luogo o punto sulla mappa"
            value={destination}
            onChange={setDestination}
            onUseCurrentPosition={() => void applyCurrentPosition('destination')}
            onPickOnMap={() => setPickingMode('destination')}
            picking={pickingMode === 'destination'}
            onOpenChange={onRequestPanel}
          />
        </div>

        {location.message ? (
          <div className="stack-gap">
            <Notice variant="warning" icon="satellite">
              {location.message}
            </Notice>
          </div>
        ) : null}

        {preferredLineId ? (
          <div className="preferred">
            <LineBadge id={preferredLineId} size="sm" />
            <span>Preferisci la linea {preferredLineId}</span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPreferredLine(null)}>
              Rimuovi
            </button>
          </div>
        ) : null}

        <button
          type="button"
          className="btn btn--primary btn--block planner__go"
          onClick={() => calculateRoutes()}
          disabled={!canCalculate || calculating}
        >
          {calculating ? 'Calcolo in corso…' : 'Calcola il percorso'}
        </button>

        {/*
          Riapertura di un itinerario salvato. Sta accanto al calcolo perche'
          e' l'altro modo di arrivare a un percorso: chi ha gia' il file non
          deve reinserire partenza e destinazione per rivederlo.
        */}
        <ItineraryImport />

        {routingError ? (
          <div className="stack-gap">
            <Notice variant="danger">
              {routingError}
            </Notice>
          </div>
        ) : null}
      </section>

      {phase === 'loading-data' || phase === 'loading-graph' ? (
        <div className="panel-section">
          <Spinner
            label={
              phase === 'loading-data'
                ? 'Carico i dati della rete…'
                : 'Preparo il calcolo dei percorsi…'
            }
          />
        </div>
      ) : null}

      {routes.length > 0 ? (
        <section className="panel-section" ref={resultsRef}>
          <h2 className="panel-title">
            {selectedRoute?.imported ? 'Itinerario salvato' : 'Percorsi trovati'}
          </h2>

          {/*
            Un percorso riaperto da file e' una fotografia: la rete puo' essere
            cambiata dopo il salvataggio, e dirlo evita che una differenza
            rispetto alla realta' sembri un errore di calcolo.
          */}
          {selectedRoute?.imported ? (
            <div className="stack-gap">
              <Notice variant="info" icon="folder">
                Itinerario ripristinato da file
                {selectedRoute.importedAt
                  ? `, salvato il ${new Date(selectedRoute.importedAt).toLocaleDateString('it-IT')}`
                  : ''}
                . È il percorso com’era al momento del salvataggio: ricalcolalo per usare i dati
                aggiornati.
              </Notice>
            </div>
          ) : null}
          <div className="grid-cards">
            {routes.map((route) => (
              <RouteCard
                key={route.id}
                route={route}
                selected={selectedRoute?.id === route.id}
                onSelect={() => selectRoute(route.id)}
                onStart={onStartNavigation}
              />
            ))}
          </div>

          {selectedRoute ? (
            <div className="stack-gap">
              {/*
                Acqua, fondo e vento del percorso scelto: stanno sopra le
                indicazioni perche' si leggono prima di partire, mentre le
                indicazioni servono lungo la strada.
              */}
              <RoadAhead route={selectedRoute} />

              <button
                type="button"
                className="btn btn--ghost btn--block btn--sm"
                onClick={() => setShowInstructions((v) => !v)}
                aria-expanded={showInstructions}
              >
                {showInstructions ? 'Nascondi le indicazioni' : `Mostra le indicazioni (${selectedRoute.instructions.length})`}
              </button>

              {showInstructions ? (
                <div className="stack-gap">
                  <InstructionList route={selectedRoute} />
                </div>
              ) : null}

              {/*
                Salvataggio del percorso scelto: sta sotto le indicazioni
                perche' e' li' che l'itinerario e' completo di tutto quello che
                il file conterra'.
              */}
              <ItineraryExport route={selectedRoute} />

              {selectedRoute.warnings.length > 0 ? (
                <div className="stack-gap grid-cards">
                  {selectedRoute.warnings.map((warning, i) => (
                    <Notice key={i} variant={warning.type === 'blocked' ? 'danger' : 'warning'}>
                      {warning.message}
                    </Notice>
                  ))}
                </div>
              ) : null}

              <p className="hint">
                In tutto {formatDistance(selectedRoute.distanceMeters)}, di cui{' '}
                {formatDistance(selectedRoute.bicipolitanaMeters)} sulla Bicipolitana
                {collegamento
                  ? ` e ${formatDistance(collegamento.meters)} ${collegamento.label}${
                      selectedRoute?.walkingRouted
                        ? ' lungo le strade fino alla rete'
                        : ', in linea d’aria fino alla rete'
                    }`
                  : ''}
                . I tempi sono stime a velocità media costante.
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {/*
        Le segnalazioni stanno sopra l'elenco delle linee: sono la cosa che
        si aggiunge tornando da un giro, mentre le linee si consultano.
      */}
      <ReportsPanel />

      <section className="panel-section">
        <h2 className="panel-title">Evidenzia una linea</h2>
        <div className="badge-row">
          {data?.lines.map((line) => (
            <button
              key={line.id}
              type="button"
              className="badge-btn"
              onClick={() => setHighlightedLine(line.id)}
              onMouseEnter={() => setHighlightedLine(line.id)}
              onMouseLeave={() => setHighlightedLine(null)}
              aria-label={`Evidenzia la linea ${line.id}`}
            >
              <LineBadge id={line.id} />
            </button>
          ))}
        </div>
      </section>

      <FiltersPanel />
    </>
  );
}
