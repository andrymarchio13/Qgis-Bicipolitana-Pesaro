/**
 * Distanzia le richieste a un servizio pubblico condiviso.
 *
 * Nominatim e il Valhalla di FOSSGIS ammettono una richiesta al secondo:
 * chi arriva prima del tempo aspetta il proprio turno, e chi rinuncia
 * mentre aspetta non ne consuma uno.
 */
const pause = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

export class RequestPacer {
  private lastTurnAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly minIntervalMs: number) {}

  /** Si risolve quando si puo' partire; fallisce se `signal` viene annullato. */
  async takeTurn(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw signal.reason;
    // Al risveglio un altro puo' essere gia' partito: si ricontrolla.
    for (let left = this.timeLeft(); left > 0; left = this.timeLeft()) {
      await pause(left, signal);
    }
    this.lastTurnAt = Date.now();
  }

  private timeLeft(): number {
    return this.lastTurnAt + this.minIntervalMs - Date.now();
  }
}
