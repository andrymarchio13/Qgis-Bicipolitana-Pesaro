/**
 * Configurazione dell'applicazione.
 *
 * Ogni valore di modello (velocita', penalita', soglie) e' una STIMA
 * dichiarata: non deriva da misure di campo. I valori possono essere
 * sovrascritti tramite variabili d'ambiente Vite (file `.env`).
 */
import type { RoutingProfile, RoutingProfileId } from '../types';

const env = import.meta.env;

const num = (value: string | undefined, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) && value !== undefined && value !== '' ? n : fallback;
};

/** Percorso base: funziona sia in locale sia in sottocartella GitHub Pages. */
export const BASE_URL = env.BASE_URL ?? '/';

export const dataUrl = (file: string): string =>
  `${BASE_URL.replace(/\/$/, '')}/data/${file}`;

/** Gli audio della guida, registrati da scripts/build-voice.py. */
export const voiceUrl = (file: string): string =>
  `${BASE_URL.replace(/\/$/, '')}/voce/${file}`;

// ---------------------------------------------------------------------------
// Mappa
// ---------------------------------------------------------------------------

/** Centro di Pesaro, derivato dal bounding box dei dati Bicipolitana. */
export const PESARO_CENTER: [number, number] = [12.9089, 43.9061];

/** Estensione dei dati del progetto (WGS84): usata per fit e per limitare la ricerca. */
export const PESARO_BOUNDS: [[number, number], [number, number]] = [
  [12.83, 43.835],
  [12.997, 43.94],
];

export const MAP_DEFAULT_ZOOM = 13;
export const MAP_MIN_ZOOM = 10;
export const MAP_MAX_ZOOM = 19;

/**
 * Provider cartografico configurabile.
 *
 * Il default e' lo stile **Positron di OpenFreeMap**: gratuito, senza chiave
 * API e senza limiti d'uso dichiarati, visivamente equivalente al basemap
 * CARTO Positron usato nel progetto QGIS originale. CARTO non e' piu' adatto
 * come default perche' le sue mattonelle senza chiave vengono servite con una
 * filigrana "API KEY REQUIRED".
 *
 * Se lo stile non e' raggiungibile si ripiega automaticamente sulle
 * mattonelle raster indicate in `BASEMAP_RASTER`.
 *
 * L'attribuzione richiesta dal provider e' sempre mostrata e non e'
 * rimovibile dall'interfaccia.
 */
export const BASEMAP_STYLE_URL =
  env.VITE_BASEMAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/positron';

export const BASEMAP_RASTER = {
  url: env.VITE_BASEMAP_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  tileSize: num(env.VITE_BASEMAP_TILE_SIZE, 256),
  maxZoom: num(env.VITE_BASEMAP_MAX_ZOOM, 19),
};

/** Attribuzione aggiuntiva, solo se configurata: gli stili dichiarano gia' la propria. */
export const CUSTOM_ATTRIBUTION = env.VITE_BASEMAP_ATTRIBUTION || undefined;
/** Attribuzione dello sfondo di riserva, le mattonelle di OpenStreetMap. */
export const RASTER_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * Font usato dalle etichette aggiunte dall'applicazione. Deve esistere fra i
 * glifi dello stile scelto: OpenFreeMap espone la famiglia Noto Sans.
 */
export const MAP_LABEL_FONT = (env.VITE_MAP_LABEL_FONT ?? 'Noto Sans Bold').split(',');

/**
 * Endpoint dei glifi usato solo quando si ripiega sullo stile raster, che non
 * ne porta uno proprio. Se non raggiungibile, le etichette non vengono
 * disegnate ma la mappa resta pienamente utilizzabile.
 */
export const GLYPHS_URL =
  env.VITE_GLYPHS_URL ?? 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------

/** Velocita' media di crociera usata per stimare i tempi. Stima. */
export const CYCLING_SPEED_KMH = num(env.VITE_CYCLING_SPEED_KMH, 15);

/**
 * Velocita' media a piedi, usata per stimare i tratti di collegamento fra il
 * punto scelto e la rete coperta dai dati. Stima.
 */
export const WALKING_SPEED_KMH = num(env.VITE_WALKING_SPEED_KMH, 4.8);

/**
 * Sotto questa distanza il collegamento non viene mostrato: sarebbe rumore
 * grafico, non un tratto da percorrere.
 */
export const WALK_LEG_MIN_METERS = num(env.VITE_WALK_LEG_MIN_METERS, 20);

/**
 * Colore dei tratti a piedi.
 *
 * Non e' il grigio della viabilita' ordinaria: quello lo usano i tratti
 * *pedalati* fuori dalla Bicipolitana, e con lo stesso colore un percorso che
 * corre a lungo su strade normali si legge come una camminata interminabile.
 * Il viola non appartiene a nessuna linea della rete, quindi non puo' essere
 * scambiato per una di esse.
 */
