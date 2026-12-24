/**
 * Schermata di navigazione a schermo intero.
 *
 * Mostra soltanto informazioni certe: manovra corrente, distanza residua e
 * tempo residuo stimato. Non annuncia svolte non deducibili dai dati.
 */
import { useMemo } from 'react';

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
  const activeLineId = navigation.currentInstruction?.lineId ?? null;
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
    instruction,
    nextInstruction: followingInstruction,
    summary,
    distanceToManeuver: navigation.distanceToManeuver,
    remainingMeters: navigation.remainingMeters,
    arrived: navigation.arrived,
    offRoute: navigation.offRoute,
    rerouting: navigation.rerouting,
    active: navigation.active,
  });

  return (
    <div className="nav-screen">
      <div className="nav-screen__banner">
        <div className="nav-screen__text">
          {navigation.arrived ? (
            <div className="nav-screen__instruction">Sei arrivato a destinazione</div>
          ) : (
            <>
              <div className="nav-screen__distance">
                {instruction && instruction.type !== 'arrive'
                  ? `Tra ${formatDistance(navigation.distanceToManeuver)}`
                  : `Ancora ${formatDistance(navigation.remainingMeters)}`}
              </div>
              <div className="nav-screen__instruction">
                {instruction ? instruction.text : 'Prosegui lungo il percorso'}
              </div>
            </>
          )}
        </div>

        {voice.supported ? (
          <button
            type="button"
            onClick={voice.toggle}
            aria-pressed={voice.enabled}
            aria-label={voice.enabled ? 'Disattiva la voce' : 'Attiva la voce'}
            title={
              voice.enabled
                ? voiceTitle(voice.voiceName, voice.isMale, voice.hasItalianVoice)
                : 'Le indicazioni non vengono lette ad alta voce'
            }
            className="nav-screen__btn"
          >
            <Icon name={voice.enabled ? 'volume' : 'volume-off'} size={24} />
          </button>
        ) : null}

        <div className="nav-screen__arrow" aria-hidden="true">
          <Icon name={instruction ? maneuverIcon(instruction) : 'arrow-up'} size={52} />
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
          snappedPosition={navigation.snappedPosition}
          showOrigin={false}
          followUser
          bearing={navigation.courseDegrees ?? position?.heading ?? null}
          cyclist
          course={navigation.courseDegrees}
          speed={position?.speed ?? null}
          interactive
        />

        {(navigation.offRoute || navigation.rerouting || gpsMessage) && (
          <div className="nav-screen__alerts">
            {navigation.rerouting ? (
              <Notice variant="info" icon="refresh">
                Ricalcolo del percorso in corso…
              </Notice>
            ) : navigation.offRoute ? (
              <Notice variant="warning">
                Stai uscendo dal percorso ({formatDistance(navigation.offRouteMeters)} di scostamento).
                Il ricalcolo parte automaticamente se continui su questa strada.
              </Notice>
            ) : gpsMessage ? (
              <Notice variant="warning" icon="satellite">
                {gpsMessage}
              </Notice>
            ) : null}
          </div>
        )}
        {/*
          Il meteo serve soprattutto qui: mentre si pedala si vuole sapere se
          sta arrivando la pioggia. Sta in basso a sinistra per non finire
          sotto gli avvisi di fuori-percorso, che occupano tutta la fascia
          alta.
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
    </div>
  );
}

/**
 * Cosa dire del comando della voce.
 *
 * Se sul dispositivo non c'e' una voce italiana maschile non la si finge:
 * quali voci esistono dipende dal sistema, non dall'app, e chi si aspettava
 * un'altra voce merita di sapere perche' sente questa.
 */
function voiceTitle(name: string | null, male: boolean, italian: boolean): string {
  if (!italian) {
    return 'Nessuna voce italiana installata su questo dispositivo: le indicazioni vengono lette con la voce predefinita del sistema.';
  }
  if (!male) {
    return `Le indicazioni vengono lette da ${name}. Su questo dispositivo non è installata una voce italiana maschile: puoi aggiungerne una dalle impostazioni di sistema.`;
  }
  return `Le indicazioni vengono lette da ${name}.`;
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
