/**
 * Spazio di lavoro sulla mappa geografica: calcolo del percorso, scheda di una
 * linea, servizi. La mappa resta la stessa mentre cambia il pannello accanto.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { MapOverlays } from '../components/Map/MapOverlays';
import { MapView } from '../components/Map/MapView';
import { NavigationScreen } from '../components/Navigation/NavigationScreen';
import { ClusterList, PoiDetail, poiTitle } from '../components/Poi/PoiCards';
import { ReportDetail } from '../components/Reports/ReportDetail';
import { ReportForm } from '../components/Reports/ReportForm';
import { Notice } from '../components/UI';
import { useBottomSheet } from '../hooks/useBottomSheet';
import { useLocation } from '../hooks/useLocation';
import { useNavigation } from '../hooks/useNavigation';
import { useVoicePreload } from '../hooks/useVoiceGuidance';
import { useWakeLock } from '../hooks/useWakeLock';
import { unlockSpeech } from '../services/voice';
import { useAppStore, useSelectedRoute } from '../store/useAppStore';
import type { Departure } from '../services/routing/departure';
import type { LngLat, Poi } from '../types';
import { boundsOf } from '../utils/geo';
import { LineDetailPage } from './LineDetailPage';
import { PlannerPage } from './PlannerPage';
import { ServicesPage } from './ServicesPage';

/** Mezzo lato, in gradi, del riquadro attorno a un punto messo a fuoco. */
/** Fascia in alto occupata dal riquadro del meteo, in pixel. */
const BADGE_HEIGHT = 48;
const FOCUS_BOX = 0.0016;
const FOCUS_RELEASE_MS = 1200;

export type WorkspaceView = 'percorso' | 'linea' | 'servizi';

/** Cosa mostra il pannello oltre alla pagina: una sola scheda per volta. */
type Card =
  | { kind: 'poi'; poi: Poi }
  | { kind: 'cluster'; pois: Poi[] }
  | { kind: 'report'; id: string }
  | { kind: 'new-report'; point: LngLat }
  | null;

/** Riquadro da inquadrare: il punto messo a fuoco, altrimenti il percorso. */
function useMapFocus(hasRoute: boolean) {
  const focusPoint = useAppStore((s) => s.focusPoint);
  const setFocusPoint = useAppStore((s) => s.setFocusPoint);
  const selectedRoute = useSelectedRoute();

  /*
   * Il punto messo a fuoco serve una volta sola: lasciarlo acceso terrebbe
   * la mappa incollata li' anche dopo aver calcolato un nuovo percorso.
   */
  useEffect(() => {
    if (!focusPoint) return;
    const timer = window.setTimeout(() => setFocusPoint(null), FOCUS_RELEASE_MS);
    return () => window.clearTimeout(timer);
  }, [focusPoint, setFocusPoint]);

  return useMemo((): [LngLat, LngLat] | null => {
    if (focusPoint) {
      return [
        [focusPoint[0] - FOCUS_BOX, focusPoint[1] - FOCUS_BOX],
        [focusPoint[0] + FOCUS_BOX, focusPoint[1] + FOCUS_BOX],
      ];
    }
    return hasRoute && selectedRoute ? boundsOf(selectedRoute.geometry) : null;
  }, [focusPoint, hasRoute, selectedRoute]);
}

/** Posizione, ricalcolo e stato della guida passo passo. */
function useGuidance(isNavigating: boolean) {
  const location = useLocation();
  const router = useAppStore((s) => s.router);
  const destination = useAppStore((s) => s.destination);
  const applyReroute = useAppStore((s) => s.applyReroute);
  const selectedRoute = useSelectedRoute();

  // Il tracciamento GPS resta acceso solo durante la navigazione.
  const { startWatching, stopWatching } = location;
  useEffect(() => {
    if (isNavigating) startWatching();
    else stopWatching();
  }, [isNavigating, startWatching, stopWatching]);

  // Con la navigazione attiva lo schermo non deve spegnersi da solo.
  useWakeLock(isNavigating);

  /*
   * Il ricalcolo parte dal punto in cui ci si trova quando scatta, non da
   * quello valido quando la funzione e' stata creata.
   */
  const latest = useRef({ position: location.position, route: selectedRoute });
  latest.current = { position: location.position, route: selectedRoute };

  const onReroute = useCallback((departure?: Departure) => {
    const { position, route } = latest.current;
    if (!position || !route || !router || !destination) return null;
    const next = router.reroute(
      [position.lng, position.lat],
      [destination.lng, destination.lat],
      route.resumeProfile ?? route.profile,
      destination.label,
      departure,
    );
    return next ? applyReroute(next) : null;
  }, [router, destination, applyReroute]);

  const navigation = useNavigation({
    route: selectedRoute,
    position: location.position,
    active: isNavigating,
    onReroute,
  });

  return { location, navigation };
}