export const WALK_COLOR = '#6d28d9';

/**
 * Colore dei collegamenti fuori rete che si percorrono in bicicletta.
 *
 * Un raccordo di dieci chilometri non lo fa nessuno a piedi, e infatti il
 * calcolo lo considera pedalato — ma finche' era disegnato con il viola del
 * cammino, la mappa raccontava il contrario, e un tratto del genere sembrava
 * una camminata di due ore. Qui si usa il grigio della viabilita' ordinaria,
 * che e' proprio cio' che quel raccordo attraversa; il tratteggio resta,
 * perche' quelle strade sono fuori dai dati del progetto.
 */
export const CONNECTOR_RIDE_COLOR = '#475569';

/**
 * Quanto pesa un minuto a piedi rispetto a un minuto in bicicletta.
 *
 * Il tempo da solo non basta a scoraggiare il cammino: spingere la bici e'
 * peggio che pedalare anche a parita' di minuti. Senza questa maggiorazione il
 * calcolo accetterebbe volentieri qualche centinaio di metri a piedi pur di
 * risparmiare una curva.
 */
export const WALK_COST_FACTOR = num(env.VITE_WALK_COST_FACTOR, 2.2);

/**
 * Quanto conta la pericolosita' della strada su cui ci si innesta, nel
 * decidere dove entrare in rete a piedi.
 *
 * Camminare sul ciglio di una strada a scorrimento — e poi immettersi in
 * bicicletta proprio li' — non e' come arrivare a una ciclabile o a una via
 * residenziale. Il punteggio di sicurezza dell'arco (euristico, dichiarato)
 * moltiplica il costo del cammino: a zero il percorso sceglie sempre
 * l'innesto piu' vicino, com'era prima.
 */
export const WALK_SAFETY_WEIGHT = num(env.VITE_WALK_SAFETY_WEIGHT, 2.5);

/** Raggio entro cui il punto si considera *sulla* rete coperta dai dati. */
export const SNAP_MAX_DISTANCE_METERS = num(env.VITE_SNAP_MAX_DISTANCE_METERS, 700);

/**
 * Oltre il raggio di aggancio diretto il punto non viene rifiutato: si cerca la
 * rete fino a questa distanza e il tratto scoperto diventa un collegamento
 * esplicito.
 *
 * Il valore copre l'intera provincia: da qualunque punto attorno a Pesaro il
 * percorso viene calcolato, e il collegamento fino alla rete viene mostrato per
 * quello che e'. Il limite resta solo per non pretendere di collegare alla
 * Bicipolitana un punto che con Pesaro non ha niente a che vedere.
 */
export const WALK_SNAP_MAX_DISTANCE_METERS = num(
  env.VITE_WALK_SNAP_MAX_DISTANCE_METERS,
  40000,
);

/**
 * Oltre questa lunghezza il collegamento non si fa a piedi.
 *
 * Chi chiede un percorso ciclabile ha una bicicletta: proporgli un'ora di
 * cammino perche' i dati del progetto finiscono prima di casa sua non e' una
 * risposta. Sotto la soglia il raccordo resta un tratto a piedi — si spinge la
 * bici per attraversare o per uscire da un cortile; sopra, si pedala, sulle
 * strade che il servizio esterno conosce e il progetto no.
 */
export const CONNECTOR_RIDE_THRESHOLD_METERS = num(
  env.VITE_CONNECTOR_RIDE_THRESHOLD_METERS,
  500,
);

/**
 * Oltre questa distanza fra partenza e arrivo il percorso a piedi non viene
 * nemmeno proposto.
 *
 * La proposta a piedi nasce dove la rete del progetto non arriva; ma oltre una
 * certa distanza camminare non e' un'alternativa che qualcuno sceglierebbe, e
 * mostrarla vorrebbe dire riempire l'elenco di percorsi da due ore.
 */
export const WALK_ONLY_MAX_METERS = num(env.VITE_WALK_ONLY_MAX_METERS, 5000);

/**
 * Di quanto il percorso ciclabile deve allungarsi rispetto alla linea d'aria
 * perche' valga la pena proporre di andare a piedi.
 *
 * Fra due punti fuori dalla rete il calcolo aggancia comunque la Bicipolitana,
 * e il giro che ne esce puo' essere il triplo della distanza reale: un'ora e
 * mezza di percorso per due punti che distano un chilometro e mezzo. In quel
 * caso andare a piedi e' la risposta onesta, e va mostrata accanto a quella in
 * bicicletta invece che al posto suo: la scelta resta di chi pedala.
 */
export const WALK_ONLY_MIN_DETOUR = num(env.VITE_WALK_ONLY_MIN_DETOUR, 1.6);

