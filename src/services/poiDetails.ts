/**
 * I tag di OpenStreetMap detti in italiano.
 *
 * Si traduce solo cio' che serve a chi pedala e solo i valori di cui il
 * significato e' certo. Il resto non sparisce: resta consultabile, cosi' com'e'
 * scritto nei dati, in `rawTags`.
 */
import type { Poi } from '../types';

export interface PoiFact {
  label: string;
  value: string;
}

const YES_NO: Record<string, string> = { yes: 'Sì', no: 'No' };
const LABELS: Record<string, { label: string; values?: Record<string, string> }> = {
  operator: { label: 'Gestore' },
  network: { label: 'Rete' },
  description: { label: 'Nota' },
  'description:it': { label: 'Nota' },
  capacity: { label: 'Posti' },
  fee: { label: 'Costo', values: { yes: 'A pagamento', no: 'Gratuito' } },
  access: { label: 'Accesso', values: { yes: 'Libero', no: 'Vietato' } },
  bicycle_parking: { label: 'Tipo', values: { stands: 'Rastrelliere' } },
  covered: { label: 'Coperto', values: YES_NO },
  bottle: { label: 'Riempimento borracce', values: YES_NO },
  wheelchair: {
    label: 'Accessibile in sedia a rotelle',
    values: { yes: 'Sì', limited: 'In parte', no: 'No' },
  },
  'service:bicycle:repair': { label: 'Riparazioni', values: YES_NO },
  'service:bicycle:pump': { label: 'Pompa', values: YES_NO },
  foot: { label: 'A piedi', values: { yes: 'Passaggio consentito', no: 'Passaggio vietato' } },
  cycle_barrier: { label: 'Barriera', values: { double: 'Doppia', triple: 'Tripla', single: 'Singola' } },
  backrest: { label: 'Schienale', values: YES_NO },
  material: { label: 'Materiale', values: { wood: 'Legno' } },
};
const PAYMENTS: Record<string, string> = {
  'payment:cash': 'contanti',
  'payment:debit_cards': 'bancomat',
  'payment:credit_cards': 'carte di credito',
};
const TECHNICAL = new Set(['full_id', 'osm_id', 'osm_type']);

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function address(tags: Poi['tags']): PoiFact[] {
  const street = tags['addr:street'];
  if (!street) return [];
  const number = tags['addr:housenumber'];
  return [{ label: 'Indirizzo', value: number ? `${street}, ${number}` : street }];
}

function payments(tags: Poi['tags']): PoiFact[] {
  const accepted = Object.entries(PAYMENTS)
    .filter(([key]) => tags[key] === 'yes')
    .map(([, name]) => name);
  return accepted.length > 0
    ? [{ label: 'Pagamento', value: capitalize(accepted.join(', ')) }]
    : [];
}

function checkedOn(tags: Poi['tags']): PoiFact[] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tags.check_date ?? '');
  return match
    ? [{ label: 'Verificato su OpenStreetMap', value: `${match[3]}/${match[2]}/${match[1]}` }]
    : [];
}

export function poiFacts(poi: Poi): PoiFact[] {
  const access: PoiFact[] =
    poi.kind === 'ostacolo' && poi.bicycleAccessLabel
      ? [{ label: 'In bicicletta', value: poi.bicycleAccessLabel }]
      : [];
  const width: PoiFact[] = poi.maxWidthMeters
    ? [{ label: 'Larghezza massima', value: `${poi.maxWidthMeters.replace('.', ',')} m` }]
    : [];
  const known = Object.entries(LABELS).flatMap(([key, { label, values }]) => {
    const raw = poi.tags[key];
    if (!raw) return [];
    if (!values) return [{ label, value: raw }];
    // Un valore che non conosciamo resta fra i dati originali, non si inventa.
    return values[raw] ? [{ label, value: values[raw] }] : [];
  });
  return [...access, ...width, ...address(poi.tags), ...known, ...payments(poi.tags), ...checkedOn(poi.tags)];
}

/** Tutti i tag, senza gli identificativi interni. */
export const rawTags = (poi: Poi): [string, string][] =>
  Object.entries(poi.tags).filter(([key]) => !TECHNICAL.has(key));
