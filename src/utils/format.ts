/** Numeri scritti come si leggono in italiano. */
export const formatKm = (km: number): string =>
  `${km.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;

export const formatMinutes = (minutes: number): string => `${Math.round(minutes)} min`;