/**
 * Quanta parte del percorso ciclabile deve essere fuori rete perche' valga la
 * proposta a piedi anche senza un giro sproporzionato.
 *
 * E' la seconda via alla proposta a piedi: un viaggio fatto per meta' di
 * raccordi non e' un percorso ciclabile con due code, e' un cammino con in
 * mezzo qualche centinaio di metri di rete. Li' basta un allungamento molto
 * piu' piccolo perche' convenga andare a piedi e basta.
 */
export const WALK_ONLY_MIN_CONNECTOR_SHARE = num(
  env.VITE_WALK_ONLY_MIN_CONNECTOR_SHARE,
  0.5,
);

/**
 * Allungamento minimo perche' la proposta a piedi abbia senso, quando il
 * viaggio e' gia' fatto per lo piu' di raccordi fuori rete.
 *
 * Sotto questa soglia il percorso in bicicletta e' praticamente diretto:
 * qualunque sia la sua composizione, proporre di percorrerlo a piedi
 * significherebbe solo proporre di metterci tre volte tanto.
 */
export const WALK_ONLY_MIN_DETOUR_OFF_NETWORK = num(
  env.VITE_WALK_ONLY_MIN_DETOUR_OFF_NETWORK,
  1.15,
);

/**
 * Sotto questa distanza fra i due punti il percorso a piedi viene proposto
 * sempre, senza chiedersi quanto giri quello in bicicletta.
 *
 * Su un tratto corto camminare e' un'alternativa che si valuta comunque: tirare
 * fuori la bicicletta per un chilometro, con la rete che magari passa dall'altra
 * parte, non e' detto che convenga. La proposta resta una proposta — si ordina
 * per tempo come le altre, quindi dove pedalare e' davvero piu' rapido il
 * cammino sta in fondo — ma chi guarda deve poterla vedere.
 */
export const WALK_ONLY_ALWAYS_METERS = num(env.VITE_WALK_ONLY_ALWAYS_METERS, 1500);

/**
 * Quanto puo' allungarsi il percorso interamente a piedi una volta ricalcolato
 * sulle strade, rispetto alla linea d'aria.
 *
 * E' piu' generoso del limite dei raccordi (`WALK_ROUTING_MAX_DETOUR`), e per
 * un motivo preciso: li' si sta rifinendo un pezzo di un percorso che comunque
 * esiste, e tenere la linea d'aria costa poco. Qui invece la linea d'aria e'
 * tutto il percorso, e mostrarla dritta attraverso i campi significa mostrare
 * una cosa che non si puo' fare. Meglio il giro vero, finche' resta un giro
 * che qualcuno farebbe davvero.
 */
export const WALK_ONLY_MAX_DETOUR = num(env.VITE_WALK_ONLY_MAX_DETOUR, 3);

/**
 * Servizio di calcolo del percorso a piedi usato SOLO per i tratti di
 * collegamento fra il punto scelto e la rete coperta dai dati del progetto.
 *
 * Il grafo offline copre la Bicipolitana e la viabilita' del comune di Pesaro:
 * fuori da li' il collegamento resterebbe una linea d'aria attraverso i campi.
 * Con questo servizio quel tratto segue le strade reali. E' facoltativo:
 * lasciare il valore vuoto disattiva la chiamata e riporta il comportamento
 * completamente offline, con il collegamento in linea d'aria.
 */
export const WALK_ROUTING_URL =
  env.VITE_WALK_ROUTING_URL ?? 'https://valhalla1.openstreetmap.de/route';

/** Tempo massimo di attesa del servizio pedonale: scaduto, si tiene il tratto offline. */
export const WALK_ROUTING_TIMEOUT_MS = num(env.VITE_WALK_ROUTING_TIMEOUT_MS, 6000);

/** Intervallo minimo fra due richieste: FOSSGIS ne ammette una al secondo. */
export const WALK_ROUTING_MIN_INTERVAL_MS = num(env.VITE_WALK_ROUTING_MIN_INTERVAL_MS, 1300);

// ---------------------------------------------------------------------------
// Meteo
// ---------------------------------------------------------------------------

/**
 * Servizio meteo. Il valore predefinito e' Open-Meteo: gratuito, senza chiave
 * e senza registrazione, quindi non introduce segreti da custodire ne' un
 * backend da mantenere. I dati sono CC BY 4.0 e l'attribuzione va mostrata.
 *
 * Lasciare il valore vuoto disattiva del tutto l'indicatore del meteo.
 */
export const WEATHER_URL =
  env.VITE_WEATHER_URL ?? 'https://api.open-meteo.com/v1/forecast';

/** Ogni quanto si richiede il meteo aggiornato. */
export const WEATHER_REFRESH_MS = num(env.VITE_WEATHER_REFRESH_MS, 10 * 60 * 1000);

