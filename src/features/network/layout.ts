/**
 * Disegno dello schema della rete.
 *
 * Le coordinate sono scelte a mano: e' il lavoro di chi disegna una mappa in
 * stile metropolitana, e nessun algoritmo lo fa altrettanto bene su quindici
 * linee. Cio' che NON e' scelto a mano e' chi ferma dove: quello viene dai
 * dati, e i test controllano che ogni linea passi per le sue stazioni,
 * nell'ordine in cui le incontra il tracciato reale.
 *
 * Regole del disegno:
 *  - solo tratti orizzontali, verticali o a 45 gradi. A Pesaro e' naturale:
 *    costa e trama urbana sono gia' ruotate di 45 gradi;
 *  - le linee che corrono insieme restano affiancate, a 11 unita' di passo;
 *  - il nord e' in alto, ma distanze e proporzioni non sono in scala.
 */
import type { Point } from './geometry';

export const VIEW_WIDTH = 1840;
export const VIEW_HEIGHT = 1100;
export const LINE_WIDTH = 9;

export interface SchematicRoute {
  line: string;
  /** Tronco del GeoPackage a cui corrisponde il disegno. */
  part: number;
  points: readonly Point[];
}

export const ROUTES: readonly SchematicRoute[] = [
  { line: '1', part: 0, points: [[1320, 320], [1200, 440], [1000, 440], [1000, 160], [1080, 80]] },
  { line: '2', part: 0, points: [[1080, 80], [1700, 700], [1700, 940]] },
  {
    line: '3',
    part: 0,
    points: [
      [780, 80], [780, 280], [540, 520], [470, 520], [430, 480], [430, 376.5],
      [380, 376.5], [220, 536.5], [220, 640], [160, 700],
    ],
  },
  { line: '4', part: 0, points: [[1260, 380], [1260, 560], [1454, 754], [1454, 880]] },
  {
    line: '5',
    part: 1,
    points: [[1560, 560], [1220, 560], [1180, 600], [1180, 980], [1120, 1040]],
  },
  { line: '5', part: 0, points: [[1180, 916], [1156, 940], [892.2, 940], [776.1, 823.9]] },
  { line: '6', part: 0, points: [[1080, 440], [1120, 480], [1120, 700]] },
  {
    line: '7',
    part: 1,
    points: [
      [1027.8, 507.8], [920, 615.6], [920, 763.3], [950, 793.3], [950, 860],
      [1140, 860], [1180, 900],
    ],
  },
  {
    line: '7',
    part: 0,
    points: [[950, 860], [827.8, 860], [743.9, 776.1], [620, 900], [500, 900]],
  },
  { line: '8', part: 0, points: [[1080, 440], [740, 780]] },
  { line: '9', part: 0, points: [[1012.2, 492.2], [904.4, 600], [780, 600], [620, 760]] },
  { line: '10', part: 0, points: [[740, 220], [558.3, 401.7], [620, 463.4], [620, 760]] },
  { line: '11', part: 0, points: [[1000, 440], [840, 280], [460, 280]] },
  { line: 'B', part: 0, points: [[900, 980], [1480, 980]] },
  {
    line: '12',
    part: 0,
    points: [
      [264, 240], [203.3, 240], [251.6, 288.3], [280, 288.3], [300, 308.3], [300, 456.5],
    ],
  },
  {
    line: '13',
    part: 0,
    points: [[116.1, 183.9], [297.7, 365.5], [537.7, 365.5], [957.7, 785.5], [1300, 785.5]],
  },
  {
    line: 'A',
    part: 0,
    points: [[123.9, 176.1], [302.3, 354.5], [542.3, 354.5], [962.3, 774.5], [1380, 774.5]],
  },
];

export interface StationLayout {
  at: Point;
  /** Righe del nome sullo schema. */
  label: readonly string[];
  /** Posizione della prima riga. */
  labelAt: Point;
  anchor: 'start' | 'middle' | 'end';
}

const s = (
  at: Point,
  label: readonly string[],
  labelAt: Point,
  anchor: StationLayout['anchor'],
): StationLayout => ({ at, label, labelAt, anchor });

