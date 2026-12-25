/**
 * Guida vocale della navigazione.
 *
 * Collega lo stato della navigazione all'altoparlante: decide l'annuncio con
 * `announcementFor`, tiene l'elenco di quelli gia' letti e li pronuncia una
 * volta sola.
 *
 * La preferenza (voce accesa o spenta) resta sul dispositivo: e' una scelta
 * che vale per la prossima navigazione, non per la sessione corrente soltanto.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { VOICE_REPEAT_MS } from '../config';
import type { TripSummary } from '../services/tripSummary';
import { isSpeechSupported, NavigationVoice } from '../services/voice';
import { preloadPhrases } from '../services/recordedVoice';
import { lineTexts } from '../services/routing/instructions';
import { announcementFor, phrasesFor, reroutePhrases } from '../services/voiceGuidance';
import type { Line, Route, RouteInstruction } from '../types';

const STORAGE_KEY = 'bicipolitana:voce';
const NEVER_SAID = { reroute: 0, turnBack: 0 };

export interface UseVoiceGuidanceOptions {
  route: Route | null;
  /** Le linee della rete: un ricalcolo puo' passare su ognuna. */
  lines: Map<string, Line>;
  instruction: RouteInstruction | null;
  /** La manovra dopo quella in arrivo: se e' a ridosso si annunciano insieme. */
  nextInstruction?: RouteInstruction | null;
  distanceToManeuver: number;
  remainingMeters: number;
  arrived: boolean;
  /** true se ci si e' allontanati e non si trova un altro percorso. */
  lost: boolean;
  settling: boolean;
  wrongWay: boolean;
  /** Velocita' in m/s, o null se sconosciuta. */
  speed: number | null;
  /** Il viaggio misurato, per il riepilogo detto all'arrivo. */
  summary?: TripSummary | null;
  /** true solo mentre la navigazione e' in corso. */
  active: boolean;
}

export interface UseVoiceGuidanceResult {
  /** false se il dispositivo non puo' parlare: il comando va nascosto. */
  supported: boolean;
  enabled: boolean;
  toggle: () => void;
}

function readVoicePreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    // In assenza di una scelta la voce e' accesa: e' la ragione per cui la si
    // e' chiesta, e zittirla e' un tocco.
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    // Modalita' privata o cookie bloccati: la preferenza vale per questa sola
    // navigazione, ma la voce funziona.
    return true;
  }
}

/**
 * Scarica gli audio del percorso scelto prima che si parta: la prima frase
 * esce subito, e le altre restano sul telefono anche dove manca la rete.
 */
export function useVoicePreload(
  route: Route | null,
  enabled = readVoicePreference(),
  isNeeded = false,
): void {
  useEffect(() => {
    if (enabled && route) void preloadPhrases(phrasesFor(route), isNeeded);
  }, [enabled, route, isNeeded]);
}

/**
 * Partiti, si mettono da parte anche i cambi di linea di un eventuale
 * ricalcolo. Pesano piu' delle svolte: con il risparmio dati si scaricano solo
 * quando servono.
 */
function useLinePreload(lines: Map<string, Line>, isGuiding: boolean): void {
  useEffect(() => {
    if (!isGuiding) return;
    void preloadPhrases(reroutePhrases([...lines.values()].flatMap(lineTexts)));
  }, [lines, isGuiding]);
}

export function useVoiceGuidance({
  route,
  lines,
  instruction,
  nextInstruction = null,
  distanceToManeuver,
  remainingMeters,
  arrived,
  lost,
  settling,
  wrongWay,
  speed,
  summary = null,
  active,
}: UseVoiceGuidanceOptions): UseVoiceGuidanceResult {
  const supported = useMemo(() => isSpeechSupported(), []);
  const [enabled, setEnabled] = useState(readVoicePreference);

  const voice = useRef<NavigationVoice | null>(null);
  const spoken = useRef<Set<string>>(new Set());
  const started = useRef(false);
  /** true dal ricalcolo finche' non lo si e' detto. */
  const hasNewRoute = useRef(false);
  /** Istante dell'ultimo ricalcolo, o invito a invertire, detto ad alta voce. */
  const saidAt = useRef<{ reroute: number; turnBack: number }>(NEVER_SAID);

  // L'altoparlante vive quanto il componente: costruirlo a ogni render
  // riaggancerebbe l'ascolto dell'elenco delle voci a ogni punto GPS.
  useEffect(() => {
    if (!supported) return;
    const instance = new NavigationVoice();
    voice.current = instance;
    return () => {
      instance.dispose();
      voice.current = null;
    };
  }, [supported]);

  /*
   * Ogni percorso ha i suoi annunci. Dopo un ricalcolo le manovre sono altre,
   * e quelle gia' lette non devono zittire le nuove che hanno lo stesso
   * numero d'ordine. Il viaggio pero' e' lo stesso: non si riparte da capo.
   */
  useEffect(() => {
    spoken.current.clear();
    hasNewRoute.current =
      started.current && Date.now() - saidAt.current.reroute >= VOICE_REPEAT_MS;
  }, [route?.id]);

  // Vale anche per il percorso nuovo di un ricalcolo.
  useVoicePreload(route, enabled, true);
  useLinePreload(lines, active && enabled);

  // Uscendo dalla navigazione la voce tace subito, senza finire la frase.
  useEffect(() => {
    if (active) return;
    voice.current?.cancel();
    spoken.current.clear();
    started.current = false;
    hasNewRoute.current = false;
    saidAt.current = NEVER_SAID;
  }, [active]);

  useEffect(() => {
    if (!active || !enabled || !voice.current) return;

    const announcement = announcementFor({
      route,
      instruction,
      nextInstruction,
      summary,
      distanceToManeuver,
      remainingMeters,
      arrived,
      offRoute: lost,
      rerouting: hasNewRoute.current,
      settling,
      wrongWay,
      speed,
      started: started.current,
    });
    if (!announcement) return;

    const now = Date.now();
    if (announcement.kind === 'turn-back') {
      // Resta vero finche' non si gira: si ripete, ma senza insistere.
      if (now - saidAt.current.turnBack < VOICE_REPEAT_MS) return;
      saidAt.current = { ...saidAt.current, turnBack: now };
    } else if (spoken.current.has(announcement.key)) {
      return;
    }

    spoken.current.add(announcement.key);
    if (announcement.kind === 'start') started.current = true;
    if (announcement.kind === 'reroute') {
      hasNewRoute.current = false;
      saidAt.current = { ...saidAt.current, reroute: now };
    }

    /*
     * Un annuncio ravvicinato tronca quello in anticipo: se «Tra 300 metri,
     * gira a destra» sta ancora parlando quando la svolta e' arrivata, la
     * frase utile e' la seconda. Gli altri aspettano il proprio turno.
     */
    voice.current.speak(announcement.text, {
      interrupt: announcement.kind === 'now' || announcement.kind === 'arrive',
    });
  }, [
    active,
    enabled,
    route,
    instruction,
    nextInstruction,
    summary,
    distanceToManeuver,
    remainingMeters,
    arrived,
    lost,
    settling,
    wrongWay,
    speed,
  ]);

  const toggle = useCallback(() => {
    setEnabled((current) => {
      const next = !current;
      if (!next) voice.current?.cancel();
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off');
      } catch {
        // La preferenza non si e' potuta salvare: vale per questa navigazione.
      }
      return next;
    });
  }, []);

  return { supported, enabled, toggle };
}