/** Quante ore di previsione mostrare: oltre mezza giornata non serve a una gita. */
export const WEATHER_FORECAST_HOURS = num(env.VITE_WEATHER_FORECAST_HOURS, 12);

/** Oltre questa attesa la richiesta viene abbandonata. */
export const WEATHER_TIMEOUT_MS = num(env.VITE_WEATHER_TIMEOUT_MS, 8000);

/**
 * Qualita' dell'aria. Stesso fornitore del meteo, servizio separato e
 * ugualmente gratuito e senza chiave. L'indice europeo (EAQI) e' quello
 * dell'Agenzia europea dell'ambiente: le fasce non sono una nostra lettura.
 *
 * Lasciare il valore vuoto toglie la riga dell'aria, lasciando il resto.
 */
export const AIR_QUALITY_URL =
  env.VITE_AIR_QUALITY_URL ?? 'https://air-quality-api.open-meteo.com/v1/air-quality';

/** Sotto questa distanza il collegamento e' troppo corto perche' valga una chiamata. */
export const WALK_ROUTING_MIN_METERS = num(env.VITE_WALK_ROUTING_MIN_METERS, 40);

/**
 * Quanto puo' allungarsi il collegamento una volta ricalcolato sulle strade,
 * rispetto alla linea d'aria, prima di essere considerato non plausibile.
 *
 * Fra il punto e la rete puo' esserci un'autostrada o una ferrovia: la rete
 * pedonale risponde allora con il giro reale, che puo' essere di chilometri.
 * E' una risposta corretta ma inutile — nessuno la farebbe — e soprattutto
 * ingannevole, perche' fa sembrare il percorso una camminata lunghissima. In
 * quel caso si tiene il collegamento in linea d'aria, dichiarato come tale.
 */
export const WALK_ROUTING_MAX_DETOUR = num(env.VITE_WALK_ROUTING_MAX_DETOUR, 2.5);

/** Soglia di fuori-percorso oltre la quale scatta il ricalcolo. */
export const REROUTE_DISTANCE_THRESHOLD = num(env.VITE_REROUTE_DISTANCE_THRESHOLD, 45);

/** Attesa prima di ricalcolare, per non reagire a un singolo punto GPS sporco. */
export const REROUTE_DEBOUNCE_MS = num(env.VITE_REROUTE_DEBOUNCE_MS, 2500);

/**
 * Attesa minima fra due ricalcoli consecutivi. Serve a non rilanciare il
 * calcolo a ogni punto GPS quando si resta fuori percorso a lungo.
 */
export const REROUTE_COOLDOWN_MS = num(env.VITE_REROUTE_COOLDOWN_MS, 5000);

/**
 * Entro questa distanza dal tracciato il segno sta sul percorso; oltre, sta
 * dove dice il GPS. Tenerlo incollato alla linea mentre ci si allontana lo
 * lascerebbe fermo in un punto in cui non si e' piu'.
 */
export const SNAP_TO_ROUTE_METERS = num(env.VITE_SNAP_TO_ROUTE_METERS, 20);

/** Sotto questa velocita', in m/s, la direzione di marcia non e' affidabile. */
export const MOVING_SPEED = num(env.VITE_MOVING_SPEED, 1.2);

/** Per quanto, e per quanti metri, si va contromano al percorso prima di dirlo. */
export const WRONG_WAY_MS = num(env.VITE_WRONG_WAY_MS, 3000);
export const WRONG_WAY_METERS = num(env.VITE_WRONG_WAY_METERS, 20);

/**
 * Metri percorsi nel verso opposto prima di cercare una strada che prosegua
 * in avanti: chi non inverte la marcia ha di solito una ragione per farlo.
 */
export const WRONG_WAY_REROUTE_METERS = num(env.VITE_WRONG_WAY_REROUTE_METERS, 80);

/**
 * Quanto deve far risparmiare, in secondi, un percorso che comincia con
 * un'inversione per essere preferito a uno che prosegue in avanti. Raddoppia a
 * ogni invito a invertire che viene ignorato, fino al massimo.
 */
export const TURN_BACK_PENALTY_SECONDS = num(env.VITE_TURN_BACK_PENALTY, 150);
export const TURN_BACK_PENALTY_MAX_SECONDS = num(env.VITE_TURN_BACK_PENALTY_MAX, 1440);

/** Raggio attorno a chi pedala in cui tornare indietro costa la penalita'. */
export const TURN_BACK_RADIUS_METERS = num(env.VITE_TURN_BACK_RADIUS, 60);

/**
 * In navigazione ci si innesta sulla strada su cui si e' gia', non su quella
 * parallela: un'altra strada entra in gara solo se dista poco di piu'.
 */
export const REROUTE_ATTACH_TOLERANCE_METERS = num(env.VITE_REROUTE_ATTACH_TOLERANCE, 12);

