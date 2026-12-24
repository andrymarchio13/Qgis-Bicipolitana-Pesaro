/** Le informazioni mostrate nelle schede di linee e fermate. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { ICONS, iconOr, isIconName } from '../../src/config/icons';
import { LineIndex } from '../../src/features/network/LineIndex';
import { lineLengthKm, lineRoute } from '../../src/features/network/LineSummary';
import { STATIONS, isInterchange } from '../../src/features/network/network';
import { STATION_MARKS } from '../../src/features/network/stationMarks';
import { StopStrip } from '../../src/features/network/StopStrip';
import { formatKm, formatMinutes } from '../../src/utils/format';
import { linesFile } from '../helpers';

const render = (element: JSX.Element): string =>
  renderToStaticMarkup(createElement(MemoryRouter, null, element));
const lines = linesFile().lines;

describe('schede delle linee', () => {
  it('la lunghezza mostrata e’ quella dei dati, diramazioni comprese', () => {
    for (const line of lines) {
      expect(lineLengthKm(line.id), line.id).toBeCloseTo(line.lengthMeters / 1000, 1);
    }
  });

  it('nomina i capolinea e l’eventuale diramazione', () => {
    expect(lineRoute('3')).toBe('Viale Parigi – Strada della Fornace Vecchia');
    expect(lineRoute('7')).toContain('con diramazione per');
  });

  it('elenca tutte le linee, ognuna con la propria sigla', () => {
    const linesById = new Map(lines.map((line) => [line.id, line]));
    const html = render(createElement(LineIndex, { linesById }));
    for (const line of lines) expect(html).toContain(`href="/linea/${line.id}"`);
  });

  it('distende le fermate con le coincidenze', () => {
    const html = render(createElement(StopStrip, { lineId: '3' }));
    expect(html).toContain('Ponte 25 Aprile');
    expect(html).toContain('strip__stop--interchange');
    expect(html).toContain('strip__stop--terminus');
  });
});

describe('simboli delle fermate', () => {
  it('ce n’e’ uno per fermata, e gli interscambi si distinguono', () => {
    expect(STATION_MARKS).toHaveLength(STATIONS.length);
    for (const { station, kind } of STATION_MARKS) {
      expect(kind === 'interscambio', station.name).toBe(isInterchange(station));
    }
  });
});

describe('icone e numeri', () => {
  it('sostituisce le emoji degli itinerari salvati con le versioni vecchie', () => {
    expect(iconOr('🚲', 'bike')).toBe('bike');
    expect(iconOr(undefined, 'bike')).toBe('bike');
    expect(Object.keys(ICONS).every(isIconName)).toBe(true);
    expect(isIconName('toString')).toBe(false);
  });

  it('scrive i numeri all’italiana', () => {
    expect(formatKm(9.5)).toBe('9,5 km');
    expect(formatMinutes(38.2)).toBe('38 min');
  });
});
