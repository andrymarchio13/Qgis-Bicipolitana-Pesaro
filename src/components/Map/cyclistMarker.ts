/**
 * Il segno della posizione durante la navigazione: un ciclista che pedala.
 *
 * Un cerchio dice dove sei ma non dice nulla di come ti stai muovendo. Qui il
 * segno e' un ciclista visto dall'alto, disegnato fotogramma per fotogramma su
 * un canvas appoggiato alla mappa: le gambe pedalano, il corpo oscilla sui
 * pedali e la cadenza segue la velocita' reale letta dal GPS. Fermi, la pedalata
 * si ferma. Non e' un livello della mappa: cosi' si sposta subito anche quando
 * il telefono e' lento, e pedalare non costringe a ridisegnare tutta la mappa.
 *
 * Vista dall'alto e non di profilo perche' l'icona ruota con la mappa: di
 * profilo sarebbe capovolta ogni volta che si va verso ovest, mentre dall'alto
 * resta corretta in qualsiasi orientamento e a mappa inclinata.
 *
 * Il disegno e' vettoriale e non un'immagine: pesa nulla da scaricare, resta
 * nitido su qualsiasi densita' di schermo e i colori restano quelli del tema.
 */

/** Lato dell'immagine in pixel di trama. */
export const CYCLIST_SIZE = 192;

/** Il disegno e' in unita' da 64 per lato: qui diventa pixel di trama. */
const SCALE = CYCLIST_SIZE / 64;

/** Cadenza di pedalata da fermi e a regime, in pedalate al secondo. */
const CADENCE_IDLE_HZ = 0;
const CADENCE_MIN_HZ = 0.9;
const CADENCE_MAX_HZ = 1.6;

/** Velocita' (m/s) a cui la pedalata raggiunge la cadenza massima. ~22 km/h. */
const CADENCE_FULL_SPEED = 6;

/** La pedalata e' lenta: venticinque disegni al secondo bastano, e scaldano meno. */
const FRAME_SECONDS = 0.04;

/** Dopo una pausa del browser la pedalata riprende, non recupera i giri persi. */
const MAX_STEP_SECONDS = 0.1;

/** Sotto questa velocita' si considera fermo: il GPS non e' mai esattamente 0. */
const STOPPED_SPEED = 0.4;

const COBALTO = '#2447a8';
const COBALTO_SCURO = '#1a3583';
const COBALTO_CHIARO = '#7d9bea';
const SCURO = '#101f45';

export interface CyclistMarker {
  element: HTMLCanvasElement;
  /** Velocita' corrente in m/s: regola la cadenza della pedalata. */
  setSpeed: (metersPerSecond: number | null) => void;
  /** Ferma l'animazione: serve quando il segno esce dalla mappa. */
  stop: () => void;
}

/** Chi ha chiesto meno animazioni riceve un ciclista fermo, non un'icona diversa. */
function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function roundedBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
): void {
  const radius = Math.min(width, height) / 2;
  ctx.fillStyle = color;
  ctx.beginPath();
  // `roundRect` non esiste su tutti i browser che l'app dichiara di
  // supportare: il percorso si costruisce a mano.
  const left = x - width / 2;
  const top = y - height / 2;
  ctx.moveTo(left + radius, top);
  ctx.arcTo(left + width, top, left + width, top + height, radius);
  ctx.arcTo(left + width, top + height, left, top + height, radius);
  ctx.arcTo(left, top + height, left, top, radius);
  ctx.arcTo(left, top, left + width, top, radius);
  ctx.closePath();
  ctx.fill();
}

/**
 * Disegna un fotogramma.
 *
 * `phase` e' l'angolo della pedivella in radianti: da qui derivano la
 * posizione delle due gambe (opposte di mezzo giro) e l'oscillazione del
 * busto, che e' quello che rende la pedalata riconoscibile.
 */
