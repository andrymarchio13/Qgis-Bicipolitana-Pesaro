/** Test della voce registrata: ogni frase della guida si monta dai frammenti. */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { spokenDuration } from '../../src/services/tripSummary';
import { spokenDistance } from '../../src/services/voice';
import {
  clipKey,
  splitIntoClips,
  withoutDestinationName,
  type ClipIndex,
} from '../../src/services/voiceClips';
import { linesFile } from '../helpers';
import { lineTexts, turnTexts } from '../../src/services/routing/instructions';
import { phrasesFor, reroutePhrases } from '../../src/services/voiceGuidance';
import type { Route } from '../../src/types';

const leggi = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;

const indice = leggi<{ frasi: ClipIndex }>('public/voce/indice.json').frasi;
const grafo = leggi<{ edges: { n?: string }[] }>('public/data/graph.json');
const linee = leggi<{ lines: { id: string }[] }>('public/data/lines.json');

const finto: ClipIndex = {
  'tra 300 metri': ['a', ''],
  'svolta a destra': ['b1', 'b2'],
  'su via rossini': ['c1', 'c2'],
  'poi subito': ['', 'x'],
  'poi subito svolta a sinistra': ['d1', 'd2'],
};

describe('montaggio delle frasi', () => {
  it('sceglie intonazione e pausa dalla punteggiatura', () => {
    expect(splitIntoClips('Tra 300 metri, svolta a destra su Via Rossini.', finto)).toEqual([
      { id: 'a', pause: 0.12 },
      { id: 'b1', pause: 0 },
      { id: 'c2', pause: 0 },
    ]);
  });

  it('preferisce il frammento più lungo', () => {
    const pezzi = splitIntoClips('Svolta a destra, poi subito svolta a sinistra.', finto);
    expect(pezzi?.map((p) => p.id)).toEqual(['b1', 'd2']);
  });

  it('rinuncia a tutta la frase se manca anche un solo pezzo', () => {
    expect(splitIntoClips('Svolta a destra su Via Inventata.', finto)).toBeNull();
    expect(splitIntoClips('', finto)).toBeNull();
    expect(splitIntoClips('constructor', finto)).toBeNull();
  });

  it('non pronuncia il nome della destinazione, che non è registrato', () => {
    const casi = [
      ['Sei arrivato: Rocca Costanza.', 'Sei arrivato a destinazione.'],
      [
        'Si parte. Vai a piedi fino a Via G. Rossini, 3. In tutto 300 metri.',
        'Si parte. Vai a piedi fino alla destinazione. In tutto 300 metri.',
      ],
      [
        'Pedala fino a Baia Flaminia, fuori dalla rete del progetto.',
        'Pedala fino alla destinazione, fuori dalla rete del progetto.',
      ],
      ['Prosegui a piedi fino alla destinazione.', 'Prosegui a piedi fino alla destinazione.'],
    ];
    for (const [scritto, detto] of casi) expect(withoutDestinationName(scritto)).toBe(detto);
  });

  it('normalizza apostrofi, virgolette e punteggiatura', () => {
    expect(clipKey(' Raggiungi a piedi l’inizio, ')).toBe("raggiungi a piedi l'inizio");
    expect(clipKey('Ponte Ciclopedonale "25 Aprile".')).toBe('ponte ciclopedonale 25 aprile');
  });
});