/** Se cosi' il percorso si allunga di oltre questi secondi, vale la parallela. */
export const REROUTE_ATTACH_MAX_EXTRA_SECONDS = num(env.VITE_REROUTE_ATTACH_MAX_EXTRA, 180);

/**
 * Chi e' in movimento non attraversa i campi per prendere una strada parallela:
 * se quella su cui si trova non basta, si cerca solo entro questi metri in piu'.
 */
export const REROUTE_RIDING_TOLERANCE_METERS = num(env.VITE_REROUTE_RIDING_TOLERANCE, 30);

/**
 * Chi sta gia' percorrendo una strada a traffico intenso puo' proseguirci per
 * questi metri, fino alla prima uscita utile: vietargliela vorrebbe dire
 * chiedergli di invertire la marcia proprio li'. Costa comunque di piu'.
 */
export const RIDING_BUSY_METERS = num(env.VITE_RIDING_BUSY_METERS, 1500);
export const RIDING_BUSY_FACTOR = num(env.VITE_RIDING_BUSY_FACTOR, 3);
/** E girarsi su quella strada pesa tanto: non e' un posto in cui fermarsi. */
export const RIDING_BUSY_TURN_BACK_FACTOR = num(env.VITE_RIDING_BUSY_TURN_BACK, 4);

/**
 * Negli ultimi metri un giro lungo per rispettare un senso unico non serve a
 * nessuno: se la destinazione e' a vista si indica dov'e' e basta.
 */
export const LAST_METERS = num(env.VITE_LAST_METERS, 150);
export const LAST_METERS_MAX_DETOUR = num(env.VITE_LAST_METERS_MAX_DETOUR, 2.5);

/**
 * Seguire a lungo una strada accanto a quella indicata: lo scarto resta sotto
 * la soglia di fuori-percorso, ma dopo questo tempo la guida riparte da li'.
 */
export const APART_METERS = num(env.VITE_APART_METERS, 25);
export const APART_MS = num(env.VITE_APART_MS, 8000);
/** Metri fra due di questi ricalcoli: dove manca la strada non ne servono altri. */
export const APART_REROUTE_METERS = num(env.VITE_APART_REROUTE_METERS, 150);

/** Oltre questo scarto non si sta seguendo nemmeno un collegamento in linea d'aria. */
export const APPROXIMATE_MAX_METERS = num(env.VITE_APPROXIMATE_MAX_METERS, 120);

/** Distanza sotto la quale si considera raggiunta la destinazione. */
export const ARRIVAL_THRESHOLD_METERS = num(env.VITE_ARRIVAL_THRESHOLD_METERS, 25);

/**
 * Guida vocale: distanze a cui una manovra viene annunciata.
 *
 * Sono tarate sulla bicicletta. A 15 km/h trecento metri sono poco piu' di un
 * minuto — l'anticipo giusto per accostare o cambiare corsia — e sessanta
 * metri sono i pochi secondi in cui la manovra va fatta davvero.
 */
export const VOICE_PREPARE_METERS = num(env.VITE_VOICE_PREPARE_METERS, 300);
export const VOICE_NOW_METERS = num(env.VITE_VOICE_NOW_METERS, 60);

/**
 * A velocita' piu' alte le distanze si allungano, perche' conta il tempo che
 * resta e non i metri: questi sono i secondi di anticipo, e i limiti oltre cui
 * l'annuncio arriverebbe comunque troppo presto.
 */
export const VOICE_NOW_SECONDS = num(env.VITE_VOICE_NOW_SECONDS, 5);
export const VOICE_NOW_MAX_METERS = num(env.VITE_VOICE_NOW_MAX_METERS, 90);
export const VOICE_PREPARE_SECONDS = num(env.VITE_VOICE_PREPARE_SECONDS, 25);
export const VOICE_PREPARE_MAX_METERS = num(env.VITE_VOICE_PREPARE_MAX_METERS, 500);

/** Intervallo minimo fra due avvisi di ricalcolo, o due inviti a invertire. */
export const VOICE_REPEAT_MS = num(env.VITE_VOICE_REPEAT_MS, 30_000);

/**
 * Primo avviso, molto in anticipo. Vale solo sui tratti lunghi: su un rettilineo
 * di un chilometro sapere che la svolta arrivera' fra cinquecento metri evita di
 * restare a chiedersi se si e' gia' sbagliato. Fra due incroci vicini sarebbe
 * invece un annuncio sopra l'altro, e per questo si annuncia solo quando il
 * tratto precedente e' almeno una volta e mezza questa distanza.
 */
export const VOICE_FAR_METERS = num(env.VITE_VOICE_FAR_METERS, 600);