function drawFrame(ctx: CanvasRenderingContext2D, phase: number, moving: boolean): void {
  ctx.clearRect(0, 0, CYCLIST_SIZE, CYCLIST_SIZE);
  ctx.save();
  ctx.translate(CYCLIST_SIZE / 2, CYCLIST_SIZE / 2);
  ctx.scale(SCALE, SCALE);

  // --- Freccia: dice da che parte si sta andando.
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.lineTo(11, -16);
  ctx.lineTo(-11, -16);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = COBALTO;
  ctx.fill();

  // --- Pastiglia bianca di fondo: stacca su qualsiasi cartografia.
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Il velo blu lascia scoperto un anello bianco: e' quello che tiene il
  // segno leggibile anche sopra una macchia scura della cartografia.
  ctx.fillStyle = 'rgba(36, 71, 168, 0.16)';
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.fill();

  // --- Bicicletta. Dall'alto si vedono le due ruote in fila e il manubrio.
  roundedBar(ctx, 0, 13, 3.4, 13, SCURO); // ruota posteriore
  roundedBar(ctx, 0, -12, 3.4, 13, SCURO); // ruota anteriore
  roundedBar(ctx, 0, 0, 2.6, 24, '#101f45'); // telaio
  roundedBar(ctx, 0, -9, 20, 3, '#101f45'); // manubrio

  /*
   * Il busto oscilla di poco e in fase con la pedalata: e' il dettaglio che
   * distingue un ciclista che pedala da un adesivo che scivola sulla mappa.
   */
  const sway = moving ? Math.sin(phase) : 0;
  ctx.save();
  ctx.rotate(sway * 0.05);
  ctx.translate(sway * 0.7, 0);

  /*
   * Gambe: mezzo giro di sfasamento fra destra e sinistra. Stanno larghe e
   * sporgono sotto il busto di proposito — a queste dimensioni il
   * movimento si legge solo se avviene fuori dalla sagoma, e la pedalata e'
   * proprio quello che questo segno deve mostrare.
   */
  const legOffset = (angle: number): number => (moving ? Math.cos(angle) * 4.5 : 0);
  roundedBar(ctx, -6.2, 7 + legOffset(phase), 5, 15, COBALTO_SCURO);
  roundedBar(ctx, 6.2, 7 + legOffset(phase + Math.PI), 5, 15, COBALTO_SCURO);

  // Braccia: dalle spalle alle estremita' del manubrio.
  ctx.strokeStyle = COBALTO_SCURO;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 4, -3);
    ctx.lineTo(side * 8.5, -8.5);
    ctx.stroke();
  }

  // Busto, piu' stretto delle gambe cosi' la pedalata resta scoperta.
  roundedBar(ctx, 0, 1, 11, 16, COBALTO);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, -1.5, 3, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Casco. Una sola presa d'aria centrale: due, affiancate, a questa
  // dimensione si leggono come un paio d'occhi.
  ctx.fillStyle = COBALTO_CHIARO;
  ctx.beginPath();
  ctx.arc(0, -6, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = SCURO;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  roundedBar(ctx, 0, -6.5, 1.8, 6, SCURO);

  ctx.restore();
  ctx.restore();
}

/**
 * Costruisce il ciclista. Restituisce `null` se il canvas non e' disponibile:
 * in quel caso la mappa mostra il pallino.
 */
export function createCyclistMarker(): CyclistMarker | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  canvas.width = CYCLIST_SIZE;
  canvas.height = CYCLIST_SIZE;
  canvas.className = 'map-cyclist';

  const still = prefersReducedMotion();
  let phase = 0;
  let cadenceHz = CADENCE_IDLE_HZ;
  let lastFrameAt = 0;
  let frame = 0;

  const pedal = (now: number): void => {
    frame = requestAnimationFrame(pedal);
    const elapsed = (now - lastFrameAt) / 1000;
    if (elapsed < FRAME_SECONDS) return;
    lastFrameAt = now;
    phase += Math.min(elapsed, MAX_STEP_SECONDS) * cadenceHz * Math.PI * 2;
    drawFrame(ctx, phase, true);
  };
  const stop = (): void => {
    if (frame !== 0) cancelAnimationFrame(frame);
    frame = 0;
  };

  drawFrame(ctx, phase, false);

  return {
    element: canvas,
    stop,
    setSpeed(metersPerSecond) {
      const isMoving = !still && metersPerSecond !== null && metersPerSecond >= STOPPED_SPEED;
      if (!isMoving) {
        // Da fermi non si ridisegna nulla: a un semaforo la batteria riposa.
        stop();
        return;
      }
      const ratio = Math.min(1, metersPerSecond / CADENCE_FULL_SPEED);
      cadenceHz = CADENCE_MIN_HZ + (CADENCE_MAX_HZ - CADENCE_MIN_HZ) * ratio;
      if (frame === 0) frame = requestAnimationFrame(pedal);
    },
  };
}