export const STATION_LAYOUT: Readonly<Record<string, StationLayout>> = {
  napoli: s([1080, 80], ['Viale Napoli'], [1058, 85], 'end'),
  repubblica: s([1320, 320], ['Viale della Repubblica'], [1298, 325], 'end'),
  matteotti: s([1260, 380], ['Piazzale Matteotti'], [1240, 378], 'end'),
  bramante: s([1080, 440], ['Viale Bramante'], [1100, 416], 'middle'),
  falcone: s([1000, 440], ['Piazzale Falcone', 'e Borsellino'], [982, 466], 'end'),
  marche: s([1560, 560], ['Strada delle Marche'], [1552, 590], 'end'),
  loreto: s([1260, 560], ['Largo Madonna di Loreto'], [1278, 545], 'start'),
  belgioioso: s([1180, 780], ['Via Belgioioso'], [1196, 760], 'start'),
  lubiana: s([1180, 900], ['Via Lubiana'], [1200, 905], 'start'),
  goito: s([950, 860], ['Via Goito'], [964, 884], 'start'),
  volontari: s([820, 860], ['Via Volontari', 'del Sangue'], [800, 884], 'end'),
  nanterre: s([780, 820], ['Via Nanterre'], [802, 822], 'start'),
  castagni: s([1180, 980], ['Strada Pantano Castagni'], [1197, 965], 'start'),
  miralfiore: s([1020, 500], ['Via del Miralfiore'], [968, 518], 'end'),
  cimarosa: s([940, 580], ['Via Cimarosa'], [966, 598], 'start'),
  solferino: s([920, 740], ['Via Solferino'], [944, 737], 'start'),
  ponchielli: s([850, 670], ['Via', 'Ponchielli'], [816, 668], 'end'),
  arezzo: s([740, 780], ['Via Guido', 'd’Arezzo'], [776, 770], 'start'),
  respighi: s([780, 600], ['Via Respighi'], [798, 583], 'start'),
  gradara: s([620, 440], ['Via Gradara'], [650, 445], 'start'),
  ascoli: s([570, 390], ['Largo Ascoli', 'Piceno'], [547, 418], 'end'),
  milano: s([680, 280], ['Via Milano'], [662, 265], 'end'),
  ponte: s([780, 280], ['Ponte 25 Aprile'], [796, 264], 'start'),
  gagarin: s([410, 360], ['Via Gagarin'], [410, 338], 'middle'),
  timavo: s([300, 360], ['Strada Timavo'], [278, 380], 'end'),
  cardinali: s([300, 456.5], ['Pista Cardinali'], [280, 455], 'end'),
  mondini: s([240, 300], ['Via Mondini'], [220, 322], 'end'),
  chienti: s([191.7, 251.7], ['Via Chienti'], [170, 272], 'end'),
  paganini: s([620, 760], ['Via Paganini'], [602, 765], 'end'),
  mancini: s([120, 180], ['Strada Fornace', 'Mancini'], [104, 140], 'middle'),
  sejore: s([1700, 940], ['Lungomare', 'Fosso Sejore'], [1680, 936], 'end'),
  parigi: s([780, 80], ['Viale Parigi'], [762, 85], 'end'),
  fornace: s([160, 700], ['Strada della', 'Fornace Vecchia'], [142, 697], 'end'),
  paciotti: s([1454, 880], ['Via Paciotti'], [1472, 885], 'start'),
  'castagni-sud': s([1120, 1040], ['Strada Pantano', 'Castagni sud'], [1102, 1037], 'end'),
  dandolo: s([1120, 700], ['Via Pantano'], [1102, 705], 'end'),
  parlotti: s([500, 900], ['Via Parlotti'], [482, 905], 'end'),
  montenevoso: s([740, 220], ['Via Montenevoso'], [722, 225], 'end'),
  fabbrecce: s([460, 280], ['Via Santa Maria', 'Fabbrecce'], [460, 244], 'middle'),
  liri: s([264, 240], ['Via Liri'], [282, 245], 'start'),
  ferraris: s([1300, 785.5], ['Via Ferraris'], [1300, 812], 'middle'),
  kennedy: s([1380, 774.5], ['Via Kennedy'], [1380, 756], 'middle'),
  bonini: s([900, 980], ['Via Bonini'], [882, 985], 'end'),
  lombroso: s([1480, 980], ['Via Lombroso'], [1480, 960], 'middle'),
};

/** Sigle posate sulle linee, lontano da nomi e incroci. */
export const LINE_BADGES: readonly { line: string; at: Point }[] = [
  { line: '1', at: [1000, 290] },
  { line: '2', at: [1200, 200] },
  { line: '2', at: [1700, 810] },
  { line: '3', at: [780, 170] },
  { line: '3', at: [220, 600] },
  { line: '4', at: [1260, 470] },
  { line: '4', at: [1454, 816] },
  { line: '5', at: [1510, 560] },
  { line: '5', at: [1180, 680] },
  { line: '5', at: [1050, 940] },
  { line: '6', at: [1120, 590] },
  { line: '7', at: [920, 690] },
  { line: '7', at: [1096, 860] },
  { line: '7', at: [580, 900] },
  { line: '8', at: [796, 724] },
  { line: '9', at: [700, 680] },
  { line: '10', at: [620, 620] },
  { line: '11', at: [540, 280] },
  { line: '11', at: [920, 360] },
  { line: '12', at: [300, 410] },
  { line: '13', at: [502, 365.5] },
  { line: 'A', at: [474, 354.5] },
  { line: '13', at: [1084, 785.5] },
  { line: 'A', at: [1056, 774.5] },
  { line: 'B', at: [1040, 980] },
  { line: 'B', at: [1428, 980] },
];

/**
 * Riferimenti geografici: mare, fiume, stazione dei treni. Posizioni lette su
 * OpenStreetMap e semplificate come il resto. Il mare prosegue oltre il foglio
 * perche' lo schema si puo' spostare e rimpicciolire.
 */
export const SEA: readonly Point[] = [[-938, -2000], [3768, 2706], [3768, -2000]];
export const RIVER: readonly Point[] = [
  [900, -180], [900, 240], [570, 570], [430, 570], [380, 520], [380, 452],
  [276, 556], [276, 676], [202, 750], [-1400, 750],
];
export const RAIL_STATION: Point = [1000, 478];
