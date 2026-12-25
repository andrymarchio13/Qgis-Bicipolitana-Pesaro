/**
 * Dalla frase ai frammenti registrati.
 *
 * La guida dice poche frasi, montate da pezzi che si ripetono: la distanza, la
 * manovra, il nome della via. `scripts/build-voice.py` li ha registrati uno
 * per uno; qui si ricostruisce una frase scegliendo i pezzi piu' lunghi
 * disponibili. Se manca anche un solo pezzo si restituisce `null`, e la frase
 * intera passa alla voce del dispositivo: cambiare voce a meta' sarebbe peggio.
 */

/** Per ogni testo, il file con l'intonazione sospesa e quello conclusivo. */
export type ClipIndex = Readonly<Record<string, readonly [open: string, closed: string]>>;

export interface Clip {
  id: string;
  /** Silenzio dopo il frammento, in secondi. */
  pause: number;
}

const COMMA_PAUSE = 0.12;
const STOP_PAUSE = 0.35;
/** Il frammento piu' lungo registrato, contando le parole. */
const MAX_WORDS = 16;

/** La stessa normalizzazione di `key_of` in scripts/build-voice.py. */
export function clipKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/"/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[,.:]+$/, '');
}

/**
 * Toglie il nome della destinazione, che puo' essere qualunque cosa: la voce
 * registrata dice "a destinazione", il nome resta scritto sullo schermo.
 */
export function withoutDestinationName(text: string): string {
  return text
    .replace(/(sei arrivato): .*$/i, '$1 a destinazione.')
    .replace(/fino a .+?(?=, fuori dalla rete|, poi |\. In tutto|\.?$)/gi, 'fino alla destinazione');
}

/** La manovra resta chiara anche senza la via, che si legge sullo schermo. */
export const withoutStreetNames = (text: string): string => text.replace(/ su [^,.]+/g, '');

/** Pausa e intonazione dipendono dalla punteggiatura che chiude il pezzo. */
function clipFor(entry: ClipIndex[string], lastWord: string, isLast: boolean): Clip {
  const isClosed = isLast || lastWord.endsWith('.');
  const [open, closed] = entry;
  const pause = isLast ? 0 : isClosed ? STOP_PAUSE : lastWord.endsWith(',') ? COMMA_PAUSE : 0;
  return { id: (isClosed ? closed : open) || open || closed, pause };
}

/** Una parola come "constructor" non deve trovare i metodi dell'oggetto. */
const hasEntry = (index: ClipIndex, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(index, key);

export function splitIntoClips(text: string, index: ClipIndex): Clip[] | null {
  const words = withoutDestinationName(text).split(/\s+/).filter(Boolean);

  const from = (start: number): Clip[] | null => {
    if (start === words.length) return [];
    for (let end = Math.min(words.length, start + MAX_WORDS); end > start; end -= 1) {
      const key = clipKey(words.slice(start, end).join(' '));
      const entry = hasEntry(index, key) ? index[key] : undefined;
      if (!entry) continue;
      const rest = from(end);
      if (rest) return [clipFor(entry, words[end - 1], end === words.length), ...rest];
    }
    return null;
  };

  return words.length > 0 ? from(0) : null;
}