/**
 * Due manovre piu' vicine di cosi' si dicono in una frase sola — «gira a
 * destra, poi subito a sinistra» — perche' fra l'una e l'altra non ci sarebbe
 * il tempo materiale di pronunciare due annunci separati.
 */
export const VOICE_CHAIN_METERS = num(env.VITE_VOICE_CHAIN_METERS, 120);

/** Precisione GPS oltre la quale la posizione e' considerata inaffidabile. */
export const GPS_MAX_ACCEPTABLE_ACCURACY_METERS = num(
  env.VITE_GPS_MAX_ACCURACY_METERS,
  60,
);

/** Tratti piu' corti di questa soglia non generano un cambio di linea nel riepilogo. */
export const MIN_SEGMENT_LENGTH_METERS = num(env.VITE_MIN_SEGMENT_LENGTH_METERS, 120);

/**
 * Metri su cui si misura la direzione prima e dopo un incrocio. Guardare solo
 * il primo vertice scambia per svolta ogni piccolo scarto del disegno.
 */
export const TURN_SAMPLE_METERS = num(env.VITE_TURN_SAMPLE_METERS, 20);

/** Svolte piu' vicine di cosi' sono un solo movimento: conta quello finale. */
export const TURN_MERGE_METERS = num(env.VITE_TURN_MERGE_METERS, 30);

/** Angolo minimo (gradi) perche' una variazione di direzione diventi una svolta. */
export const TURN_ANGLE_THRESHOLD_DEGREES = num(env.VITE_TURN_ANGLE_THRESHOLD, 35);
export const SHARP_TURN_ANGLE_DEGREES = num(env.VITE_SHARP_TURN_ANGLE, 110);

/**
 * Quanto la penalita' di pericolosita' cresce piu' che proporzionalmente.
 *
 * Con una penalita' lineare una strada a scorrimento costa poco piu' di una
 * via residenziale: sul profilo predefinito bastava che una statale fosse il
 * 19% piu' corta perche' il calcolo la preferisse, e i percorsi finivano sulla
 * Adriatica o sulla Provinciale 423. Ma per chi pedala il salto fra una via di
 * quartiere e una strada di grande traffico non e' graduale: e' un cambio di
 * categoria, e va pagato come tale.
 *
 * Il termine diventa quindi `w * d * (1 + boost * d)`, con `d = 1 - s` la
 * pericolosita' dell'arco: sulle strade tranquille cambia pochissimo, su
 * quelle esposte cresce in fretta. A 0 si torna esattamente al comportamento
 * lineare di prima.
 */
export const DANGER_BOOST = num(env.VITE_DANGER_BOOST, 2);

/**
 * Classi OSM considerate strade a traffico intenso: statali, provinciali e
 * grandi arterie urbane. Sono le stesse che ricevono i punteggi di sicurezza
 * piu' bassi nella pipeline.
 */
export const BUSY_HIGHWAY_CLASSES = new Set([
  'trunk',
  'primary',
  'primary_link',
  'secondary',
  'secondary_link',
]);

/**
 * Oltre questa lunghezza complessiva su strade a traffico intenso il percorso
 * lo dichiara.
 *
 * Un incrocio da attraversare non e' una notizia; qualche centinaio di metri
 * di affiancamento alle auto lo e'. A volte quel tratto e' inevitabile —
 * nei dati certe strade sono l'unico collegamento — e in quel caso l'unica
 * risposta onesta e' dirlo, invece di far scoprire la statale pedalando.
 */
export const BUSY_ROAD_WARNING_METERS = num(env.VITE_BUSY_ROAD_WARNING_METERS, 150);

/**
 * Quanto costa un metro di strada a traffico intenso quando non se ne puo'
 * fare a meno.
 *
 * Il calcolo prova prima a costruire il percorso **senza toccarle affatto**:
 * la Statale 746 e la Provinciale 423 non sono un itinerario ciclabile, e
 * proporle come tale rende finto tutto il resto. Solo se fra i due punti non
 * esiste nessun'altra strada si ritenta permettendole a questo prezzo, che le
 * rende l'ultima risorsa e ne riduce comunque i metri al minimo indispensabile
 * — un ponte sul Foglia, l'innesto di una frazione — invece di lasciarle
 * diventare il corridoio principale del percorso.
 */
export const BUSY_ROAD_PENALTY_FACTOR = num(env.VITE_BUSY_ROAD_PENALTY, 12);

/**
 * Quanto vicino a un capo del viaggio una strada a traffico intenso resta
 * percorribile anche quando e' vietata.
 *
 * Chi abita sulla Statale 746 ci si immette comunque: e' la strada di casa, e
 * un percorso che si rifiuta di partire non aiuta nessuno. Senza questo
 * margine l'unico modo di rispondergli era riaprire le statali per l'intero
 * percorso, e allora ne uscivano chilometri di corridoio — la segnalazione da
 * cui e' nato questo parametro: 1675 m di SS746 fra Chiusa di Ginestreto e
 * Villa Fastiggi, un tratto che nessuno percorrerebbe in bicicletta.
 *
 * Il margine vale solo attorno all'origine e alla destinazione: in mezzo al
 * viaggio la statale resta vietata, perche' li' non e' la strada di casa di
 * nessuno, e' solo la piu' diretta.
 */
