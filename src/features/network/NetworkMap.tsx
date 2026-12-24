/**
 * Lo schema della rete, da esplorare.
 *
 * Le stesse informazioni sono raggiungibili da tastiera e lettore di schermo
 * nell'elenco delle linee e nel menu delle fermate: per questo il disegno si
 * presenta come una sola immagine, invece di mettere sessanta soste sulla
 * strada di chi naviga con il tasto Tab.
 */
import { useCallback, useEffect } from 'react';

import { Icon } from '../../components/UI/Icon';
import type { Point } from './geometry';
import { ROUTES, STATION_LAYOUT } from './layout';
import { NetworkSheet } from './NetworkSheet';
import { useMapView } from './useMapView';
import { LABEL_MIN_SCALE, clampView, fitPoints, initialView, type Insets } from './viewport';

export interface NetworkMapProps {
  activeLines: readonly string[];
  lineId: string | null;
  stationId: string | null;
  /** Parte coperta dalla scheda aperta. */
  insets: Insets;
  /** true alla prima apertura: le linee si tracciano una volta. */
  hasIntro: boolean;
  onLine: (id: string) => void;
  onStation: (id: string) => void;
  onClear: () => void;
  /** Comandi aggiuntivi nella barra dello schema. */
  children?: React.ReactNode;
}

const STATION_SCALE = 1;
/** Margine attorno a una linea inquadrata: quanto basta ai nomi dei capolinea. */
const LINE_PADDING = 130;

export function NetworkMap({
  activeLines,
  lineId,
  stationId,
  insets,
  hasIntro,
  onLine,
  onStation,
  onClear,
  children,
}: NetworkMapProps): JSX.Element {
  const { containerRef, size, view, isAnimated, moveTo, zoomIn, zoomOut, showAll, wasDragged } =
    useMapView(insets);
  const isReady = size !== null;
  // Con una scheda aperta la scelta resta inquadrata anche se la finestra cambia;
  // senza, chi sta esplorando non si vede spostare la mappa sotto le dita.
  const frame = size && (lineId || stationId) ? `${size.width}x${size.height}` : '';

  useEffect(() => {
    if (!isReady) return;
    if (lineId) {
      const points = ROUTES.filter((route) => route.line === lineId).flatMap((r) => r.points);
      moveTo((s) => fitPoints(points, s, insets, { padding: LINE_PADDING, maxScale: 1.15 }));
    } else if (stationId && STATION_LAYOUT[stationId]) {
      const at: Point = STATION_LAYOUT[stationId].at;
      moveTo((s) =>
        clampView(
          {
            scale: STATION_SCALE,
            x: insets.left + (s.width - insets.left - insets.right) / 2 - at[0] * STATION_SCALE,
            y: insets.top + (s.height - insets.top - insets.bottom) / 2 - at[1] * STATION_SCALE,
          },
          s,
          insets,
        ),
      );
    } else {
      moveTo(initialView);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineId, stationId, isReady, frame]);

  // Identita' stabile: il disegno e' memorizzato e non va rifatto a ogni spostamento.
  const handleLine = useCallback(
    (id: string) => {
      if (!wasDragged()) onLine(id);
    },
    [wasDragged, onLine],
  );
  const handleStation = useCallback(
    (id: string) => {
      if (!wasDragged()) onStation(id);
    },
    [wasDragged, onStation],
  );

  const handleBackground = (event: React.MouseEvent): void => {
    if (wasDragged()) return;
    const target = event.target as Element;
    if (!target.closest('[data-line],[data-station],.sheet-badge')) onClear();
  };

  const isFar = view !== null && view.scale < LABEL_MIN_SCALE;

  return (
    <div
      ref={containerRef}
      className={`netmap${isFar ? ' netmap--far' : ''}${hasIntro ? ' netmap--intro' : ''}`}
      style={{ '--badge-scale': isFar && view ? 0.62 / view.scale : 1 } as React.CSSProperties}
    >
      <svg
        className="netmap__svg"
        role="img"
        aria-label="Schema della rete Bicipolitana di Pesaro in stile metropolitana. L’elenco delle linee, sotto, riporta le stesse informazioni in forma di testo."
        onClick={handleBackground}
      >
        {view ? (
          <g
            className={isAnimated ? 'netmap__view is-animated' : 'netmap__view'}
            style={{
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
            }}
          >
            <NetworkSheet
              activeLines={activeLines}
              activeStation={stationId}
              onLine={handleLine}
              onStation={handleStation}
            />
          </g>
        ) : null}
      </svg>
      <div className="netmap__tools">
        {children}
        <button type="button" className="icon-btn" onClick={zoomIn} aria-label="Ingrandisci lo schema">
          <Icon name="plus" />
        </button>
        <button type="button" className="icon-btn" onClick={zoomOut} aria-label="Riduci lo schema">
          <Icon name="minus" />
        </button>
        <button type="button" className="icon-btn" onClick={showAll} aria-label="Mostra tutta la rete">
          <Icon name="maximize" />
        </button>
      </div>
    </div>
  );
}
