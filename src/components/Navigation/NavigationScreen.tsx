/**
 * Schermata di navigazione a schermo intero.
 *
 * Mostra soltanto informazioni certe: manovra corrente, distanza residua e
 * tempo residuo stimato. Non annuncia svolte non deducibili dai dati.
 */
import { useMemo } from 'react';

import type { IconName } from '../../config/icons';
import { formatInstruction, maneuverIcon } from '../../services/routing/instructions';
import { buildTripSummary } from '../../services/tripSummary';
import type { Line, Route, RouteInstruction } from '../../types';
import { formatDistance, formatDuration } from '../../utils/geo';
import type { UserPosition } from '../../hooks/useLocation';
import type { UseNavigationResult } from '../../hooks/useNavigation';
import { useVoiceGuidance } from '../../hooks/useVoiceGuidance';
import { MapView } from '../Map/MapView';
import { Icon, LineBadge, Notice } from '../UI';
import { WeatherBadge } from '../Weather/WeatherBadge';
import { ArrivalSummary } from './ArrivalSummary';

export interface NavigationScreenProps {
  route: Route;
  navigation: UseNavigationResult;
  position: UserPosition | null;
  lines: Map<string, Line>;
  gpsMessage: string | null;
  /** Nome della destinazione scelta, mostrato nel riepilogo dell'arrivo. */
  destinationLabel?: string | null;
  onExit: () => void;
}

interface Banner {
  title: string | null;
  text: string;
  icon: IconName;
}

/** Sotto questi metri la manovra e' adesso: una distanza non serve piu'. */
const HERE_METERS = 15;

/**
 * Cosa scrivere in alto. Fuori percorso la manovra successiva non vale piu':
 * lasciarla scritta farebbe seguire un'indicazione sbagliata.
 */
function bannerFor(
  navigation: UseNavigationResult,
  instruction: RouteInstruction | null,
): Banner {
  if (navigation.arrived) {
    return { title: null, text: 'Sei arrivato a destinazione', icon: 'flag' };
  }
  if (navigation.lost) {
    return {
      title: 'Fuori percorso',
      text: 'Da qui non trovo una strada: torna verso la linea sulla mappa',
      icon: 'warning',
    };
  }
  if (navigation.offRoute || navigation.rerouting) {
    return { title: 'Fuori percorso', text: 'Cerco una nuova strada', icon: 'refresh' };
  }
  if (navigation.wrongWay) {
    return { title: 'Inverti la marcia', text: 'Appena puoi farlo in sicurezza', icon: 'uturn' };
  }
  if (!instruction || instruction.type === 'arrive') {
    return {
      title: `Ancora ${formatDistance(navigation.remainingMeters)}`,
      text: instruction?.text ?? 'Prosegui lungo il percorso',
      icon: instruction ? maneuverIcon(instruction) : 'arrow-up',
    };
  }
  const isHere = navigation.distanceToManeuver < HERE_METERS;
  return {
    title: isHere ? 'Ora' : `Tra ${formatDistance(navigation.distanceToManeuver)}`,
    text: instruction.text,
    icon: maneuverIcon(instruction),
  };
}

const weakSignal = (position: UserPosition | null): string | null =>
  position?.imprecise && Number.isFinite(position.accuracy)
    ? `Segnale GPS debole: posizione precisa entro ${Math.round(position.accuracy)} m.`
    : null;