describe('copertura della voce registrata', () => {
  const mancanti = (frasi: string[]): string[] =>
    frasi.filter((frase) => splitIntoClips(frase, indice) === null);

  it('copre tutte le vie del grafo', () => {
    const vie = [...new Set(grafo.edges.flatMap((e) => (e.n ? [e.n] : [])))];
    expect(vie.length).toBeGreaterThan(900);
    const frasi = vie.flatMap((via) => [
      `Ora, svolta a destra su ${via}, poi svolta a sinistra su ${via}.`,
      `Si parte. Parti su ${via}. In tutto 2 chilometri.`,
    ]);
    expect(mancanti(frasi)).toEqual([]);
  });

  it('copre tutte le linee', () => {
    const frasi = linee.lines.flatMap(({ id }) => [
      `Si parte. Parti sulla Linea ${id}. In tutto 900 metri.`,
      `Tra 150 metri, passa alla Linea ${id}, poi subito mantieni la destra.`,
      `Ora, immettiti sulla Linea ${id}.`,
      `Ora, lascia la Linea ${id} su Viale Trieste.`,
    ]);
    expect(mancanti(frasi)).toEqual([]);
  });

  it('copre le distanze e il riepilogo dell’arrivo', () => {
    const metri = Array.from({ length: 4000 }, (_, i) => i * 10);
    expect(mancanti(metri.map((m) => `In tutto ${spokenDistance(m)}.`))).toEqual([]);
    const minuti = Array.from({ length: 9 * 60 }, (_, i) => i);
    const riepiloghi = minuti.map(
      (m) =>
        `Hai percorso 2 chilometri in ${spokenDuration(m * 60)}, a una media di 14 chilometri orari. 72 per cento sulla Bicipolitana.`,
    );
    expect(mancanti(riepiloghi)).toEqual([]);
  });

  it('copre i tratti fuori rete e le manovre a catena', () => {
    const istruzioni = [
      'Raggiungi a piedi l’inizio del percorso ciclabile',
      'Raggiungi in bicicletta l’inizio del percorso ciclabile',
      'Svolta secca a sinistra',
      'Mantieni la destra su Viale Trieste',
      'Inverti la marcia',
      'Prosegui a piedi fino a Piazza del Popolo',
      'Pedala fino a Piazza del Popolo, fuori dalla rete del progetto',
      'Sei arrivato: Piazza del Popolo',
    ];
    const route = {
      id: 'prova',
      distanceMeters: 3200,
      instructions: istruzioni.map((text, index) => ({
        index,
        text,
        type: index === istruzioni.length - 1 ? 'arrive' : 'left',
        offsetMeters: index * 40,
        distanceMeters: 40,
      })),
    } as unknown as Route;
    const frasi = phrasesFor(route);
    expect(frasi.length).toBeGreaterThan(20);
    expect(mancanti(frasi)).toEqual([]);
  });

  it('copre ogni manovra che un ricalcolo può richiedere', () => {
    const linee = linesFile().lines.flatMap(lineTexts);
    expect(linee).toHaveLength(linesFile().lines.length * 3);
    expect(mancanti(reroutePhrases([...turnTexts(), ...linee]))).toEqual([]);
  });

  it('fuori rete ha già gli audio di ogni manovra di un ricalcolo', () => {
    const manovre = [...turnTexts(), ...linesFile().lines.flatMap(lineTexts)].map(
      (testo) => testo.charAt(0).toLowerCase() + testo.slice(1),
    );
    const audio = (frasi: string[]): string[] =>
      frasi.flatMap((frase) => (splitIntoClips(frase, indice) ?? []).map((clip) => clip.id));
    const partenza = { id: 'x', distanceMeters: 1600, instructions: [] } as unknown as Route;
    const scaricati = new Set(audio([...phrasesFor(partenza), ...reroutePhrases(manovre)]));

    const possibili = manovre.flatMap((testo, i) => {
      const dopo = manovre[(i + 1) % manovre.length];
      return ['Ora', 'Tra 100 metri', 'Tra 600 metri'].flatMap((quando) => [
        `${quando}, ${testo}.`,
        `${quando}, ${testo}, poi ${dopo}.`,
        `${quando}, ${testo}, poi subito ${dopo}.`,
      ]);
    });
    expect(audio(possibili).filter((id) => !scaricati.has(id))).toEqual([]);
  });

  it('ha un file per ogni voce dell’indice', () => {
    const file = [...new Set(Object.values(indice).flat())].filter(Boolean);
    expect(file.filter((id) => !existsSync(`public/voce/${id}.mp3`))).toEqual([]);
  });
});