export const BUSY_ROAD_ESCAPE_METERS = num(env.VITE_BUSY_ROAD_ESCAPE_METERS, 150);

/**
 * Margine di uscita allargato, per i punti che sulla rete ordinaria non hanno
 * proprio nessuno sbocco.
 *
 * A Chiusa di Ginestreto il nodo della rete non ha un solo arco che non sia la
 * Statale 746: l'estratto dei dati finisce li'. Con il margine normale il
 * percorso non esisterebbe, e l'unica risposta sarebbe riaprire le statali per
 * tutto il viaggio — cioe' ritrovarsele anche in mezzo, dove un'alternativa
 * c'era. Allargare l'uscita invece che togliere il divieto tiene la statale
 * confinata ai primi metri, quelli che non si possono evitare.
 */
export const BUSY_ROAD_ESCAPE_MAX_METERS = num(env.VITE_BUSY_ROAD_ESCAPE_MAX_METERS, 2500);

/**
 * I margini di uscita provati in ordine, dal piu' stretto.
 *
 * Si allarga solo quando il percorso non esiste, e ci si ferma al primo che
 * funziona: un punto che ha uno sbocco a cento metri non deve ricevere il
 * permesso di percorrere due chilometri di statale solo perche' un altro punto
 * altrimenti resterebbe irraggiungibile.
 */
export const BUSY_ROAD_ESCAPE_LADDER: readonly number[] = [
  BUSY_ROAD_ESCAPE_METERS,
  BUSY_ROAD_ESCAPE_METERS * 4,
  BUSY_ROAD_ESCAPE_MAX_METERS,
].filter((metri, indice, tutti) => indice === 0 || metri > tutti[indice - 1]);

/**
 * Profili di calcolo.
 *
 * Il costo di un arco parte dal tempo stimato e viene modulato da:
 *   - il tipo di arco (Bicipolitana / viabilita' ordinaria);
 *   - il punteggio di sicurezza euristico dell'arco;
 *   - le penalita' per ostacoli e cambi di linea.
 */
export const ROUTING_PROFILES: Record<RoutingProfileId, RoutingProfile> = {
  bicipolitana: {
    id: 'bicipolitana',
    label: 'Bicipolitana',
    icon: 'bike',
    description: 'Segue il più possibile le linee della Bicipolitana',
    bicipolitanaFactor: 0.45,
    roadFactor: 1.35,
    safetyWeight: 0.6,
    obstaclePenaltySeconds: 20,
    lineChangePenaltySeconds: 30,
  },
  fast: {
    id: 'fast',
    label: 'Più veloce',
    icon: 'zap',
    description: 'Minimizza il tempo stimato di percorrenza',
    bicipolitanaFactor: 0.95,
    roadFactor: 1.0,
    safetyWeight: 0.15,
    obstaclePenaltySeconds: 15,
    lineChangePenaltySeconds: 0,
  },
  quiet: {
    id: 'quiet',
    label: 'Più tranquillo',
    icon: 'leaf',
    description: 'Predilige ciclabili, parchi e strade a basso traffico',
    bicipolitanaFactor: 0.6,
    roadFactor: 1.15,
    safetyWeight: 1.6,
    obstaclePenaltySeconds: 45,
    lineChangePenaltySeconds: 15,
  },
  safe: {
    id: 'safe',
    label: 'Più sicuro',
    icon: 'shield',
    description:
      'Più sicuro secondo i dati disponibili: ciclabili, Bicipolitana e strade tranquille',
    bicipolitanaFactor: 0.5,
    roadFactor: 1.25,
    safetyWeight: 2.4,
    obstaclePenaltySeconds: 70,
    lineChangePenaltySeconds: 20,
  },
};

/** Profili proposti nella schermata dei risultati, nell'ordine mostrato. */
export const DEFAULT_PROFILE_ORDER: RoutingProfileId[] = [
  'bicipolitana',
  'fast',
  'quiet',
  'safe',
];

/**
 * Quanti percorsi mostrare al massimo per una stessa richiesta.
 *
 * I quattro profili non bastano a coprire le alternative reali: su una citta'
 * lunga e stretta come Pesaro finiscono spesso nello stesso corridoio, e
 * quello che resta e' un percorso solo. Oltre ai profili il router cerca
 * quindi altre strade evitando i tratti gia' proposti, fino a questo numero.
 */
