import { existsSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Il percorso base è configurabile perché su GitHub Pages il sito vive in una
 * sottocartella (`/<nome-repo>/`). In CI viene passato via BASE_PATH.
 */
const base = process.env.BASE_PATH ?? '/';

/**
 * TLS solo su richiesta esplicita (`npm run dev:mobile`).
 *
 * Lo sviluppo normale resta in HTTP: su `localhost` i browser considerano
 * l'origine sicura, quindi anche la geolocalizzazione funziona e non serve
 * alcun certificato. Dal telefono invece si apre l'indirizzo di rete, che
 * origine sicura non è: lì senza HTTPS il browser nega la posizione a
 * prescindere dall'app, e serve il certificato generato da `npm run cert`.
 */
function devHttps(mode: string) {
  if (mode !== 'mobile') return undefined;
  const key = 'certs/dev.key';
  const cert = 'certs/dev.crt';
  if (!existsSync(key) || !existsSync(cert)) {
    throw new Error(
      'Certificati mancanti in certs/. Esegui `npm run cert` prima di `npm run dev:mobile`.',
    );
  }
  return { key: readFileSync(key), cert: readFileSync(cert) };
}

export default defineConfig(({ mode }) => ({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Bicipolitana di Pesaro',
        short_name: 'Bicipolitana',
        description:
          'Schema della rete, linee, fermate e coincidenze della Bicipolitana di Pesaro. Calcola il tuo percorso in bicicletta.',
        lang: 'it',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#101f45',
        categories: ['travel', 'navigation', 'maps'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // I dati del progetto sono statici e vanno resi disponibili offline;
        // il grafo di routing supera la soglia predefinita di 2 MB.
        importScripts: ['aggiornamento.js'],
        globIgnores: ['aggiornamento.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        runtimeCaching: [
          {
            // La voce della guida: restano sul telefono solo le frasi dei
            // percorsi scelti. Un audio modificato cambia nome, l'indice no.
            urlPattern: ({ url }) => url.pathname.endsWith('/voce/indice.json'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'bicipolitana-voce-indice' },
          },
          {
            urlPattern: ({ url }) => /\/voce\/\w+\.mp3$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'bicipolitana-voce',
              expiration: { maxEntries: 800, maxAgeSeconds: 60 * 60 * 24 * 180 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Dati GIS del progetto: prima la cache, aggiornata in background.
            urlPattern: ({ url }) => url.pathname.includes('/data/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'bicipolitana-dati',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Definizione dello stile vettoriale: senza di essa, offline la
            // mappa resta vuota anche con le mattonelle in cache. Si aggiorna
            // in background perche' il provider puo' cambiare lo stile.
            urlPattern: ({ url }) =>
              url.host.includes('tiles.openfreemap.org') && url.pathname.includes('/styles/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'bicipolitana-style',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Mattonelle della mappa: cache limitata, mai un download massivo.
            // Sono elencati sia il provider vettoriale predefinito sia i
            // provider raster su cui l'applicazione ripiega.
            urlPattern: ({ url }) =>
              (url.host.includes('tiles.openfreemap.org') &&
                !url.pathname.includes('/styles/') &&
                !url.pathname.includes('/fonts/')) ||
              url.host.includes('tile.openstreetmap.org'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'bicipolitana-tiles',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 14 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Glifi delle etichette: quelli dello stile predefinito e quelli
            // del fallback raster, che porta un endpoint proprio.
            urlPattern: ({ url }) =>
              (url.host.includes('tiles.openfreemap.org') && url.pathname.includes('/fonts/')) ||
              url.host.includes('fonts.openmaptiles.org'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'bicipolitana-glyphs',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: { https: devHttps(mode) },
  preview: { https: devHttps(mode) },
  build: {
    target: 'es2020',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          maplibre: ['maplibre-gl'],
          react: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Nei test il servizio pedonale e' finto: non serve aspettare il turno.
    env: { VITE_WALK_ROUTING_MIN_INTERVAL_MS: '0' },
  },
}));
