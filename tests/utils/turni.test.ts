/** I turni verso i servizi pubblici: mai piu' di una richiesta per intervallo. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequestPacer } from '../../src/utils/requestPacer';

const INTERVALLO = 1000;

describe('turni delle richieste', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('fa partire subito la prima e distanzia le altre, in ordine', async () => {
    const turni = new RequestPacer(INTERVALLO);
    const inizio = Date.now();
    const partenze: [string, number][] = [];
    for (const nome of ['a', 'b', 'c']) {
      void turni.takeTurn().then(() => partenze.push([nome, Date.now() - inizio]));
    }
    await vi.advanceTimersByTimeAsync(INTERVALLO * 3);
    expect(partenze).toEqual([
      ['a', 0],
      ['b', INTERVALLO],
      ['c', INTERVALLO * 2],
    ]);
  });

  it('chi rinuncia mentre aspetta non fa perdere il turno agli altri', async () => {
    const turni = new RequestPacer(INTERVALLO);
    await turni.takeTurn();
    const rinuncia = new AbortController();
    const rinunciato = turni.takeTurn(rinuncia.signal).catch(() => 'rinunciato');
    const inizio = Date.now();
    const prossimo = turni.takeTurn().then(() => Date.now() - inizio);
    rinuncia.abort();
    await vi.advanceTimersByTimeAsync(INTERVALLO);
    expect(await rinunciato).toBe('rinunciato');
    expect(await prossimo).toBe(INTERVALLO);
  });
});