export function NavigationScreen({
  route,
  navigation,
  position,
  lines,
  gpsMessage,
  destinationLabel = null,
  onExit,
}: NavigationScreenProps): JSX.Element {
  const instruction = navigation.nextInstruction ?? navigation.currentInstruction;
  /*
   * La manovra dopo quella in arrivo serve solo alla voce: quando le due sono
   * a pochi metri l'una dall'altra vanno dette insieme, perche' fra l'una e
   * l'altra non ci sarebbe il tempo di pronunciare due annunci.
   */
  const followingInstruction = instruction
    ? (route.instructions[instruction.index + 1] ?? null)
    : null;
  const isOnTrack = !navigation.offRoute && !navigation.wrongWay;
  const activeLineId = isOnTrack ? (navigation.currentInstruction?.lineId ?? null) : null;
  const activeLine = activeLineId ? lines.get(activeLineId) : undefined;

  /*
   * Il riepilogo del viaggio si costruisce mentre si pedala, non all'arrivo:
   * l'annuncio vocale dell'arrivo lo legge nello stesso istante in cui la
   * schermata lo mostra, e devono dire la stessa cosa.
   */
  const summary = useMemo(
    () => buildTripSummary(route, navigation.trip),
    [route, navigation.trip],
  );

  const voice = useVoiceGuidance({
    route,
    lines,
    instruction,
    nextInstruction: followingInstruction,
    summary,
    distanceToManeuver: navigation.distanceToManeuver,
    remainingMeters: navigation.remainingMeters,
    arrived: navigation.arrived,
    lost: navigation.lost,
    settling: navigation.settling,
    wrongWay: navigation.wrongWay,
    speed: position?.speed ?? null,
    active: navigation.active,
  });

  const banner = bannerFor(navigation, instruction);
  const signal = gpsMessage ?? weakSignal(position);

  return (
    <main className="nav-screen">
      <h1 className="sr-only">Navigazione in corso</h1>
      <div className={`nav-screen__banner${isOnTrack ? '' : ' nav-screen__banner--alert'}`}>
        <div className="nav-screen__text">
          {banner.title ? <div className="nav-screen__distance">{banner.title}</div> : null}
          <div className="nav-screen__instruction">{banner.text}</div>
        </div>

        {voice.supported ? (
          <button
            type="button"
            onClick={voice.toggle}
            aria-pressed={voice.enabled}
            aria-label={voice.enabled ? 'Disattiva la voce' : 'Attiva la voce'}
            title={
              voice.enabled ? 'Le indicazioni vengono lette ad alta voce' : 'Le indicazioni non vengono lette ad alta voce'
            }
            className="nav-screen__btn"
          >
            <Icon name={voice.enabled ? 'volume' : 'volume-off'} size={24} />
          </button>
        ) : null}

        <div className="nav-screen__arrow" aria-hidden="true">
          <Icon name={banner.icon} size={52} />
        </div>
      </div>

      {activeLineId ? (
        <div className="nav-screen__line">
          <LineBadge id={activeLineId} size="sm" />
          <span>
            Stai percorrendo la {activeLine?.officialName ? `Linea ${activeLineId}, ${activeLine.officialName}` : `Linea ${activeLineId}`}
          </span>
        </div>
      ) : null}

      <div className="nav-screen__map">
        <MapView
          route={route}
          userPosition={position}
          displayPosition={navigation.displayPosition}
          traveledMeters={navigation.traveledMeters}
          showOrigin={false}
          followUser
          bearing={navigation.courseDegrees}
          cyclist
          course={navigation.courseDegrees}
          speed={position?.speed ?? null}
          interactive
        />

        {signal ? (
          <div className="nav-screen__alerts">
            <Notice variant="warning" icon="satellite">
              {signal}
            </Notice>
          </div>
        ) : null}
        {/*
          Il meteo serve soprattutto qui: mentre si pedala si vuole sapere se
          sta arrivando la pioggia. Sta in basso a sinistra per non finire
          sotto l'avviso sul segnale GPS.
        */}
        <WeatherBadge placement="nav" />
      </div>

      {navigation.arrived ? (
        <ArrivalSummary
          route={route}
          summary={summary}
          destinationLabel={destinationLabel ?? route.destinationLabel ?? null}
          onClose={onExit}
        />
      ) : null}

      <div className="nav-screen__footer">
        <div className="nav-screen__stat">
          <b>{formatDistance(navigation.remainingMeters)}</b>
          <span>alla destinazione</span>
        </div>
        <div className="nav-screen__stat">
          <b>{formatDuration(navigation.remainingSeconds)}</b>
          <span>tempo residuo (stima)</span>
        </div>
        <button type="button" className="btn btn--ghost nav-screen__end" onClick={onExit}>
          Termina
        </button>
      </div>
    </main>
  );
}

/** I due tratti a piedi che raccordano il percorso alla rete coperta dai dati. */
const isWalkLeg = (instruction: RouteInstruction): boolean =>
  instruction.type === 'walk-start' || instruction.type === 'walk-end';

/** Elenco completo delle istruzioni, mostrato nel pannello dei risultati. */
export function InstructionList({ route }: { route: Route }): JSX.Element {
  return (
    <ol className="steps">
      {route.instructions.map((instruction) => (
        <li
          key={instruction.index}
        >
          <Icon name={maneuverIcon(instruction)} size={22} />
          <span className="steps__text">
            <span>{formatInstruction(instruction)}</span>
            {instruction.lineId ? (
              <span>
                <LineBadge id={instruction.lineId} size="sm" />
              </span>
            ) : isWalkLeg(instruction) ? (
              /*
               * La qualifica sta qui, sul passo a cui si riferisce, invece che
               * in un avviso sul percorso: chi legge la vede nel momento in cui
               * le serve, e chi non ha tratti a piedi non la legge affatto.
               */
              <span className="steps__note">
                {route.walkingRouted
                  ? 'Collegamento fuori dai dati del progetto, calcolato su OpenStreetMap'
                  : 'Collegamento in linea d’aria, non un percorso calcolato'}
              </span>
            ) : instruction.streetName && !instruction.text.includes(instruction.streetName) ? (
              <span className="steps__note">
                {instruction.streetName}
              </span>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );
}
