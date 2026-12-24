/**
 * Icone della mappa geografica.
 *
 * MapLibre accetta immagini, non SVG: le stesse forme usate nell'interfaccia
 * vengono quindi tracciate su un canvas e registrate. Cosi' una fontanella ha
 * lo stesso simbolo sulla mappa, nei filtri e negli elenchi.
 */
import type maplibregl from 'maplibre-gl';

import { ICONS, type IconName, type IconNode } from '../../config/icons';
import { LINE_STYLES, type LineStyle } from '../../config/lineStyle';
import { POI_ICON, POI_KIND_COLOR, poiKindOf } from '../../config/poi';
import { REPORT_TYPES } from '../../services/reports';
import {
  createCyclistMarker,
  CYCLIST_ICON_ID,
  CYCLIST_PIXEL_RATIO,
  type CyclistMarker,
} from './cyclistMarker';

const ICON_SIZE = 48;
const BADGE = { width: 56, height: 48, radius: 12 };
const PIXEL_RATIO = 2;

/** Nome dell'icona registrata per una categoria di POI. */
export const iconIdFor = (category: string): string => `poi-${category}`;

/** Nome dell'icona registrata per un tipo di segnalazione. */
export const reportIconIdFor = (type: string): string => `report-${type}`;

/** Nome della sigla registrata per una linea. */
export const lineBadgeIdFor = (lineId: string): string => `line-${lineId}`;

const context2d = (width: number, height: number): CanvasRenderingContext2D | null => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
};

type Shape = IconNode[number];

function shapePath([tag, attributes]: Shape): Path2D {
  const n = (key: string): number => Number(attributes[key] ?? 0);
  if (tag === 'path') return new Path2D(String(attributes.d));
  const path = new Path2D();
  if (tag === 'circle') path.arc(n('cx'), n('cy'), n('r'), 0, Math.PI * 2);
  else if (tag === 'ellipse') path.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, Math.PI * 2);
  else if (tag === 'rect') path.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx'));
  else if (tag === 'line') {
    path.moveTo(n('x1'), n('y1'));
    path.lineTo(n('x2'), n('y2'));
  } else if (tag === 'polyline' || tag === 'polygon') {
    const close = tag === 'polygon' ? 'Z' : '';
    return new Path2D(`M${String(attributes.points)}${close}`);
  }
  return path;
}

function drawIcon(name: IconName, color: string): ImageData | null {
  const context = context2d(ICON_SIZE, ICON_SIZE);
  if (!context) return null;
  const scale = (ICON_SIZE * 0.8) / 24;
  context.translate(ICON_SIZE * 0.1, ICON_SIZE * 0.1);
  context.scale(scale, scale);
  context.strokeStyle = color;
  context.lineWidth = 2.4;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const shape of ICONS[name]) context.stroke(shapePath(shape));
  return context.getImageData(0, 0, ICON_SIZE, ICON_SIZE);
}

function drawLineBadge(id: string, { color, ink }: LineStyle): ImageData | null {
  const context = context2d(BADGE.width, BADGE.height);
  if (!context) return null;
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.roundRect(0, 0, BADGE.width, BADGE.height, BADGE.radius);
  context.fill();
  context.fillStyle = color;
  context.beginPath();
  context.roundRect(4, 4, BADGE.width - 8, BADGE.height - 8, BADGE.radius - 3);
  context.fill();
  context.fillStyle = ink;
  context.font = '700 30px "Titillium Web", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(id, BADGE.width / 2, BADGE.height / 2 + 2);
  return context.getImageData(0, 0, BADGE.width, BADGE.height);
}

const addImage = (instance: maplibregl.Map, id: string, image: ImageData | null): void => {
  if (image && !instance.hasImage(id)) instance.addImage(id, image, { pixelRatio: PIXEL_RATIO });
};

/**
 * Registra tutte le icone. Il riferimento al ciclista serve dopo: la cadenza
 * della pedalata va aggiornata a ogni punto GPS.
 */
export function registerIcons(
  instance: maplibregl.Map,
  cyclist: { current: CyclistMarker | null },
): void {
  for (const [category, icon] of Object.entries(POI_ICON)) {
    addImage(instance, iconIdFor(category), drawIcon(icon, POI_KIND_COLOR[poiKindOf(category)]));
  }
  for (const look of REPORT_TYPES) {
    addImage(instance, reportIconIdFor(look.type), drawIcon(look.icon, '#ffffff'));
  }
  for (const [id, style] of Object.entries(LINE_STYLES)) {
    addImage(instance, lineBadgeIdFor(id), drawLineBadge(id, style));
  }
  if (instance.hasImage(CYCLIST_ICON_ID)) return;
  const marker = createCyclistMarker();
  if (!marker) return;
  cyclist.current = marker;
  instance.addImage(CYCLIST_ICON_ID, marker, { pixelRatio: CYCLIST_PIXEL_RATIO });
}