export const MAX_ROUTE_ALTERNATIVES = num(env.VITE_MAX_ROUTE_ALTERNATIVES, 5);

/**
 * Quanto due percorsi possono somigliarsi, come frazione di lunghezza fatta
 * sugli stessi archi. Le due soglie rispondono a due domande diverse.
 *
 * Per i profili si scartano solo i doppioni veri: "piu' veloce" e
 * "Bicipolitana" possono coincidere quasi del tutto e restano comunque due
 * risposte oneste a due domande diverse, e togliere a un profilo la sua
 * risposta migliore perche' somiglia a quella di un altro sarebbe peggio.
 *
 * Per le alternative ricavate evitando i tratti gia' proposti la soglia e'
 * severa: nascono per aggiungere una strada diversa, e se non lo fanno non
 * hanno motivo di comparire.
 */
export const ROUTE_DUPLICATE_THRESHOLD = num(env.VITE_ROUTE_DUPLICATE_THRESHOLD, 0.9);
export const ROUTE_SIMILARITY_THRESHOLD = num(env.VITE_ROUTE_SIMILARITY_THRESHOLD, 0.7);

/**
 * Di quanto si penalizzano gli archi gia' proposti, a ogni giro di ricerca.
 *
 * Un solo giro non basta: con una penalita' leggera il calcolo ritrova quasi
 * lo stesso percorso, con una pesante lo manda subito troppo lontano. Si sale
 * per gradi e ci si ferma appena le alternative sono abbastanza diverse.
 */
export const ROUTE_ALTERNATIVE_PENALTIES = [1.8, 3.2, 6];

/**
 * Quanto puo' allungarsi una variante rispetto al miglior percorso trovato.
 *
 * Le varianti nascono rendendo piu' cari i tratti gia' proposti: esaurite le
 * strade buone, la ricerca ripiega su quel che resta, e quel che resta e'
 * spesso la statale. Una proposta lunga il 45% in piu' che passa sulla
 * Fogliense non e' un'alternativa allo stesso viaggio, e' un viaggio peggiore:
 * meglio restituire tre percorsi buoni che sei di cui l'ultimo manda in
 * mezzo alle auto.
 */
export const ROUTE_VARIANT_MAX_DETOUR = num(env.VITE_ROUTE_VARIANT_MAX_DETOUR, 1.4);

/**
 * Fino a quante volte la proposta piu' breve la Bicipolitana resta in cima.
 *
 * Restare sulle linee vale un po' di strada in piu', non il triplo: oltre
 * questo rapporto la proposta resta in elenco, ma non e' piu' la prima.
 */
export const LEAD_ROUTE_MAX_DETOUR = num(env.VITE_LEAD_ROUTE_MAX_DETOUR, 1.7);

/**
 * Quanti metri di strade a traffico intenso una variante puo' aggiungere
 * rispetto al miglior percorso.
 *
 * Il margine copre i casi in cui un attraversamento in piu' e' inevitabile;
 * oltre, la variante sta comprando la propria diversita' con l'esposizione al
 * traffico, che e' esattamente cio' che l'applicazione dovrebbe evitare.
 */
export const ROUTE_VARIANT_MAX_BUSY_EXCESS_METERS = num(
  env.VITE_ROUTE_VARIANT_MAX_BUSY_EXCESS,
  300,
);

// ---------------------------------------------------------------------------
// Geocoding
// ---------------------------------------------------------------------------

export const GEOCODING = {
  /** Provider esterno; vuoto = solo ricerca nei dati locali del progetto. */
  url: env.VITE_GEOCODING_API_URL ?? 'https://nominatim.openstreetmap.org/search',
  reverseUrl:
    env.VITE_GEOCODING_REVERSE_URL ?? 'https://nominatim.openstreetmap.org/reverse',
  apiKey: env.VITE_GEOCODING_API_KEY ?? '',
  /** Attesa dopo l'ultimo tasto: vale solo per i suggerimenti locali. */
  debounceMs: num(env.VITE_GEOCODING_DEBOUNCE_MS, 120),
  timeoutMs: num(env.VITE_GEOCODING_TIMEOUT_MS, 8000),
  /** Intervallo minimo fra due richieste: Nominatim ne ammette una al secondo. */
  minIntervalMs: num(env.VITE_GEOCODING_MIN_INTERVAL_MS, 1300),
  minQueryLength: 3,
  maxResults: 8,
  cacheSize: 60,
  attribution: '© OpenStreetMap contributors',
};

// ---------------------------------------------------------------------------
// Segnalazioni
// ---------------------------------------------------------------------------

export const REPORT_ISSUE_URL = env.VITE_REPORT_ISSUE_URL ?? '';

// ---------------------------------------------------------------------------
// Testi ricorrenti
// ---------------------------------------------------------------------------

export const NOT_AVAILABLE = 'Informazione non disponibile';
