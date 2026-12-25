/**
 * Test del segno animato della posizione.
 *
 * Non si verifica che il disegno sia bello — non e' verificabile — ma le due
 * cose che possono rompere l'app: che da fermi l'animazione si spenga davvero,
 * e che senza canvas la mappa possa ripiegare sul pallino di prima invece di
 * fermarsi con un errore.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createCyclistMarker, CYCLIST_SIZE } from '../../src/components/Map/cyclistMarker';

interface FakeCanvas {
  context: Record<string, ReturnType<typeof vi.fn>>;
  /** Fotogrammi chiesti e non ancora disegnati. */
  frames: Map<number, (now: number) => void>;
  next: (now: number) => void;
}

/** Canvas finto: registra le chiamate senza disegnare nulla davvero. */
function installCanvas({ withContext = true, isStill = false } = {}): FakeCanvas {
  const context = {
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
  };

  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => (withContext ? context : null) }),
  });
  vi.stubGlobal('window', { matchMedia: () => ({ matches: isStill }) });

  const frames = new Map<number, (now: number) => void>();
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => {
    id += 1;
    frames.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (frame: number) => frames.delete(frame));
  const next = (now: number): void => {
    const pending = [...frames.values()];
    frames.clear();
    for (const callback of pending) callback(now);
  };
  return { context, frames, next };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ciclista animato', () => {
  it('non si costruisce senza un canvas, così la mappa può ripiegare sul pallino', () => {
    installCanvas({ withContext: false });
    expect(createCyclistMarker()).toBeNull();
  });

  it('non si costruisce fuori dal browser', () => {
    vi.stubGlobal('document', undefined);
    expect(createCyclistMarker()).toBeNull();
  });

  it('disegna il ciclista anche da fermo, senza chiedere altri fotogrammi', () => {
    const { context, frames } = installCanvas();
    const marker = createCyclistMarker();
    expect(marker?.element.width).toBe(CYCLIST_SIZE);
    expect(context.clearRect).toHaveBeenCalledTimes(1);
    expect(frames.size).toBe(0);
  });

  it('pedala finché ci si muove', () => {
    const { context, frames, next } = installCanvas();
    createCyclistMarker()?.setSpeed(4);
    next(100);
    next(200);
    expect(context.clearRect).toHaveBeenCalledTimes(3);
    expect(frames.size).toBe(1);
  });

  it('un punto GPS dopo l’altro non accumula animazioni', () => {
    const { frames } = installCanvas();
    const marker = createCyclistMarker();
    for (const speed of [3, 4, 5]) marker?.setSpeed(speed);
    expect(frames.size).toBe(1);
  });

  it.each([
    ['da fermo', 0],
    // Il GPS non riporta mai zero esatto: 0,1 m/s è rumore, non pedalata.
    ['con una velocità irrisoria', 0.1],
    ['con una velocità sconosciuta', null],
  ])('%s smette di disegnare, per non consumare batteria', (_name, speed) => {
    const { frames } = installCanvas();
    const marker = createCyclistMarker();
    marker?.setSpeed(4);
    marker?.setSpeed(speed);
    expect(frames.size).toBe(0);
  });

  it('uscendo dalla guida l’animazione si ferma', () => {
    const { frames } = installCanvas();
    const marker = createCyclistMarker();
    marker?.setSpeed(4);
    marker?.stop();
    expect(frames.size).toBe(0);
  });

  it('resta immobile per chi ha chiesto meno animazioni', () => {
    const { frames } = installCanvas({ isStill: true });
    createCyclistMarker()?.setSpeed(5);
    expect(frames.size).toBe(0);
  });
});
