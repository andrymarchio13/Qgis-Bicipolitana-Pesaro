/** Test del passaggio alla versione nuova del sito. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { watchForUpdates } from '../../src/services/appUpdate';

const reload = vi.fn();
const replaceState = vi.fn();
let pagina: EventTarget;
let worker: EventTarget;

function prepara(href: string): void {
  pagina = Object.assign(new EventTarget(), {
    location: { href, reload },
    history: { state: null, replaceState },
  });
  worker = Object.assign(new EventTarget(), { startMessages: () => undefined });
  vi.stubGlobal('window', pagina);
  vi.stubGlobal('navigator', { serviceWorker: worker });
}

const avvisa = (type: string): ReturnType<typeof vi.fn> => {
  const risposta = vi.fn();
  const evento = Object.assign(new Event('message'), {
    data: { type },
    ports: [{ postMessage: risposta }],
  });
  worker.dispatchEvent(evento);
  return risposta;
};

beforeEach(() => {
  reload.mockClear();
  replaceState.mockClear();
  prepara('https://esempio.test/sito/#/percorso');
});
afterEach(() => vi.unstubAllGlobals());

describe('aggiornamento del sito', () => {
  it('si ricarica se nessuno ha ancora toccato la pagina', () => {
    watchForUpdates();
    expect(avvisa('nuova-versione')).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('non interrompe chi sta usando il sito, ma risponde comunque', () => {
    watchForUpdates();
    pagina.dispatchEvent(new Event('pointerdown'));
    expect(avvisa('nuova-versione')).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
  });

  it('ignora gli altri messaggi', () => {
    watchForUpdates();
    expect(avvisa('altro')).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('ripulisce l’indirizzo conservando la pagina aperta', () => {
    prepara('https://esempio.test/sito/?aggiornato=1#/percorso');
    watchForUpdates();
    expect(replaceState).toHaveBeenCalledWith(null, '', 'https://esempio.test/sito/#/percorso');
  });
});
