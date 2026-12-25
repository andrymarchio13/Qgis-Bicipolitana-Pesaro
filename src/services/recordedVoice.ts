/**
 * Riproduzione della voce registrata.
 *
 * I frammenti si scaricano quando servono e si montano con l'orologio della
 * Web Audio API, che li accosta senza i vuoti di un elemento <audio>.
 */
import { voiceUrl } from "../config";
import {
  splitIntoClips,
  withoutStreetNames,
  type Clip,
  type ClipIndex,
} from "./voiceClips";

/**
 * Quanto si aspetta la rete: oltre, parla il dispositivo. Vale solo per lo
 * scaricamento: se l'audio c'e' gia' e il telefono e' lento a prepararlo,
 * cambiare voce non farebbe arrivare prima l'indicazione.
 */
const LOAD_TIMEOUT_MS = 3500;
const START_DELAY = 0.04;

let context: AudioContext | null = null;
let indexRequest: Promise<ClipIndex> | null = null;
const files = new Map<string, Promise<ArrayBuffer>>();

async function get(name: string): Promise<Response> {
  const response = await fetch(voiceUrl(name));
  if (!response.ok)
    throw new Error(`Audio non disponibile: ${name} (${response.status})`);
  return response;
}

function loadIndex(): Promise<ClipIndex> {
  indexRequest ??= get("indice.json")
    .then((response) => response.json() as Promise<{ frasi: ClipIndex }>)
    .then((file) => file.frasi)
    .catch((error: unknown) => {
      indexRequest = null; // la prossima frase riprova
      throw error;
    });
  return indexRequest;
}

function loadFile(id: string): Promise<ArrayBuffer> {
  const known = files.get(id);
  if (known) return known;
  const request = get(`${id}.mp3`)
    .then((response) => response.arrayBuffer())
    .catch((error: unknown) => {
      files.delete(id);
      throw error;
    });
  files.set(id, request);
  return request;
}

const timeout = (ms: number): Promise<never> =>
  new Promise((_, reject) => {
    setTimeout(
      () => reject(new Error("La voce registrata non è arrivata in tempo")),
      ms,
    );
  });

export const isRecordedVoiceSupported = (): boolean =>
  typeof window !== "undefined" && "AudioContext" in window;

/** Va chiamata dentro un tocco: prima, i browser non lasciano suonare nulla. */
export function unlockRecordedVoice(): void {
  if (!isRecordedVoiceSupported()) return;
  context ??= new AudioContext();
  void context.resume();
  // Su iPhone la guida deve sentirsi anche con la suoneria spenta.
  const { audioSession } = navigator as Navigator & {
    audioSession?: { type: string };
  };
  if (audioSession) audioSession.type = "playback";
}

/**
 * Scarica in anticipo gli audio di queste frasi, cosi' restano fuori rete. Con
 * il risparmio dati si aspetta che la guida sia avviata (`isNeeded`).
 */
export async function preloadPhrases(
  phrases: string[],
  isNeeded = false,
): Promise<void> {
  if (!isRecordedVoiceSupported()) return;
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean };
  };
  if (connection?.saveData && !isNeeded) return;
  try {
    const index = await loadIndex();
    const ids = new Set(
      phrases.flatMap((p) => splitIntoClips(p, index) ?? []).map((c) => c.id),
    );
    await Promise.allSettled([...ids].map(loadFile));
  } catch {
    // Senza indice parla la voce del dispositivo: non c'e' nulla da segnalare.
  }
}

interface Downloaded {
  clip: Clip;
  data: ArrayBuffer;
}

interface Playable {
  clip: Clip;
  buffer: AudioBuffer;
}

const decode = (
  parts: Downloaded[],
  audio: AudioContext,
): Promise<Playable[]> =>
  Promise.all(
    parts.map(async ({ clip, data }) => ({
      clip,
      // La decodifica consuma i dati: se ne passa una copia.
      buffer: await audio.decodeAudioData(data.slice(0)),
    })),
  );

export class RecordedVoice {
  private playing: AudioBufferSourceNode[] = [];
  private busyUntil = 0;
  /** Cambia a ogni interruzione: una frase ancora in arrivo non deve partire. */
  private turn = 0;

  /**
   * Dice la frase dopo quelle in corso. Restituisce `false` se non puo': chi
   * chiama la affida alla voce del dispositivo.
   */
  async say(text: string): Promise<boolean> {
    if (await this.attempt(text)) return true;
    // Fuori rete puo' mancare solo il nome della via: meglio tacere quello che
    // cambiare voce a meta' viaggio.
    const short = withoutStreetNames(text);
    return short !== text && this.attempt(short);
  }

  private async attempt(text: string): Promise<boolean> {
    if (!context) return false;
    const { turn } = this;
    const audio = context;
    try {
      const downloaded = await Promise.race([
        this.download(text, audio),
        timeout(LOAD_TIMEOUT_MS),
      ]);
      if (turn !== this.turn) return true; // superata da un'altra: non va piu' detta
      if (!downloaded) return false;
      const ready = await decode(downloaded, audio);
      if (turn !== this.turn) return true;
      this.schedule(ready, audio);
      return true;
    } catch {
      return turn !== this.turn;
    }
  }

  stop(): void {
    this.turn += 1;
    this.busyUntil = 0;
    for (const source of this.playing) source.stop();
    this.playing = [];
  }

  /** Finita la navigazione l'audio si sospende: acceso consumerebbe batteria. */
  release(): void {
    this.stop();
    if (context?.state === "running") void context.suspend();
  }

  private async download(
    text: string,
    audio: AudioContext,
  ): Promise<Downloaded[] | null> {
    const clips = splitIntoClips(text, await loadIndex());
    if (!clips) return null;
    // Lo schermo spento o una telefonata sospendono l'audio.
    if (audio.state !== "running") await audio.resume();
    return Promise.all(
      clips.map(async (clip) => ({ clip, data: await loadFile(clip.id) })),
    );
  }

  private schedule(parts: Playable[], audio: AudioContext): void {
    let at = Math.max(audio.currentTime + START_DELAY, this.busyUntil);
    for (const { clip, buffer } of parts) {
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      source.onended = () => {
        this.playing = this.playing.filter((other) => other !== source);
      };
      source.start(at);
      this.playing = [...this.playing, source];
      at += buffer.duration + clip.pause;
    }
    this.busyUntil = at + 0.3;
  }
}
