/** Numeri scritti come si leggono in italiano. */
export const formatKm = (km: number): string =>
  `${km.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;

/** «25 dicembre 2026» da «2026-12-25». */
export const formatDate = (isoDay: string): string =>
  new Date(`${isoDay}T12:00:00`).toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export const formatMinutes = (minutes: number): string => `${Math.round(minutes)} min`;
