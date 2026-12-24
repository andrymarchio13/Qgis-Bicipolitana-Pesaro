/** Caricamento in due tempi: prima la rete, poi il grafo quando serve. */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { lineStyle } from '../../src/config/lineStyle';
import { linesFile } from '../helpers';

const requested: string[] = [];
const loadStore = async () => (await import('../../src/store/useAppStore')).useAppStore;

beforeEach(() => {
  requested.length = 0;
  vi.resetModules();
  vi.stubGlobal('fetch', (url: string) => {
    const file = basename(url);
    requested.push(file);
    try {
      return Promise.resolve(new Response(readFileSync(`public/data/${file}`)));
    } catch {
      return Promise.resolve(new Response(null, { status: 404 }));
    }
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('caricamento dei dati', () => {
  it('lo schema non aspetta il grafo dei percorsi', async () => {
    const store = await loadStore();
    await store.getState().init();
    expect(store.getState().phase).toBe('data-ready');
    expect(requested).not.toContain('graph.json');
  });

  it('usa i colori della nuova identita’ e conserva quelli di QGIS', async () => {
    const store = await loadStore();
    await store.getState().init();
    for (const original of linesFile().lines) {
      const shown = store.getState().data?.linesById.get(original.id);
      expect(shown?.color).toBe(lineStyle(original.id).color);
      expect(shown?.gisColor).toBe(original.color);
    }
  });

  it('prepara il calcolo una volta sola', async () => {
    const store = await loadStore();
    await store.getState().init();
    await store.getState().prepareRouting();
    await store.getState().prepareRouting();
    expect(store.getState().phase).toBe('ready');
    expect(requested.filter((file) => file === 'graph.json')).toHaveLength(1);
  });

  it('se i dati non arrivano lo dice', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('rete assente')));
    const store = await loadStore();
    await store.getState().init();
    expect(store.getState().phase).toBe('error');
    expect(store.getState().error).toBeTruthy();
  });
});
