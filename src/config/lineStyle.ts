/**
 * Codice grafico delle linee: colore, trama e colore del testo.
 *
 * I colori del progetto QGIS restano intatti nei file di dati. Qui vive la
 * loro versione per lo schermo, perche' quelli originali non bastano a
 * distinguere quindici linee: la 2 e la 5 hanno lo stesso azzurro, e altre
 * coppie si confondono. Ogni tinta resta nella famiglia dell'originale.
 *
 * Il colore non lavora da solo. Ogni linea ha anche una trama, e le quattro
 * trame sono assegnate in modo che due linee con la stessa trama restino
 * distinguibili anche con protanopia, deuteranopia e tritanopia: lo verifica
 * `tests/network/line-style.test.ts`.
 */

export type LinePattern = 'pieno' | 'filetto' | 'tratti' | 'punti';

export interface LineStyle {
  color: string;
  /** Contorno piu' scuro: tiene leggibili le tinte chiare sul fondo bianco. */
  edge: string;
  /** Testo dentro la sigla della linea. */
  ink: string;
  pattern: LinePattern;
}

export const INK = '#101f45';
const WHITE = '#ffffff';

export const LINE_STYLES: Readonly<Record<string, LineStyle>> = {
  '1': { color: '#d81b4c', edge: '#a30f36', ink: WHITE, pattern: 'pieno' },
  '2': { color: '#1d4c87', edge: '#12335d', ink: WHITE, pattern: 'filetto' },
  '3': { color: '#0bb25c', edge: '#067a3e', ink: INK, pattern: 'punti' },
  '4': { color: '#a7d644', edge: '#638a15', ink: INK, pattern: 'pieno' },
  '5': { color: '#34c0fa', edge: '#0f7fb0', ink: INK, pattern: 'filetto' },
  '6': { color: '#ffd327', edge: '#9a7a00', ink: INK, pattern: 'punti' },
  '7': { color: '#d610a9', edge: '#990a78', ink: WHITE, pattern: 'punti' },
  '8': { color: '#7a4fd3', edge: '#5633a0', ink: WHITE, pattern: 'tratti' },
  '9': { color: '#e98bcb', edge: '#b04a90', ink: INK, pattern: 'pieno' },
  '10': { color: '#114722', edge: '#0a2e15', ink: WHITE, pattern: 'punti' },
  '11': { color: '#6d0001', edge: '#470001', ink: WHITE, pattern: 'tratti' },
  '12': { color: '#f4af70', edge: '#a9652a', ink: INK, pattern: 'tratti' },
  '13': { color: '#029f97', edge: '#016b66', ink: INK, pattern: 'tratti' },
  A: { color: '#ff7c09', edge: '#b85200', ink: INK, pattern: 'filetto' },
  B: { color: '#7a5a42', edge: '#523a28', ink: WHITE, pattern: 'filetto' },
};

const FALLBACK: LineStyle = {
  color: '#5b6785',
  edge: '#3c4664',
  ink: WHITE,
  pattern: 'pieno',
};

export const lineStyle = (id: string | null | undefined): LineStyle =>
  (id ? LINE_STYLES[id] : undefined) ?? FALLBACK;

/** Descrizione a parole della trama, per la legenda e per chi usa un lettore. */
export const PATTERN_LABEL: Readonly<Record<LinePattern, string>> = {
  pieno: 'tratto pieno',
  filetto: 'tratto con filetto bianco',
  tratti: 'tratto con trattini bianchi',
  punti: 'tratto con punti bianchi',
};
