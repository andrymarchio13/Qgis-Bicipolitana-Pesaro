/** Simboli e colori dei punti di interesse. */
import type { PoiCategory, PoiKind } from '../types';
import type { IconName } from './icons';

export const POI_ICON: Record<PoiCategory, IconName> = {
  fontanella: 'droplet',
  parcheggio_bici: 'parking',
  noleggio: 'key',
  officina: 'wrench',
  negozio_bici: 'store',
  altro_servizio: 'info',
  parco: 'trees',
  belvedere: 'eye',
  area_picnic: 'utensils',
  panchina: 'armchair',
  binocolo: 'binoculars',
  altro_svago: 'place',
  barriera_ciclabile: 'fence',
  barriera_doppia: 'fence',
  barriera_tripla: 'fence',
  chicane: 'shuffle',
  altra_barriera: 'warning',
  ostacolo_generico: 'warning',
};

const LEISURE = new Set([
  'parco', 'belvedere', 'area_picnic', 'panchina', 'binocolo', 'altro_svago',
]);
const SERVICES = new Set([
  'fontanella', 'parcheggio_bici', 'noleggio', 'officina', 'negozio_bici', 'altro_servizio',
]);

export const poiKindOf = (category: string): PoiKind =>
  SERVICES.has(category) ? 'servizio' : LEISURE.has(category) ? 'svago' : 'ostacolo';

/** Colore del marcatore, per distinguere i tre gruppi a colpo d'occhio. */
export const POI_KIND_COLOR: Record<PoiKind, string> = {
  servizio: '#2447a8',
  ostacolo: '#a8440c',
  svago: '#0b6b45',
};

export const poiIcon = (category: string): IconName =>
  (POI_ICON as Record<string, IconName | undefined>)[category] ?? 'place';
