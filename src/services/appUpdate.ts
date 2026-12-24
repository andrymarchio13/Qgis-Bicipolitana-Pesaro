/**
 * Passaggio alla versione nuova del sito.
 *
 * Il service worker (public/aggiornamento.js) avvisa quando ne ha una pronta,
 * di solito pochi secondi dopo l'apertura. Se nessuno ha ancora toccato la
 * pagina si ricarica subito; altrimenti si lascia finire, per non perdere un
 * percorso o una segnalazione: la versione nuova arriva alla visita dopo.
 */
const FLAG = 'aggiornato';

/** Toglie dall'indirizzo il segno lasciato dal ricaricamento. */
function cleanAddress(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(FLAG)) return;
  url.searchParams.delete(FLAG);
  window.history.replaceState(window.history.state, '', url.href);
}

export function watchForUpdates(): void {
  cleanAddress();

  let isInUse = false;
  const markInUse = (): void => {
    isInUse = true;
  };
  window.addEventListener('pointerdown', markInUse, { once: true });
  window.addEventListener('keydown', markInUse, { once: true });

  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    if ((event.data as { type?: string } | null)?.type !== 'nuova-versione') return;
    event.ports[0]?.postMessage('ricevuto');
    if (!isInUse) window.location.reload();
  });
  // Se l'ascolto parte dopo l'avviso, i messaggi in attesa arrivano adesso.
  navigator.serviceWorker.startMessages();
}