export default function WorkspacePage({ view }: { view: WorkspaceView }): JSX.Element {
  const { id: lineId = '' } = useParams();
  const navigate = useNavigate();
  const {
    phase, error, data, routes, pickingMode, destination, reports,
    init, prepareRouting, setOrigin, setDestination, setPickingMode, selectRoute, holdRoutes,
    removeReport,
  } = useAppStore();
  const selectedRoute = useSelectedRoute();
  const [isNavigating, setNavigating] = useState(false);
  const [card, setCard] = useState<Card>(null);
  const { location, navigation } = useGuidance(isNavigating);
  const sheet = useBottomSheet('app__panel');
  const { setSnap } = sheet;
  const isMapCovered = sheet.isSheet && sheet.snap === 'full';
  const panel = useRef<HTMLElement | null>(null);
  const fitTo = useMapFocus(view === 'percorso');

  useVoicePreload(view === 'percorso' ? selectedRoute : null);

  // Il grafo pesa quanto tutto il resto: si carica solo entrando qui.
  useEffect(() => {
    if (data) void prepareRouting();
  }, [data, prepareRouting]);

  // I risultati alzano il foglio a meta', senza coprire il percorso trovato;
  // le pagine da leggere partono gia' a quell'altezza.
  useEffect(() => {
    if (routes.length > 0 || view !== 'percorso') setSnap('half');
  }, [routes, view, setSnap]);

  // Per scegliere un punto serve la mappa: il foglio si abbassa.
  useEffect(() => {
    if (pickingMode) setSnap('peek');
  }, [pickingMode, setSnap]);

  const obscured = useMemo(
    () => ({ top: BADGE_HEIGHT, bottom: sheet.isSheet ? sheet.visibleHeight : 0 }),
    [sheet.isSheet, sheet.visibleHeight],
  );

  const openCard = useCallback(
    (next: Card) => {
      setCard(next);
      setSnap('half');
      // La scheda si apre in cima al pannello, ovunque si stesse leggendo.
      panel.current?.scrollTo({ top: 0 });
    },
    [setSnap],
  );
  const closeCard = (): void => setCard(null);

  const handleMapClick = useCallback(
    (point: LngLat) => {
      if (!pickingMode) {
        setCard((current) => (current?.kind === 'poi' ? null : current));
        return;
      }
      setPickingMode(null);
      if (pickingMode === 'report') {
        openCard({ kind: 'new-report', point });
        return;
      }
      const value = {
        lng: point[0],
        lat: point[1],
        label: `Punto sulla mappa (${point[1].toFixed(5)}, ${point[0].toFixed(5)})`,
        source: 'map' as const,
      };
      if (pickingMode === 'origin') setOrigin(value);
      else setDestination(value);
      setSnap('half');
    },
    [pickingMode, setOrigin, setDestination, setPickingMode, openCard, setSnap],
  );

  const goTo = (poi: Poi): void => {
    setDestination({ lng: poi.lng, lat: poi.lat, label: poiTitle(poi), source: 'poi' });
    closeCard();
    navigate('/percorso');
  };

  const startNavigation = (): void => {
    if (!selectedRoute) return;
    // Dentro il tocco, non dopo: e' l'unico momento in cui iOS concede il
    // permesso di parlare.
    unlockSpeech();
    selectRoute(selectedRoute.id);
    holdRoutes();
    setNavigating(true);
  };

  if (isNavigating && selectedRoute) {
    return (
      <NavigationScreen
        route={selectedRoute}
        navigation={navigation}
        position={location.position}
        lines={data?.linesById ?? new Map()}
        gpsMessage={location.message}
        destinationLabel={destination?.label ?? null}
        onExit={() => setNavigating(false)}
      />
    );
  }

  const openReport = card?.kind === 'report' ? reports.find((r) => r.id === card.id) : undefined;

  return (
    <div className="app__body" style={sheet.panelProps.style}>
      <div className={`app__map${isMapCovered ? ' app__map--covered' : ''}`}>
        <MapView
          route={view === 'percorso' ? selectedRoute : null}
          otherRoutes={view === 'percorso' ? routes : []}
          userPosition={location.position}
          onMapClick={handleMapClick}
          onPoiClick={(poi) => openCard({ kind: 'poi', poi })}
          onClusterClick={(pois) => openCard({ kind: 'cluster', pois })}
          onReportClick={(id) => openCard({ kind: 'report', id })}
          onLineClick={(id) => navigate(`/linea/${id}`)}
          onRouteSelect={selectRoute}
          fitTo={fitTo}
          obscured={obscured}
        />
        <MapOverlays location={location} />
      </div>

      <main ref={panel} {...sheet.panelProps}>
        <div className="sheet" {...sheet.handleProps}>
          <span className="sheet__handle" />
        </div>

        {phase === 'error' ? (
          <div className="panel-section">
            <Notice variant="danger">
              <p>{error ?? 'Errore di caricamento.'}</p>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => void (data ? prepareRouting() : init())}
              >
                Riprova
              </button>
            </Notice>
          </div>
        ) : null}

        {card?.kind === 'new-report' ? <ReportForm point={card.point} onClose={closeCard} /> : null}
        {openReport ? (
          <ReportDetail
            report={openReport}
            onClose={closeCard}
            onDelete={() => {
              removeReport(openReport.id);
              closeCard();
            }}
          />
        ) : null}
        {card?.kind === 'cluster' ? (
          <ClusterList
            pois={card.pois}
            onClose={closeCard}
            onSelect={(poi) => setCard({ kind: 'poi', poi })}
          />
        ) : null}
        {card?.kind === 'poi' ? (
          <PoiDetail poi={card.poi} onClose={closeCard} onNavigate={() => goTo(card.poi)} />
        ) : null}

        {view === 'percorso' ? (
          <PlannerPage
            location={location}
            onRequestPanel={(isExpanded) => setSnap(isExpanded ? 'full' : 'half')}
            onStartNavigation={startNavigation}
          />
        ) : null}
        {view === 'linea' ? <LineDetailPage id={lineId} /> : null}
        {view === 'servizi' ? <ServicesPage onNavigateTo={goTo} /> : null}
      </main>
    </div>
  );
}
