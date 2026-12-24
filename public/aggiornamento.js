/*
 * Parte del service worker (vedi `importScripts` in vite.config.ts).
 *
 * Il sito si apre dalla copia salvata nel browser: dopo una pubblicazione, chi
 * tornava rivedeva la versione vecchia fino a un ricaricamento. Qui la versione
 * nuova, appena pronta, avvisa le pagine aperte. Quelle che sanno rispondere
 * decidono da sole (src/services/appUpdate.ts); le altre sono precedenti a
 * questo file, e vengono ricaricate.
 */
const REPLY_TIMEOUT_MS = 1000;
let isUpdate = false;

const pageAnswers = (client) =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => resolve(true);
    setTimeout(() => resolve(false), REPLY_TIMEOUT_MS);
    client.postMessage({ type: 'nuova-versione' }, [port2]);
  });

/* Con il solo # diverso il browser non ricaricherebbe: serve un parametro. */
const reloadUrl = (address) => {
  const url = new URL(address);
  url.searchParams.set('aggiornato', '1');
  return url.href;
};

self.addEventListener('install', () => {
  isUpdate = Boolean(self.registration.active);
});

self.addEventListener('activate', (event) => {
  if (!isUpdate) return;
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      const pages = await self.clients.matchAll({ type: 'window' });
      const answers = await Promise.all(pages.map(pageAnswers));
      // Le navigazioni non si attendono: partono solo a evento concluso.
      pages
        .filter((_, i) => !answers[i])
        .forEach((page) => page.navigate(reloadUrl(page.url)).catch(() => undefined));
    })(),
  );
});
