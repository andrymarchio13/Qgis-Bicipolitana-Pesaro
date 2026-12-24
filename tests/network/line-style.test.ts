/** Le linee devono restare distinguibili per chiunque, non solo per chi vede tutti i colori. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { LINE_STYLES, lineStyle } from '../../src/config/lineStyle';

type Rgb = [number, number, number];
const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string): Rgb =>
  [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255)) as Rgb;
const luminance = ([r, g, b]: Rgb): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(rgb(a)), luminance(rgb(b))];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** Matrici di Machado, Oliveira e Fernandes (2009), gravita' massima. */
const VISION: Record<string, number[][]> = {
  normale: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const lab = (hex: string, m: number[][]): Rgb => {
  const c = rgb(hex);
  const [r, g, b] = m.map((row) =>
    Math.min(1, Math.max(0, row.reduce((sum, k, i) => sum + k * c[i], 0))),
  );
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const delta = (a: Rgb, b: Rgb): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const styles = Object.entries(LINE_STYLES);
const pairs = styles.flatMap((a, i) => styles.slice(i + 1).map((b) => [a, b] as const));

describe('codice grafico delle linee', () => {
  it('copre tutte le linee dei dati', () => {
    const { lines } = JSON.parse(readFileSync('data/lines.json', 'utf8')) as {
      lines: { id: string }[];
    };
    expect(Object.keys(LINE_STYLES).sort()).toEqual(lines.map((l) => l.id).sort());
  });

  it('due linee con la stessa trama restano distinte anche per chi e’ daltonico', () => {
    for (const [name, matrix] of Object.entries(VISION)) {
      for (const [[idA, a], [idB, b]] of pairs) {
        if (a.pattern !== b.pattern) continue;
        const d = delta(lab(a.color, matrix), lab(b.color, matrix));
        expect(d, `${idA}/${idB} con ${name}`).toBeGreaterThan(25);
      }
    }
  });

  it('con vista normale tutti i colori sono distinti', () => {
    for (const [[idA, a], [idB, b]] of pairs) {
      expect(delta(lab(a.color, VISION.normale), lab(b.color, VISION.normale)), `${idA}/${idB}`)
        .toBeGreaterThan(25);
    }
  });

  it('la sigla e’ leggibile sul suo colore e il contorno sul fondo', () => {
    for (const [id, style] of styles) {
      expect(contrast(style.color, style.ink), `testo ${id}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(style.edge, '#ffffff'), `contorno ${id}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('una linea sconosciuta riceve uno stile neutro', () => {
    expect(lineStyle('99').pattern).toBe('pieno');
    expect(lineStyle(null).color).toBe(lineStyle(undefined).color);
  });
});
