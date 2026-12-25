/**
 * Percorso di ogni linea come lo scrive la legenda della «Pesaro Citymap
 * Bicycle», edizione 2024, pubblicata dal Comune. Le linee 12 e 13 non ci sono.
 */
export const OFFICIAL_ROUTES: Readonly<Record<string, string>> = {
  '1': 'Porto – Centro – Piazzale della Libertà',
  '2': 'Porto – Fosso Sejore – Fano',
  '3': 'Baia Flaminia – Borgo Santa Maria',
  '4': 'Centro – Muraglia',
  '5': 'Mare – Campus/Santa Veneranda',
  '6': 'Centro – Pantano',
  '7': 'Centro – Villa Fastiggi/Pentagono',
  '8': 'Centro – Villa San Martino',
  '9': 'Centro – Villa San Martino',
  '10': 'Tombaccia – Villa San Martino',
  '11': 'Centro – Santa Maria delle Fabbrecce',
  A: 'Cattabrighe – Muraglia',
  B: 'Celletta – Ospedale Muraglia',
};
