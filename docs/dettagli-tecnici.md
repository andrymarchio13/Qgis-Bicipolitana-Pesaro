# Dettagli tecnici

La presentazione breve del progetto è nel [README](../README.md).

La **Bicipolitana di Pesaro** letta come una rete di trasporto: uno schema in stile metropolitana,
le schede delle linee e un navigatore ciclabile, costruiti sui dati del progetto GIS `Pesaro2026.qgz` realizzato in QGIS.

Non è una mappa statica: calcola percorsi reali su un grafo topologico derivato dalle
linee della Bicipolitana e dalla rete stradale OpenStreetMap di Pesaro, propone
alternative, segue la posizione GPS e ricalcola il percorso quando ci si allontana.

---

## Indice

1. [Cosa fa](#1-cosa-fa)
2. [Regola fondamentale sui dati](#2-regola-fondamentale-sui-dati)
3. [Architettura](#3-architettura)
4. [I dati GIS di partenza](#4-i-dati-gis-di-partenza)
5. [Sistemi di riferimento](#5-sistemi-di-riferimento)
6. [Pipeline di conversione](#6-pipeline-di-conversione)
7. [Il grafo di routing](#7-il-grafo-di-routing)
8. [Il motore di calcolo](#8-il-motore-di-calcolo)
9. [Scelte tecniche del frontend](#9-scelte-tecniche-del-frontend)
10. [Installazione](#10-installazione)
11. [Sviluppo](#11-sviluppo)
12. [Build e deploy](#12-build-e-deploy)
13. [Aggiornare i dati GIS](#13-aggiornare-i-dati-gis)
14. [Variabili d’ambiente](#14-variabili-dambiente)
15. [Test](#15-test)
16. [Limiti attuali](#16-limiti-attuali)
17. [Sviluppi futuri](#17-sviluppi-futuri)
18. [Licenze e attribuzioni](#18-licenze-e-attribuzioni)

---

## 1. Cosa fa

- **Apre sullo schema della rete**: 15 linee e 43 fermate su una griglia a 45 gradi, con
  interscambi, capolinea, mare e Foglia. Lo schema si ingrandisce, si trascina, si usa da
  tastiera e si stampa su due pagine A3 (schema ed elenco delle linee).
- **Ogni linea si riconosce in tre modi**: sigla, colore e trama del tratto (pieno, filetto,
  trattini, punti). Chi non distingue due colori ha sempre altri due indizi.
- **Scheda di linea**: capolinea, fermate con la distanza progressiva, lunghezza, tempo stimato
  a 15 km/h, coincidenze e punti di interesse entro 150 m, sullo schema e sulla mappa geografica.
- Cerca origine e destinazione per indirizzo, POI, nome di linea, GPS o punto sulla mappa.
  Mentre si scrive i suggerimenti vengono dai dati del progetto, senza rete; gli altri indirizzi
  e i numeri civici si cercano su Nominatim con Invio o con «Cerca fra tutti gli indirizzi». Se il
  civico non si trova viene proposta la sola via, e l’app lo dice.
- Calcola percorsi con **quattro profili**: Bicipolitana, Più veloce, Più tranquillo, Più sicuro.
- **Propone fino a cinque percorsi diversi** per lo stesso viaggio, non solo uno per profilo:
  le alternative restano disegnate tratteggiate sulla mappa, con il tempo stimato scritto
  sopra, e si scelgono toccandole.
- Mostra distanza, tempo stimato, linee utilizzate, percentuale di percorso su Bicipolitana.
- **Mette in risalto il percorso scelto**: alone luminoso pulsante, tratteggio che scorre nel
  verso di marcia e attenuazione del resto della rete, così il tracciato non si confonde con
  le linee su cui corre. Durante la guida l'animazione si ferma, per non rallentare il telefono.
- **Simboli leggibili sulla mappa**: i punti di interesse usano la stessa serie di icone
  dell'interfaccia, disegnate su canvas; toccando un gruppo numerato la mappa si apre
  esattamente allo zoom che lo scioglie, e se i punti sono sovrapposti ne mostra l'elenco.
- **Propone di andare a piedi dove la rete obbliga a un giro**: fra due punti vicini il
  percorso ciclabile può valere il triplo della distanza reale — perché la rete lì non
  passa, o perché passa ma gira. In quel caso accanto alla proposta in bicicletta ne
  compare una a piedi, che unisce direttamente i due punti, e quando il confronto le dà
  ragione viene mostrata per prima; quella in bicicletta resta, e la scelta è di chi parte.
- **Dichiara i tratti da fare a piedi**: quando origine o destinazione cadono fuori dalla
  rete coperta dai dati, il punto non viene rifiutato — il collegamento fino alla rete
  viene disegnato tratteggiato, conteggiato nel totale e annunciato nelle istruzioni.
  Quel solo tratto viene ricalcolato sulla rete pedonale OSM (`VITE_WALK_ROUTING_URL`),
  così segue le strade invece di attraversare i campi; se il servizio non risponde resta
  il segmento in linea d'aria calcolato offline, dichiarato come tale.
- Genera **istruzioni passo-passo** e segnala i cambi di linea.
- **Salva e riapre un itinerario**: scelto un percorso fra le alternative, «Salva itinerario»
  lo scrive in un file `.bicipesaro.json` con geometria, tappe, indicazioni e avvisi;
  «Apri itinerario salvato», nella schermata iniziale, lo ripristina identico senza
  ricalcolarlo, dichiarando la data di salvataggio. Accanto c'è l'esportazione **GPX** per
  ciclocomputer e altre app (sola andata: il GPX non conserva indicazioni e linee percorse).
- Naviga con GPS, distanza e tempo residui, avviso di fuori-percorso e **ricalcolo automatico**:
  - il segno sta sul percorso solo quando ci si è davvero; appena ci si allontana mostra la
    posizione del GPS, e la mappa segue il **verso di marcia**, non quello del tracciato;
  - se si procede nel verso opposto lo dice («Inverti la marcia»); a chi prosegue comunque
    cerca una strada in avanti, e più si insiste meno propone di tornare indietro. Se in
    avanti la rete non porta a destinazione, l’unica proposta resta l’inversione;
  - la strada già percorsa si attenua; spostando la mappa con le dita smette di inseguire la
    posizione, e riprende da sola dopo otto secondi o toccando **Ricentra**.
- **Ti mostra come un ciclista che pedala**, non come un pallino: il segno della posizione e'
  un'icona disegnata su canvas e animata fotogramma per fotogramma, orientata secondo la
  direzione in cui ti muovi. La cadenza della pedalata segue la velocita'
  letta dal GPS e da fermo si ferma — anche per non tenere sveglia la mappa a un semaforo.
  Chi ha chiesto meno animazioni al sistema riceve la stessa icona, immobile.
- **Legge le indicazioni ad alta voce**, come un navigatore: ogni manovra viene annunciata
  **prima** di doverla fare, in tre tempi — un avviso lungo a 600 m (solo sui tratti che lo
  reggono, per non parlare sopra l'annuncio precedente), la preparazione a 300 m e il
  «Ora, gira a destra» a 60 m — piu' partenza, arrivo, fuori-percorso e ricalcolo. Due
  manovre a ridosso l'una dell'altra si dicono in una frase sola («gira a destra, poi
  subito a sinistra»), perche' fra le due non ci sarebbe il tempo di pronunciare due
  annunci. Andando più veloci gli annunci si anticipano: conta il tempo che resta, non i metri.
  Una linea che si interrompe a un incrocio e riprende subito dopo non viene riannunciata.
  Le distanze annunciate sono arrotondate a cifre tonde: il GPS dice 287 metri, ma
  nessuno decide su quel numero. La voce è **registrata**, uguale su ogni telefono: circa 2.900
  frammenti (manovre, distanze, linee, nomi delle vie) letti dalla voce italiana «Nicola» del
  modello neurale libero [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) e montati al
  momento. Scegliendo un percorso si scaricano solo i suoi (qualche centinaio di kB, con il risparmio
  dati attivo solo all'avvio della guida) e restano disponibili fuori rete, insieme alle svolte che
  un ricalcolo può richiedere; i cambi di linea si aggiungono a guida avviata (circa 1,4 MB, non con il
  risparmio dati). Se manca solo il nome di una via la voce dice la manovra senza; se una frase non si
  può montare o non arriva in tempo la legge la sintesi del dispositivo. Il nome della destinazione resta
  scritto sullo schermo: la voce dice «a destinazione». Si zittisce con un tocco e la scelta
  resta memorizzata. Nessuna chiave, nessun testo fuori dal telefono. Se cambiano le vie o le
  frasi, gli audio si rigenerano con `scripts/build-voice.py`; un test segnala quelli mancanti.
- **Festeggia l'arrivo e racconta il viaggio**: raggiunta la destinazione (25 m), la
  navigazione si chiude con una schermata dedicata — sigillo animato, spunta che si
  disegna — e il **riepilogo di quel che si e' percorso**: distanza, tempo reale, media,
  quota di Bicipolitana, linee percorse, punta massima e confronto con la stima data prima
  di partire. Distanza e tempo sono **misurati** durante la navigazione, non preventivati; e
  se la navigazione non ha coperto l'intero percorso — avviata a meta' strada, o conclusa
  dopo un ricalcolo — il riepilogo racconta solo il tratto navigato e lo dichiara, invece di
  attribuire al viaggio una composizione che non ha verificato. Lo stesso riepilogo viene
  letto ad alta voce. Chi ha chiesto meno animazioni al sistema riceve la stessa schermata,
  ferma.
- **Dice che tempo fa adesso a Pesaro**: in alto a sinistra sulla mappa, simbolo e
  temperatura; toccando si aprono percepita, vento (in km/h e punto della rosa dei venti,
  con una nota su quanto si fara' sentire pedalando) e pioggia dell'ultima ora. E' scritta
  l'ora della misura, perche' un dato meteo senza l'ora a cui si riferisce non e'
  verificabile. I dati vengono da Open-Meteo: gratuito, senza chiave, senza backend. Se il
  servizio non risponde l'indicatore dichiara che il meteo non e' disponibile invece di
  lasciare a schermo l'ultimo valore spacciandolo per attuale. L'indicatore c'e' sempre —
  sulla mappa principale e, in basso a sinistra, anche durante la navigazione, dove sapere
  se sta arrivando la pioggia conta di piu'.
- **Dice quando smette (o quando comincia) a piovere**: la stessa richiesta porta le
  **prossime 12 ore**, e l'indicatore le riassume in una riga — «Asciutto fino alle 17»,
  «Piove: asciutto dalle 15» — con le colonne della probabilità ora per ora. Le ore su cui
  il servizio non dichiara una probabilità restano vuote e tratteggiate: non vengono
  disegnate a zero, che vorrebbe dire «non pioverà».
- **Avvisa se torni dopo il tramonto**: incrociando l'ora del tramonto (dichiarata dal
  servizio meteo), il tempo stimato del percorso e il tag `lit` di OSM sugli archi del
  grafo, la scheda del percorso dice «Arrivo alle 19:40, tramonto alle 19:12: 28 min al
  buio», e di quel tratto quanti metri sono su strade **dichiarate** illuminate. Il resto
  non viene contato come buio: viene dichiarato come informazione che manca — nel grafo
  l'illuminazione è nota su una minoranza dei tratti, e sommare le due cose darebbe un
  numero che nessuno ha misurato. L'avviso compare solo quando serve, cioè quando si
  arriva davvero dopo il tramonto.
- **Dice cosa si incontra sulla strada**: per il percorso scelto, il riquadro «Sulla strada»
  elenca le **fontanelle** con il chilometro a cui cadono e la deviazione da fare, dichiara il
  **tratto più lungo senza acqua**, mostra il **fondo** (asfalto, pavé, sterrato — con i metri
  non dichiarati contati a parte, non spacciati per asfalto) e dice come si prende il **vento**,
  confrontando la direzione misurata dal servizio meteo con la direzione di marcia tratto per
  tratto: «vento contro per il 68% del percorso».
- **Filtro «solo lungo il percorso»**: con quindici linee e settantotto punti la mappa è piena.
  Un interruttore nasconde tutto ciò che dista più di 200 m dal percorso scelto, lasciando le
  fontanelle e le officine che si incontrano davvero. Senza un percorso calcolato non nasconde
  nulla e lo dichiara, invece di svuotare la mappa.
- **Qualità dell'aria** nel riquadro meteo: indice europeo **EAQI** con il colore ufficiale
  della fascia e il PM2,5, dallo stesso fornitore (servizio separato, sempre senza chiave).
  Se il servizio dell'aria non risponde la riga sparisce e il meteo resta: le due richieste
  partono insieme e sono indipendenti.
- **«Vicino a te»**: con il GPS attivo, un riquadro sotto il meteo dice qual è la fontanella,
  l'officina o il parcheggio bici più vicini, a che distanza e da che parte. Le distanze sono
  **in linea d'aria** e il riquadro lo dichiara: per scegliere fra tre fontanelle bastano, ma
  non sono lunghezze di percorso.
- **Segnalazioni di chi pedala, che restano sulla mappa**: una buca, un cantiere, un cancello
  nuovo, una fontanella guasta, un punto utile. Si tocca «Segnala un punto», poi la mappa, si
  sceglie il tipo e si aggiunge una nota. Le segnalazioni restano fra un'apertura e l'altra
  dell'app, hanno un segno **visivamente diverso** dai punti del GeoPackage (pastiglia
  colorata con alone, non pastiglia bianca), portano sempre la data, e dopo 90 giorni si
  presentano da sé come «da verificare» invece di sembrare fresche. **Vivono nel browser di
  chi le scrive e in nessun altro posto**: il progetto non ha un backend, e l'app lo dice
  prima che si prema Salva, invece di lasciar credere che qualcuno le riceva. Per condividerle
  si esporta un file `.json` che un'altra persona può importare (i doppioni vengono
  riconosciuti); per avvisare chi può intervenire c'è il canale ufficiale del Comune. Non
  entrano nel calcolo dei percorsi: cambiare di nascosto un itinerario in base a una nota non
  verificata sarebbe la cosa peggiore che questa funzione potrebbe fare.
- Mostra servizi, ostacoli e punti di svago con tutti gli attributi del GeoPackage.
- È installabile come **PWA** e funziona parzialmente offline.
- Si pubblica su **GitHub Pages** senza backend e senza chiavi API.

## 2. Regola fondamentale sui dati

Il progetto vale quanto i dati che lo sostengono, quindi:

- **nessun dato è inventato.** Linee, coordinate, servizi e ostacoli provengono dai
  GeoPackage originali;
- ciò che non esiste nel dataset resta vuoto e viene mostrato come
  *“Informazione non disponibile”* — mai come stringa inventata;
- i **nomi ufficiali** delle linee non sono nel dataset: il campo `officialName` è `null`
  e va compilato in `data/lines.json` solo a partire da una fonte verificabile;
- lo **stato** delle linee (attiva/chiusa) non esiste nel dataset: è `unknown`;
- tempi, punteggi di sicurezza e fattori di superficie sono **stime euristiche
  dichiarate**, non misure di campo, e sono tutte concentrate in file di configurazione;
- non vengono mostrate chiusure o lavori in corso: manca una fonte ufficiale in tempo
  reale. La struttura per farlo (`data/incidents.json`) è predisposta e mostra un
  incidente solo se dichiara una `source`;
- l’app non dichiara mai un percorso “sicuro”, ma *“più sicuro secondo i dati disponibili”*.

Le anomalie trovate nei dati non sono state nascoste: sono elencate in
[`docs/data_audit_report.md`](data_audit_report.md) e mostrate nell’interfaccia.

## 3. Architettura

```
                 QGIS (Pesaro2026.qgz + GeoPackage, EPSG:3004)
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        │        pipeline Python (eseguita offline)           │
        │                                                     │
        │  validate-gis.py  →  docs/data_audit_report.md      │
        │  convert-gpkg.py  →  data/geojson/, lines.json      │
        │  build-routing-graph.py → data/routing/graph.json   │
        │  generate-metadata.py   → public/data/              │
        └──────────────────────────┬──────────────────────────┘
                                   │  file statici
                    ┌──────────────┴───────────────┐
                    │   Frontend React + TypeScript │
                    │                               │
                    │   MapLibre GL JS  ← mappa     │
                    │   A* su grafo locale ← routing│
                    │   Geocoder composito ← ricerca│
                    │   Service worker  ← PWA       │
                    └───────────────────────────────┘
```

Il calcolo dei percorsi avviene **nel browser**, sul grafo generato dai dati GIS.
Non serve un server, non servono chiavi API, e l’app continua a calcolare percorsi
anche senza rete una volta caricati i dati.

### Struttura del repository

```
scripts/                 pipeline GIS (Python)
  gis_config.py          parametri condivisi: CRS, tolleranze, stime
  validate-gis.py        FASE 1 — analisi e validazione
  convert-gpkg.py        FASE 2 — conversione in GeoJSON + lines.json
  build-routing-graph.py FASE 3 — costruzione del grafo
  generate-metadata.py   FASE 4 — manifesto e pubblicazione
  build-stations.py      fermate dello schema, dalle linee e dai nomi delle vie OSM

data/
  raw/                   copia intatta dei GeoPackage e del progetto QGIS
  tracciati/             le linee ridisegnate sulle strade vere
  geojson/               dati convertiti in WGS84
  processed/             rete stradale completa (solo per il grafo)
  routing/               graph.json, topology_report.json
  metadata/              validation.json, conversion.json, manifest.json
  lines.json             anagrafica delle linee
  metadata.json          metadati del progetto

public/data/             i soli file scaricati dal browser
src/
  features/network/      schema della rete, legenda, indice e schede delle linee
  components/            Layout, Map, Poi, Search, Routing, Navigation, Weather, UI
  pages/                 Percorso, Dettaglio linea, Servizi, Progetto, Privacy
  services/              routing/, guidance/ (posizione sul percorso, verso, ricalcolo), geocoding/, data.ts, itinerary.ts,
                         voice.ts, voiceGuidance.ts, tripSummary.ts
  hooks/                 useLocation, useNavigation, useGeocoding, useWakeLock,
                         useVoiceGuidance
  store/                 stato globale (Zustand)
  types/                 tipi condivisi
  config/                parametri, profili di calcolo, colori e trame delle linee, icone
  styles/                un foglio per area, sopra i valori comuni di tokens.css
  utils/                 geometria e formattazione
tests/                   data/, routing/, utils/, geocoding/, navigation/, network/,
                         guidance/ (viaggi interi simulati secondo per secondo), meteo/, gita/, segnalazioni/
```

## 4. I dati GIS di partenza

| Layer | Feature | Geometria | Contenuto |
|---|---|---|---|
| `linee_bicipolitana` | 18 | MultiLineString | le 15 linee, campo `Nome_Linea` |
| `servizi_bicipolitana` | 35 | Point | fontanelle, parcheggi, noleggi, officine |
| `ostacoli_bicipolitana` | 31 | Point | barriere ciclabili (tag OSM) |
| `punti_svago` | 12 | Point | parchi, belvedere, area picnic |
| `strade` | 5.208 | LineString | rete stradale OSM di Pesaro, 679 km |

Estensione: 12,83–13,00 E · 43,84–43,94 N. Lunghezza totale delle linee nel
rilievo originale: 61,06 km.

**Le linee pubblicate non sono quelle del rilievo**, che in più punti tagliava fuori strada: sono
ridisegnate sulle strade e sulle ciclabili di OpenStreetMap, seguendo la mappa ufficiale 2024 del
Comune, e misurano **58,64 km**. Il GeoPackage nuovo sta in `data/tracciati/`; criteri, fonti e
punti ancora incerti sono in [`docs/tracciati.md`](tracciati.md).

### Anomalie realmente presenti nei dati

Rilevate automaticamente dalla FASE 1 e **non corrette d’ufficio**:

| Anomalia | Trattamento |
|---|---|
| Feature 3 (linea 3) ha geometria vuota | esclusa dal routing, dichiarata nei metadati |
| La linea 13 non ha categoria nella simbologia QGIS | colore di ripiego, marcato `colorNeedsConfirmation` |
| Le linee 2 e 5 condividono il colore `#1f78b4` | conservato nei dati e segnalato in `colorConflictsWith`; l’interfaccia usa colori propri |
| Le linee 5 e 7 sono spezzate in 2 tronconi (distanza 0,0 m) | ricongiunte dal `linemerge` |
| 31 coppie di linee si toccano per attraversamento | nodalizzate nel grafo |

## 5. Sistemi di riferimento

- **EPSG:3004** (Monte Mario / Italy zone 2) — CRS del progetto QGIS. Usato per tutte le
  misure metriche: lunghezze, tolleranze, distanze, snapping.
- **EPSG:4326** (WGS84) — usato per il web, perché la cartografia in rete e l’API di
  geolocalizzazione del browser lavorano in longitudine/latitudine.

I file originali **non vengono mai riproiettati sul posto**: la conversione produce nuovi
file, mentre `data/raw/` resta identico al progetto QGIS.

Nota: il layer `bicipolitanaquery` presente nel GeoPackage dei servizi è una copia in
EPSG:4326 dello stesso contenuto; la pipeline usa il layer `servizi_bicipolitana` in
EPSG:3004, coerente con il resto del progetto.

## 6. Pipeline di conversione

```bash
npm run data
```

equivale a:

```bash
python scripts/validate-gis.py         # FASE 1 — analisi e audit
python scripts/convert-gpkg.py         # FASE 2 — GeoJSON, lines.json, metadata.json
python scripts/build-routing-graph.py  # FASE 3 — grafo e report topologico
python scripts/generate-metadata.py    # FASE 4 — manifesto e pubblicazione
```

La FASE 1 termina con esito negativo se trova problemi bloccanti: in quel caso **il grafo
non va costruito** finché i dati non sono corretti in QGIS.

Dipendenze Python: `geopandas`, `shapely`, `pyproj`, `pyogrio` (installabili con
`pip install geopandas shapely pyproj pyogrio`).

## 7. Il grafo di routing

Costruito da `build-routing-graph.py` unendo Bicipolitana e rete stradale in un unico
grafo planarizzato:

1. le `MultiLineString` vengono esplose in `LineString`;
2. si calcolano **tutte le intersezioni reali** fra archi (bici↔bici, bici↔strada,
   strada↔strada);
3. si rilevano i **near miss** — archi vicini ma non intersecanti;
4. ogni arco viene tagliato nei punti di intersezione;
5. i nodi coincidenti vengono fusi;
6. a ogni arco si associano lunghezza, tempo stimato, tag ciclabili, ostacoli entro il
   raggio di influenza e punteggio di sicurezza;
7. si analizzano le componenti connesse e si potano gli archi irraggiungibili.

### Tolleranze differenziate, e perché

| Parametro | Valore | Motivazione |
|---|---|---|
| `TOPOLOGY_SNAP_TOLERANCE_METERS` | 5,0 m | raggio entro cui si cercano i tratti vicini, nel controllo dei dati e nel grafo; a collegarli sono le due soglie qui sotto |
| `NEAR_MISS_TOLERANCE_ROAD_ROAD_M` | 0,5 m | le strade vengono da un solo estratto OSM: agli incroci reali condividono già il nodo. Due strade vicine ma separate lo sono davvero (muro, argine, sottopasso): collegarle a 5 m creerebbe **scorciatoie inesistenti** |
| `NEAR_MISS_TOLERANCE_BICIPOLITANA_M` | 1,0 m | le linee ridisegnate corrono sugli stessi vertici OSM delle strade, ma una parte delle ciclabili è più recente dell’estratto stradale e può distare qualche decimetro |
| `OBSTACLE_INFLUENCE_RADIUS_M` | 12,0 m | distanza entro cui un ostacolo puntuale è considerato sull’arco |
| `SIMPLIFY_TOLERANCE_METERS` | 1,0 m | semplificazione Douglas-Peucker, sotto la precisione della digitalizzazione |
| `MIN_EDGE_LENGTH_M` | 0,30 m | sotto questa soglia due nodi sono lo stesso punto e vengono fusi |

### Risultato

| | |
|---|---|
| Nodi | 8.648 |
| Archi | 13.838 (di cui 3.272 di Bicipolitana) |
| Componenti connesse | **1** |
| Bicipolitana raggiungibile | **100%** (65,06 km, corsie di ritorno comprese) |
| `graph.json` | 2,6 MB → **~480 KB** serviti compressi |

### Illuminazione pubblica: un dato dichiarato, e la sua assenza pure

Ogni arco porta il campo `lt` quando OSM dichiara il tag `lit`: **1** illuminato, **0** non
illuminato. Se il tag manca, il campo **non c'è** — e la sua assenza non viene tradotta in
«strada buia», perché nessuno l'ha rilevata.

| | Archi | Lunghezza |
|---|---|---|
| Dichiarati illuminati (`lt: 1`) | 5.363 | 167,5 km |
| Dichiarati non illuminati (`lt: 0`) | 275 | 9,8 km |
| **Non dichiarati** (campo assente) | 8.200 | 553,2 km |

La terza riga è il motivo per cui l'avviso sul tramonto (§1) tiene le tre voci separate
invece di sommarle: dire «17 km al buio» quando 16 di quei chilometri sono semplicemente
non rilevati sarebbe un numero inventato.

Diagnostica completa in [`data/routing/topology_report.json`](../data/routing/topology_report.json).

## 8. Il motore di calcolo

**A\*** con euristica ammissibile (distanza in linea d’aria divisa per la velocità massima
teorica del profilo): garantisce il percorso ottimo esplorando meno nodi di Dijkstra.

Costo di un arco:

```
costo = tempo_stimato
      × fattore_tipo            (Bicipolitana favorita o penalizzata)
      × (1 + peso_sicurezza × (1 − safetyScore))
      + penalità_ostacoli
      + penalità_cambio_linea
```

I profili si distinguono solo per questi coefficienti, tutti in `src/config/index.ts`:

| Profilo | Fattore Bicipolitana | Fattore strada | Peso sicurezza | Ostacolo | Cambio linea |
|---|---|---|---|---|---|
| 🚲 Bicipolitana | 0,45 | 1,35 | 0,6 | 20 s | 30 s |
| ⚡ Più veloce | 0,95 | 1,00 | 0,15 | 15 s | 0 s |
| 🌿 Più tranquillo | 0,60 | 1,15 | 1,6 | 45 s | 15 s |
| 🛡️ Più sicuro | 0,50 | 1,25 | 2,4 | 70 s | 20 s |

### Statali e provinciali: vietate, non solo scoraggiate

La Statale 746 e la Provinciale 423 non sono un itinerario ciclabile. Finché erano
soltanto *più care* degli altri archi, bastava che fossero abbastanza più dirette perché
il calcolo le infilasse comunque: il corridoio fra Villa Ceccolini e Villa Fastiggi
tornava fuori in quasi ogni percorso verso ovest, e un progetto che propone quella strada
come percorso in bicicletta non descrive niente che qualcuno farebbe davvero.

La pipeline le marca a monte (`bs=1` in `graph.json`) partendo dal **riferimento
amministrativo OSM** — `ref=SS746`, `ref=SP423` — prima che dalla classe: è il dato che
dice davvero quanto traffico ci passa, mentre la classe di una provinciale di collina può
essere `tertiary` quanto quella di una via di quartiere. Fanno eccezione i tratti con una
ciclabile propria, fisicamente separata dalla carreggiata; una corsia dipinta a bordo
strada no, perché lì si pedala comunque a fianco delle auto.

Il router cerca poi il percorso **a gradini**, concedendo ogni volta il meno possibile:

1. le strade marcate sono **vietate**: l’arco non entra proprio nella ricerca. Fa
   eccezione il **margine di uscita** (`VITE_BUSY_ROAD_ESCAPE_METERS`, 150 m) attorno
   all’origine e alla destinazione — chi abita sulla Statale 746 ci si immette comunque —
   e anche lì l’arco costa 12×, perché il permesso serve a uscire di casa, non a
   guadagnare una scorciatoia;
2. se il percorso non esiste, il margine si allarga (600 m, poi
   `VITE_BUSY_ROAD_ESCAPE_MAX_METERS`, 2500 m) e ci si ferma al primo che funziona. Serve
   ai punti che sulla rete ordinaria non hanno **nessuno** sbocco: a Chiusa di Ginestreto
   il nodo del grafo non ha un solo arco che non sia la SS746, perché l’estratto dei dati
   finisce lì. Allargare l’uscita invece di togliere il divieto tiene la statale confinata
   ai primi metri, invece di riaprirla anche in mezzo al viaggio;
3. ultima risorsa, permesse ovunque a 12× (`VITE_BUSY_ROAD_PENALTY`), con l’avviso
   `traffico` che lo dichiara nominando le strade toccate.

La differenza che conta è fra i due casi: **attraversare** il corridoio non è più
possibile, **uscirne** sì. Sugli otto tragitti di prova non resta un metro di SS746 o
SP423, e il massimo residuo su una qualunque strada a traffico intenso è 226 m,
sull’aggancio di Santa Maria Fabbrecce alla SS16.

Il profilo Bicipolitana **non sceglie sempre la Bicipolitana**: se la destinazione è
lontana dalla rete ufficiale, il costo di un lungo aggiramento supera quello del
collegamento diretto, e il percorso risulta origine → collegamento ciclabile →
Bicipolitana → uscita → destinazione.

### Perché i profili non bastano a fare delle alternative

I quattro profili guardano lo stesso grafo con pesi diversi, ma dove esiste un corridoio
evidente — e Pesaro, lunga e stretta fra il mare e la Foglia, ne ha parecchi — ci
finiscono tutti. Il risultato era che i doppioni venivano scartati e all’utente restava
**un percorso solo**: nessuna scelta, su una mappa costruita apposta per mostrarla.

Dopo il giro sui profili il router ne fa altri, rendendo più cari gli archi già proposti
invece di vietarli: dove la strada è una sola deve poter restare quella. La penalità
cresce a gradini (`ROUTE_ALTERNATIVE_PENALTIES`, 1,8 → 3,2 → 6) perché una penalità
leggera ritrova quasi lo stesso percorso e una pesante manda subito troppo lontano; ci si
ferma appena si raggiunge `VITE_MAX_ROUTE_ALTERNATIVES` (5).

Le due soglie di somiglianza rispondono a due domande diverse. Fra profili si scartano
solo i doppioni veri (`VITE_ROUTE_DUPLICATE_THRESHOLD`, 0,9): «più veloce» e
«Bicipolitana» possono quasi coincidere e restano comunque due risposte oneste a due
domande diverse. Per le alternative la soglia è severa (`VITE_ROUTE_SIMILARITY_THRESHOLD`,
0,7): nascono per aggiungere una strada diversa, e se non lo fanno non hanno motivo di
comparire. La somiglianza si misura nei due versi e si tiene la più alta, altrimenti un
percorso corto contenuto in uno lungo passerebbe per alternativa.

Queste alternative **non portano l’etichetta di un profilo**: si chiamano «Alternativa 1»,
«Alternativa 2», perché non seguono un criterio diverso — seguono lo stesso, su strade
diverse — e dirlo altrimenti sarebbe dichiarare un criterio che non c’è.

Sulla mappa sono disegnate tratteggiate dietro al percorso scelto, con il tempo stimato
scritto sopra, e si scelgono toccandole. Prima erano grigie al 35% di opacità, cioè
invisibili sullo sfondo della mappa: erano già calcolate, ma non si vedevano.

Il `safetyScore` (0–1) è calcolato in fase di build da regole esplicite: classe della
strada, `bicycle=designated`, presenza di corsia ciclabile, illuminazione, limite di
velocità, ostacoli. È un’euristica dichiarata, non un rilievo.

**La pendenza non è considerata**: il progetto GIS non contiene un modello digitale del
terreno, e stimarla sarebbe inventare un dato.

### Dove il percorso si innesta sulla rete

Il grafo ha nodi solo agli incroci, ma chi chiede un percorso si trova quasi sempre a metà
strada fra due incroci. Far raggiungere a piedi l’incrocio successivo significa centinaia
di metri di cammino lungo una strada che si ha di fianco — in campagna, dove un arco può
essere lungo chilometri, molto di più.

Per ogni richiesta il grafo viene quindi **ampliato**: nei punti in cui origine e
destinazione incontrano la rete si aggiungono nodi che spezzano l’arco, e un nodo terminale
collegato ai vari innesti candidati da archi a piedi. È il calcolo del percorso a scegliere
dove conviene entrare in rete, perché è l’unico che vede insieme il cammino e la pedalata
che ne segue: così un innesto qualche metro più lontano ma sulla Bicipolitana può battere
uno più vicino ma su una statale. L’indice caricato dal file non viene mai modificato.

**Non tutti i metri a piedi sono uguali.** Raggiungere una strada a scorrimento significa
camminare sul ciglio di una carreggiata veloce — e poi immettersi in bicicletta proprio lì;
arrivare a una ciclabile o a una via residenziale no. Il costo del collegamento è quindi
moltiplicato per l'esposizione dell'arco su cui ci si innesta, `1 + VITE_WALK_SAFETY_WEIGHT
× (1 − safety)`: un innesto un po' più lontano ma su una via tranquilla può battere quello
davanti a casa sulla statale. Il punteggio di sicurezza è quello euristico del grafo,
dichiarato come tutti gli altri.

Tre vincoli tengono onesto il meccanismo: gli innesti candidati devono stare entro
`ATTACH_TOLERANCE_METERS` (150 m) dal più vicino, oltre non vengono nemmeno considerati; un
minuto a piedi costa `VITE_WALK_COST_FACTOR` (2,2) volte un minuto pedalato, perché
spingere la bici è peggio che pedalare anche a parità di minuti; e la distanza dichiarata
resta sempre quella vera, perché l'esposizione pesa sulla *scelta*, non sui numeri mostrati.

### Punti fuori dalla rete coperta dai dati

Il grafo copre l’area del progetto. Un punto scelto fuori da quell’area **non viene
rifiutato**: si cerca la rete entro `VITE_WALK_SNAP_MAX_DISTANCE_METERS` (40 km, cioè tutta
la provincia) e il tratto scoperto entra nel percorso come collegamento dichiarato —
tratteggiato sulla mappa, conteggiato in distanza e tempo, annunciato nelle istruzioni.
Il limite resta solo per non pretendere di collegare alla Bicipolitana un punto che con
Pesaro non ha niente a che vedere.

**Il raccordo non è sempre a piedi.** Sotto `VITE_CONNECTOR_RIDE_THRESHOLD_METERS` (500 m)
si spinge la bicicletta — attraversare, uscire da un cortile — e il tratto viene calcolato
sulla rete pedonale. Sopra, si pedala: il tempo usa la velocità in bicicletta, l’istruzione
dice «raggiungi in bicicletta», l’icona è una bici e il tratto viene calcolato con il
profilo ciclabile più prudente che il servizio espone. Proporre un’ora di cammino a chi
chiede un percorso ciclabile, solo perché i dati del progetto finiscono prima di casa sua,
non sarebbe una risposta.

**Dove la rete non arriva, si può andare a piedi.** Fra due punti che stanno entrambi
fuori dalla rete — le frazioni attorno a Pesaro — il calcolo aggancia comunque la
Bicipolitana, e per toccare poche centinaia di metri di linea può proporre il triplo della
distanza reale: da Borgo Santa Maria a Case Bruciate sono 1,2 km in linea d’aria e 3,9 km
di percorso, di cui 3,2 km di soli raccordi. In quel caso accanto alla proposta in
bicicletta ne compare una **a piedi**, che unisce direttamente i due punti. Non sostituisce
l’altra: la scelta resta di chi parte.

La prima condizione è sempre la stessa: i due punti devono stare entro
`VITE_WALK_ONLY_MAX_METERS` (5 km). Sotto `VITE_WALK_ONLY_ALWAYS_METERS` (1,5 km) tanto
basta: su un tratto corto camminare è un’alternativa che si valuta comunque, e l’ordine
per tempo la mette al posto che le spetta — in centro resta in fondo, dietro alla
bicicletta. Oltre quella distanza servono due situazioni diverse, perché il giro disastroso
ha due cause distinte. **La rete non passa di lì**: metà del viaggio è raccordo
fuori rete (`VITE_WALK_ONLY_MIN_CONNECTOR_SHARE`) e allora basta un allungamento modesto
(`VITE_WALK_ONLY_MIN_DETOUR_OFF_NETWORK`, 1,15) — quel percorso è già un cammino con in
mezzo qualche centinaio di metri di ciclabile. **La rete c’è ma gira**: fra Villa Ceccolini
e Case Bruciate sono 2,5 km e il percorso ciclabile ne misura 11,9, perché le linee fanno
un altro giro; di raccordi non ce n’è quasi, ma il giro resta un giro, e basta superare
`VITE_WALK_ONLY_MIN_DETOUR` (1,6 volte la linea d’aria). Sotto queste soglie il percorso in
bicicletta che si allunga poco — per evitare una statale, per girare attorno al Foglia —
sta facendo il suo mestiere, e non si vede proporre accanto di scendere di sella. Durante
la navigazione la proposta non compare: lì si ricalcola il percorso che si sta già
facendo, e cambiare mezzo a chi è in sella perché ha sbagliato una svolta non è una
risposta.

**L’ordine delle proposte.** Fra i percorsi pedalati vale la regola di sempre: la
Bicipolitana in cima, dietro gli altri per tempo stimato. Il cammino non appartiene a quel
gruppo. Dove metà del viaggio è fuori rete va davanti a tutti, e non per tempo: quei minuti
valgono la velocità della bicicletta su strade che il progetto non contiene, e un giro che
triplica la distanza reale riesce così a dichiarare *meno* minuti di una camminata diretta
— cioè verrebbe mostrato per primo proprio il giro che la proposta a piedi esiste per
evitare. Dove invece la rete c’è e semplicemente gira, i minuti sono confrontabili e
decidono loro: il cammino passa davanti solo se costa meno tempo.

**Fin dove si va a piedi.** Un cammino di qualche chilometro è una cosa che si fa; uno di
dodici no. Il collegamento diretto sceglie quindi il mezzo secondo la distanza: a piedi fino
a `VITE_WALK_ONLY_MAX_METERS` (5 km), **in bicicletta** oltre — stesso percorso, etichetta
«In bicicletta, fuori rete», tempo stimato alla velocità della bicicletta. La scelta viene
rifatta **dopo** la rifinitura sulle strade: quattro chilometri e mezzo in linea d’aria che
ne diventano sette di strade non sono più una camminata, e il percorso lo dichiara.

Anche sulla mappa il mezzo ora si vede. I collegamenti fuori rete restano tratteggiati —
non sono percorsi calcolati sui dati del progetto — ma quelli **a piedi** sono un punteggiato
viola sottile, quelli **da pedalare** trattini lunghi e linea più spessa, nel grigio della
viabilità ordinaria. Da Cattolica la rete del progetto è a quasi dieci chilometri: quel
raccordo il calcolo lo considerava pedalato da sempre, ma finché portava il colore del
cammino la mappa raccontava il contrario, e sembrava una camminata di due ore.

**Quando in bicicletta non si passa, resta il collegamento diretto.** Se fra i due punti i dati non
contengono nessuna strada percorribile — due tratti di rete scollegati, un senso unico che
chiude l’unico sbocco, un capo isolato — il calcolo non risponde più con un messaggio e una
mappa vuota: restituisce il cammino diretto, dichiarato per quello che è e **senza tetto di
distanza**. Il limite dei cinque chilometri vale per il cammino proposto *accanto* a un
percorso ciclabile che esiste; qui non esiste, e un cammino lungo con la sua distanza
scritta è più utile di un errore. Resta invece il messaggio per i punti oltre
`VITE_WALK_SNAP_MAX_DISTANCE_METERS` (40 km dalla rete): lì il progetto non ha dati di alcun
tipo, e una retta su un territorio che non conosce non sarebbe un percorso.

**Il cammino segue le strade, non i campi.** Come i raccordi, il percorso a piedi viene
ridisegnato sulla rete pedonale OSM (`VITE_WALK_ROUTING_URL`): fra Borgo Santa Maria e Case
Bruciate la linea d’aria è 1,8 km e il tracciato reale 3,4 km lungo Strada della Selva
Grossa e Strada Case Bruciate. Il limite di plausibilità è suo
(`VITE_WALK_ONLY_MAX_DETOUR`, 3) ed è più largo di quello dei raccordi
(`VITE_WALK_ROUTING_MAX_DETOUR`, 2,5), per un motivo preciso: in un raccordo la linea
d’aria è un pezzo di un percorso che comunque esiste, qui sarebbe tutto il percorso, e
mostrarla dritta attraverso i campi significa mostrare una cosa che non si può fare. Se il
servizio non risponde il cammino resta in linea d’aria, dichiarato come tale dalla scheda.

L’ordine viene **ricalcolato dopo la rifinitura** dei raccordi sulle strade reali: lì un
tratto in linea d’aria può raddoppiare, e un percorso che dichiarava un quarto d’ora ne
dichiara ottanta minuti. La selezione segue il nuovo ordine solo se era quella automatica:
se chi guarda ha già scelto un percorso, quella scelta resta.

Il **percorso in bicicletta** non ha alcun servizio esterno di riserva, ed è una scelta:
farlo dipendere da una chiave API e da una rete disponibile smentirebbe proprio la
funzione che il progetto rivendica come offline. Fuori dai 40 km l’app dichiara che il
punto è fuori area, invece di inventare un percorso su dati che non ha.

Il **collegamento a piedi**, invece, viene rifinito su rete pedonale OSM
(`VITE_WALK_ROUTING_URL`, per impostazione predefinita il Valhalla pubblico di
OpenStreetMap): senza una rete pedonale nei dati del progetto quel tratto resterebbe una
linea d'aria che attraversa campi ed edifici, cioè un percorso che nessuno può fare.
Il servizio viene interrogato con un profilo pedonale tarato: percorsi pedonali e
marciapiedi resi più convenienti, vicoli e passi carrai scoraggiati, scale e sentieri
impegnativi penalizzati — con una bicicletta a mano non sono un'alternativa. E se il
percorso che torna supera di `VITE_WALK_ROUTING_MAX_DETOUR` volte la linea d'aria, fra i
due punti c'è una barriera (un'autostrada, una ferrovia): la risposta è corretta ma
inutilizzabile, e si tiene la linea d'aria dichiarata come tale invece di mostrare un giro
di chilometri.

La chiamata riguarda solo quel tratto, invia soltanto le sue due coordinate, non richiede
chiavi e non blocca la comparsa del risultato: il percorso appare subito con il tratto
calcolato offline e viene ridisegnato quando la risposta arriva. Se il servizio non
risponde — o se si svuota `VITE_WALK_ROUTING_URL` — l'app torna al comportamento
interamente offline, con il collegamento in linea d'aria dichiarato come tale.

## 9. Scelte tecniche del frontend

**React + TypeScript + Vite**: tipizzazione stretta su strutture geometriche complesse,
build veloce, output statico adatto a GitHub Pages.

**MapLibre GL JS invece di Leaflet**, per tre motivi concreti:

1. rende su GPU migliaia di geometrie (quasi 14.000 archi, POI, percorso) senza degrado, dove
   Leaflet crea un nodo DOM per elemento;
2. espone rotazione e inclinazione della camera, indispensabili per la modalità
   navigazione orientata secondo la direzione di marcia;
3. è una libreria libera, senza vincoli di provider: il basemap è configurabile e
   l’applicazione non dipende da servizi proprietari.

Il basemap predefinito è lo stile **Positron di OpenFreeMap**, vicino a quello del progetto QGIS
originale. L’attribuzione non è rimovibile: sul telefono, dopo cinque secondi, si riduce al
pulsante informativo che la riapre.

**Lo schema è disegnato a mano, non calcolato**: [`layout.ts`](../src/features/network/layout.ts)
contiene i tracciati e le posizioni dei nomi, [`stations.json`](../src/features/network/stations.json)
le fermate ricavate dai dati da `scripts/build-stations.py`. I test controllano che le linee
seguano gli angoli di 45 gradi, che ogni fermata stia sulla propria linea e che nessun nome si
sovrapponga a un altro.

**I colori delle linee sono in [`lineStyle.ts`](../src/config/lineStyle.ts)**: sostituiscono quelli di
QGIS solo a schermo, perché lì due linee ne condividono uno e una ne è priva. I file dei dati
restano invariati.

**Zustand** per lo stato globale: sufficiente per questa scala e senza boilerplate.

**HashRouter**: GitHub Pages serve solo file statici e non riscrive le rotte lato server;
con l’hash ogni URL profondo (`/#/linea/3`) resta valido anche ricaricando la pagina.

**Un error boundary alla radice** ([`src/components/UI/ErrorBoundary.tsx`](../src/components/UI/ErrorBoundary.tsx)):
senza, un'eccezione in fase di render lascerebbe una pagina bianca — il caso peggiore per
un'app installata, dove non c'è una console da consultare e l'utente non distingue un
errore da un caricamento lento. È l'unico componente a classe del progetto, perché React
non espone `componentDidCatch` ai componenti a funzione.

## 10. Installazione

Requisiti: **Node.js 22** (dalla 22.12, la versione usata per pubblicare), **Python ≥ 3.10** (solo per rigenerare i dati).

```bash
git clone <url-del-repository>
cd bicipolitana-pesaro
npm install
cp .env.example .env      # facoltativo: i default funzionano già
```

I dati sono già generati in `public/data/`, quindi l’app parte subito.

## 11. Sviluppo

```bash
npm run dev        # server di sviluppo su http://localhost:5173
npm run dev:lan    # come sopra, raggiungibile dagli altri dispositivi della rete
npm run dev:mobile # come dev:lan ma in HTTPS: serve per provare il GPS dal telefono
npm run cert       # una tantum: genera i certificati usati da dev:mobile
npm run cert:trust # una tantum: installa la CA locale su questo computer
npm run lint      # controllo statico
npm test          # suite di test
npm run build     # build di produzione in dist/
npm run preview   # anteprima della build
```

### Aprire l'app dal telefono

`npm run dev:lan` stampa anche l'indirizzo di rete (`http://192.168.x.x:5173/`): basta
digitarlo nel browser del telefono, collegato alla stessa Wi-Fi. Il computer deve restare
acceso con il comando in esecuzione.

### Provare il GPS dal telefono: serve HTTPS

I browser espongono la posizione solo alle **origini sicure**: `https://` oppure
`localhost`. L'indirizzo di rete (`http://192.168.x.x:5173`) non è né l'uno né l'altro,
quindi con `npm run dev` o `npm run dev:lan` il telefono **nega la posizione a
prescindere dall'applicazione**.

Per questo esiste `npm run dev:mobile`, che è l'unico comando ad attivare il TLS: lo
sviluppo normale resta in HTTP, senza certificati fra i piedi, e il certificato si usa
solo quando serve davvero.

```bash
npm run cert         # una tantum: crea certs/rootCA.crt e certs/dev.crt
npm run cert:trust   # una tantum, su questo computer
npm run dev:mobile   # https://192.168.x.x:5173
```

`npm run cert` genera una **CA locale** e il certificato del server firmato da essa,
valido per `localhost` e per gli IP di rete della macchina al momento della generazione.
Serve una CA e non un certificato self-signed perché i browser basati su Chromium
rifiutano un certificato foglia (`ERR_CERT_AUTHORITY_INVALID`) anche se importato fra le
radici: deve esistere un emittente separato di cui fidarsi.

Sul telefono la CA non è installata, quindi comparirà l'avviso sul certificato. Accettarlo
una volta (*Avanzate → Procedi*) basta per vedere l'app, **ma non sempre per la
posizione**: su una pagina con un errore di certificato i browser possono continuare a
negare le funzioni sensibili. Per una prova affidabile si installa `certs/rootCA.crt`
anche sul dispositivo (Android: *Impostazioni → Sicurezza → Credenziali → Installa un
certificato → Certificato CA*; iOS: si installa il profilo e poi si abilita la fiducia
completa in *Generali → Info → Attendibilità certificati*).

Se cambia l'IP locale (rete diversa), rigenera con `npm run cert -- --force`; rigenerando
si crea anche una CA nuova, quindi va reinstallata.

La cartella `certs/` è in `.gitignore`: le chiavi private non vanno mai committate. È
un'impostazione solo per lo sviluppo — in produzione l'HTTPS lo fornisce l'hosting
(GitHub Pages), con un certificato pubblicamente valido e nessun avviso da accettare.

Il resto dell'app dal telefono funziona comunque, scegliendo i punti sulla mappa. Per
un accesso stabile senza computer acceso resta preferibile pubblicare su GitHub Pages,
che rende l'app installabile come PWA.

## 12. Build e deploy

### GitHub Pages

Il workflow [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) installa le
dipendenze, esegue lint e test, compila e pubblica su GitHub Pages a ogni push su `main`.

Passaggi una tantum:

1. su GitHub: **Settings → Pages → Source: GitHub Actions**;
2. push su `main`.

Il percorso base viene ricavato automaticamente dal nome del repository
(`BASE_PATH=/<nome-repo>/`): non serve modificare il codice.

L’URL finale sarà `https://<utente>.github.io/<nome-repo>/`.

### Altri hosting

Qualsiasi hosting statico funziona: basta pubblicare `dist/`. Per un dominio alla radice
si può usare `BASE_PATH=/`.

## 13. Aggiornare i dati GIS

Il flusso è progettato perché l’aggiornamento sia una sostituzione di file, non una
modifica di codice:

```
QGIS  →  GeoPackage aggiornato  →  data/raw/  →  npm run data  →  public/data/  →  build  →  Pages
```

1. aggiorna i layer in QGIS e riesporta i `.gpkg`;
2. copia i file aggiornati in `data/raw/`; le linee invece si modificano in
   `data/tracciati/Linee_bicipolitana_2026.gpkg`, che la pipeline legge al posto dell’originale;
3. esegui `npm run data`;
4. leggi `docs/data_audit_report.md`: se compaiono problemi bloccanti, correggi in QGIS e ripeti;
5. esegui `npm test` per verificare che il grafo resti coerente;
6. fai commit e push.

**I GeoJSON generati non vanno modificati a mano**: la modifica andrebbe persa alla
rigenerazione successiva. Le informazioni aggiunte manualmente (nomi ufficiali, stato)
vanno in `data/lines.json`, che la pipeline non sovrascrive nei campi compilati a mano —
se cambia lo schema, il file viene rigenerato e va reintegrato.

## 14. Variabili d’ambiente

Tutte facoltative: i default funzionano. Vedi [`.env.example`](../.env.example).

| Variabile | Default | Uso |
|---|---|---|
| `VITE_BASEMAP_STYLE_URL` | Positron di OpenFreeMap | stile vettoriale della mappa |
| `VITE_BASEMAP_URL` | tile.openstreetmap.org | mattonelle raster di ripiego |
| `VITE_BASEMAP_ATTRIBUTION` | vuota | attribuzione da aggiungere se si cambia provider: quella predefinita arriva dallo stile |
| `VITE_MAP_LABEL_FONT` | Noto Sans Bold | font delle etichette aggiunte dall’app |
| `VITE_GLYPHS_URL` | tiles.openfreemap.org | glifi usati con il ripiego raster |
| `VITE_GEOCODING_API_URL` | Nominatim | ricerca indirizzi |
| `VITE_GEOCODING_API_KEY` | *(vuota)* | se il provider la richiede |
| `VITE_GEOCODING_DEBOUNCE_MS` | 120 | attesa dopo l’ultimo tasto prima dei suggerimenti locali |
| `VITE_GEOCODING_MIN_INTERVAL_MS` | 1300 | attesa minima fra due richieste a Nominatim |
| `VITE_REPORT_ISSUE_URL` | *(vuota)* | modulo/issue per le segnalazioni |
| `VITE_CYCLING_SPEED_KMH` | 15 | velocità usata per le stime in bici |
| `VITE_WALKING_SPEED_KMH` | 4.8 | velocità usata per i tratti a piedi |
| `VITE_WALK_LEG_MIN_METERS` | 20 | sotto questa soglia il tratto a piedi non viene mostrato |
| `VITE_SNAP_MAX_DISTANCE_METERS` | 700 | raggio entro cui il punto è considerato sulla rete |
| `VITE_WALK_SNAP_MAX_DISTANCE_METERS` | 40000 | raggio massimo entro cui si cerca la rete da un punto fuori area |
| `VITE_CONNECTOR_RIDE_THRESHOLD_METERS` | 500 | oltre questa lunghezza il raccordo si pedala invece di percorrerlo a piedi |
| `VITE_WALK_ONLY_MAX_METERS` | 5000 | oltre questa distanza fra i due punti il percorso a piedi non viene proposto |
| `VITE_WALK_ONLY_MIN_DETOUR` | 1.6 | quanto il percorso ciclabile deve allungarsi sulla linea d’aria perché valga la proposta a piedi |
| `VITE_WALK_ONLY_MIN_CONNECTOR_SHARE` | 0.5 | quota di raccordo fuori rete che da sola giustifica la proposta a piedi |
| `VITE_WALK_ONLY_MIN_DETOUR_OFF_NETWORK` | 1.15 | allungamento minimo richiesto in quel caso |
| `VITE_WALK_ONLY_ALWAYS_METERS` | 1500 | sotto questa distanza il cammino viene proposto sempre |
| `VITE_WALK_ONLY_MAX_DETOUR` | 3 | quanto può allungarsi il cammino ricalcolato sulle strade |
| `VITE_WALK_COST_FACTOR` | 2.2 | quanto pesa un minuto a piedi rispetto a uno pedalato |
| `VITE_WALK_SAFETY_WEIGHT` | 2.5 | quanto conta la pericolosità della via su cui ci si innesta |
| `VITE_WALK_ROUTING_MAX_DETOUR` | 2.5 | oltre questo rapporto sulla linea d’aria il giro pedonale è respinto |
| `VITE_ROUTE_VARIANT_MAX_DETOUR` | 1.4 | quanto una variante può allungare rispetto al percorso migliore |
| `VITE_ROUTE_VARIANT_MAX_BUSY_EXCESS` | 300 | metri di strade trafficate che una variante può aggiungere |
| `VITE_DANGER_BOOST` | 2 | quanto la penalità di pericolosità cresce più che proporzionalmente (0 = lineare) |
| `VITE_BUSY_ROAD_WARNING_METERS` | 150 | metri su statali/provinciali oltre i quali il percorso lo dichiara |
| `VITE_BUSY_ROAD_PENALTY` | 12 | quanto costa una statale quando è l’unico collegamento esistente |
| `VITE_BUSY_ROAD_ESCAPE_METERS` | 150 | entro questo raggio dai capi del viaggio la statale resta percorribile |
| `VITE_BUSY_ROAD_ESCAPE_MAX_METERS` | 2500 | margine massimo, per i punti che non hanno nessun altro sbocco |
| `VITE_REROUTE_DISTANCE_THRESHOLD` | 45 | metri di scostamento prima del ricalcolo |
| `VITE_REROUTE_DEBOUNCE_MS` | 2500 | attesa prima di ricalcolare |
| `VITE_REROUTE_COOLDOWN_MS` | 5000 | attesa minima fra due ricalcoli consecutivi |
| `VITE_SNAP_TO_ROUTE_METERS` | 20 | entro questa distanza il segno sta sul percorso, oltre sta dove dice il GPS |
| `VITE_WRONG_WAY_MS` / `VITE_WRONG_WAY_METERS` | 3000 / 20 | tempo e metri in senso opposto prima di dirlo |
| `VITE_WRONG_WAY_REROUTE_METERS` | 80 | metri in senso opposto prima di cercare una strada in avanti |
| `VITE_TURN_BACK_PENALTY` | 150 | secondi che un’inversione deve far risparmiare per essere proposta; raddoppiano se ignorata |
| `VITE_VOICE_FAR_METERS` | 600 | primo avviso, dato solo sui tratti lunghi |
| `VITE_VOICE_PREPARE_METERS` | 300 | distanza a cui la voce annuncia la manovra in anticipo |
| `VITE_VOICE_NOW_METERS` | 60 | distanza a cui la voce annuncia la manovra da fare ora |
| `VITE_VOICE_PREPARE_SECONDS` / `VITE_VOICE_NOW_SECONDS` | 25 / 5 | anticipo in secondi, quando a velocità più alta supera i metri |
| `VITE_VOICE_CHAIN_METERS` | 120 | sotto questa distanza due manovre si annunciano in una frase sola |
| `VITE_WALK_ROUTING_URL` | Valhalla OSM | rete pedonale per i tratti a piedi; vuoto = solo offline |
| `VITE_WALK_ROUTING_TIMEOUT_MS` | 6000 | oltre questa attesa si tiene il tratto in linea d’aria |
| `VITE_WALK_ROUTING_MIN_INTERVAL_MS` | 1300 | attesa minima fra due richieste al servizio pedonale |
| `VITE_WALK_ROUTING_MIN_METERS` | 40 | sotto questa soglia il tratto non vale una chiamata |
| `VITE_WEATHER_URL` | Open-Meteo | meteo attuale di Pesaro; vuoto = indicatore disattivato |
| `VITE_WEATHER_REFRESH_MS` | 600000 | ogni quanto si richiede il dato aggiornato |
| `VITE_WEATHER_TIMEOUT_MS` | 8000 | oltre questa attesa la richiesta viene abbandonata |
| `VITE_WEATHER_FORECAST_HOURS` | 12 | quante ore di previsione mostrare |
| `VITE_AIR_QUALITY_URL` | Open-Meteo Air Quality | indice EAQI; vuoto = riga dell'aria nascosta |

`.env` è in `.gitignore`: nessuna chiave finisce nel repository.

## 15. Test

```bash
npm test
```

**498 test** su undici gruppi:

- `tests/network/` — schema della rete: geometria, fermate, sovrapposizioni dei nomi, legenda,
  inquadratura e schede;
- `tests/data/` — coerenza dei dati generati, e corrispondenza fra i file scritti
  dalla pipeline in `data/` e le copie pubblicate in `public/data/`: 15 linee, CRS, colori, nodi dentro l’area di
  Pesaro, nessun nome o stato inventato, anomalie note ancora segnalate;
- `tests/routing/` — percorsi reali fra luoghi **presi dai dati** (Parcheggio San Decenzio,
  Velomarche, Viale Trieste, Piazzale della Libertà, Via Solferino, Pista Cardinali), coerenza
  fra geometria e distanza dichiarata, comportamento dei profili, messaggi d’errore
  comprensibili, oltre al salvataggio su file di un itinerario e alla sua riapertura
  (ripristino identico, rifiuto dei file di altre applicazioni o di formato piu' recente,
  esportazione GPX con i caratteri speciali protetti);
- `tests/guidance/` — viaggi interi simulati secondo per secondo: chi segue il percorso, chi lo
  lascia, chi va in senso opposto, e il tragitto del video in cui la guida si era persa;
- `tests/app/` — chi torna sul sito riceve la versione nuova;
- `tests/utils/` — turni delle richieste ai servizi pubblici, geometria e formattazione, con verifica esplicita che l’interfaccia non
  mostri mai `undefined` o `NaN`;
- `tests/geocoding/` — ricerca nei dati locali del progetto (corrispondenze parziali,
  accenti e maiuscole, ordinamento dei risultati) e sul servizio esterno, che non va mai
  contattato mentre si scrive né più di una volta al secondo;
- `tests/navigation/` — guida vocale, riepilogo dell'arrivo e segno della posizione: scelta
  della voce di riserva, copertura della voce registrata su vie e linee, distanze scritte per essere pronunciate
  e arrotondate a cifre tonde, annunci dati in tre tempi e mai ripetuti, manovre vicine dette
  in una frase sola, riepilogo di fine viaggio che tace su quel che non ha misurato, ciclista
  animato che smette di chiedere fotogrammi da fermo, e velocita' ricavata dallo spostamento
  quando il dispositivo non la dichiara.
- `tests/meteo/` — lettura del meteo e della luce: codici WMO tradotti secondo lo standard e
  codici fuori tabella dichiarati invece di essere interpretati, rosa dei venti che chiude il
  cerchio, valori mancanti lasciati vuoti e non stimati, risposte incomplete o in errore che
  falliscono invece di produrre un meteo verosimile; fasce EAQI dell'aria alle soglie
  ufficiali, con il meteo che resta valido quando il servizio dell'aria cade; finestra di pioggia che non promette
  asciutto oltre le ore che conosce; e il conto del buio su un percorso **reale**, dove i
  metri illuminati, quelli non illuminati e quelli non dichiarati devono ricomporre
  esattamente il tratto percorso dopo il tramonto, senza che l'assenza del dato venga
  scambiata per buio;
- `tests/gita/` — quel che si incontra sulla strada: punti reali del GeoPackage proiettati su
  un percorso vero (in ordine di incontro, entro la deviazione dichiarata, barriere escluse),
  tratto più lungo senza fontanelle, raggruppamento dei fondi OSM — dove un valore mai visto
  non diventa «liscio» e l'assenza del tag non diventa «asfalto» — e vento confrontato con la
  direzione di marcia, che tace quando è troppo debole per cambiare la pedalata.
- `tests/segnalazioni/` — le note scritte da chi usa l'app: validazione di tutto ciò che
  arriva da fuori (`localStorage` e file importati possono contenere qualsiasi cosa, e una
  voce corrotta viene scartata, non mostrata a metà), deposito che sopravvive a un browser
  che vieta di scrivere, invecchiamento oltre i 90 giorni, e scambio via file — dove
  reimportare lo stesso file non crea doppioni e una segnalazione propria non viene mai
  sovrascritta da quella di un altro.

I punti di test non sono coordinate inventate: ognuno corrisponde a una via nominata nel
grafo OSM o a un POI del GeoPackage.

**Accessibilità**: le pagine, la ricerca, i percorsi trovati e la guida sono stati controllati con
[axe-core](https://github.com/dequelabs/axe-core) (regole WCAG 2.2 A e AA) su telefono e computer.
Uno strumento automatico trova solo una parte dei problemi: manca una prova con uno screen reader e
con persone che lo usano ogni giorno.

## 16. Limiti attuali

- **Nomi ufficiali delle linee assenti**: il dataset contiene solo gli identificativi.
- **Nomi delle fermate non ufficiali**: ogni fermata prende il nome dalla via più vicina in
  OpenStreetMap. Il dataset contiene solo le linee, non le fermate.
- **Colore della linea 13 di ripiego**: manca dalla simbologia QGIS.
- **Linee 2 e 5 con lo stesso colore**: ambiguità presente nel progetto originale,
  risolta solo a schermo.
- **Nessuna pendenza**: manca un modello digitale del terreno.
- **Nessun dato in tempo reale**: niente chiusure, lavori o traffico.
- **Il senso di marcia sulla Bicipolitana viene da OpenStreetMap**, non da una fonte
  ufficiale: il rilievo originale non lo contiene. Le linee ridisegnate rispettano i sensi
  unici e le rotatorie che OSM dichiara; dove non dichiara nulla il tratto vale nei due versi.
- **Copertura limitata all’estratto OSM**: da un punto fuori da quell’area il percorso
  viene comunque calcolato, raccordando il punto alla rete con un tratto a piedi fino a
  40 km (`VITE_WALK_SNAP_MAX_DISTANCE_METERS`). Oltre quella distanza l’app dichiara che
  il punto è fuori area, invece di inventare un percorso.
- **I tratti a piedi dipendono da un servizio esterno**: il progetto GIS non contiene una
  rete pedonale, quindi il collegamento segue le strade solo quando il servizio pedonale
  (`VITE_WALK_ROUTING_URL`) risponde. Senza rete, o a servizio disattivato, torna a essere
  una linea d’aria che ignora muri, recinzioni e sensi di percorrenza pedonali —
  l’interfaccia dichiara in quale dei due casi si trova.
- **Tempi stimati**, non misurati.
- Il grafo (~480 KB compressi) va scaricato una volta: sulla prima visita in rete lenta
  l’attesa è percepibile; dalla seconda è servito dalla cache.

## 17. Sviluppi futuri

- Inserimento dei nomi ufficiali delle linee da fonte comunale.
- Modello digitale del terreno per considerare la pendenza.
- Feed ufficiale di chiusure e lavori, tramite `data/incidents.json` (oggi un elenco vuoto).
- Backend FastAPI + PostGIS + Valhalla/OSRM per routing su area più ampia: il codice è
  già separato in `services/routing/`, quindi basta un’implementazione alternativa
  dell’interfaccia del router.
- Statistiche personali e stima della CO₂ evitata, solo con un modello documentato.
- Segnalazioni degli utenti raccolte come issue GitHub.

## 18. Licenze e attribuzioni

### Servizi esterni e loro condizioni

L’app usa servizi pubblici gratuiti, adatti a un progetto didattico. **Prima di un uso commerciale o
di un servizio comunale vanno rivisti uno per uno**, perché le condizioni cambiano (verificate il
26 dicembre 2026):

| Servizio | A cosa serve | Condizione da conoscere | Come lo usa l’app |
|---|---|---|---|
| [Open-Meteo](https://open-meteo.com/en/terms) | meteo e aria | gratuito **solo per usi non commerciali**; altrimenti serve un abbonamento | una richiesta ogni 10 minuti |
| [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | indirizzi | niente suggerimenti mentre si scrive; una richiesta al secondo **sommando tutti gli utenti** | solo a richiesta, con cache |
| [Valhalla di FOSSGIS](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/) | tratti a piedi | una richiesta al secondo | in coda, senza ripetere lo stesso tratto |
| [OpenFreeMap](https://openfreemap.org/) | sfondo della mappa | nessun limite, ma nessuna garanzia di continuità | se non risponde si passa alle mattonelle OSM |
| [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | ospita il sito | vietato per attività commerciali online e servizi software a pagamento | file statici |

L’app distanzia le richieste di **ciascun dispositivo**: il limite complessivo di Nominatim non si può
far rispettare senza un server proprio. Con molti utenti servono un fornitore a pagamento o
un’istanza propria, da indicare nelle variabili d’ambiente. Una chiave messa qui finisce però nel
codice del sito ed è leggibile da chiunque: i servizi con chiave segreta richiedono un server intermedio.

### Dati e componenti

- **Dati Bicipolitana**: progetto GIS `Pesaro2026` (Comune di Pesaro come fonte della rete).
- **Rete stradale, servizi, ostacoli, punti di svago**: © OpenStreetMap contributors,
  [ODbL](https://www.openstreetmap.org/copyright).
- **Basemap**: © [OpenFreeMap](https://openfreemap.org) e
  [OpenMapTiles](https://openmaptiles.org), su dati OpenStreetMap.
- **Ortofoto/CTR** di supporto alla digitalizzazione: Regione Marche.
- **Carattere**: Titillium Web, [SIL Open Font License 1.1](https://openfontlicense.org).
- **Icone**: [Lucide](https://lucide.dev), licenza ISC.
- **Voce della guida**: voce sintetica generata con [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M),
  licenza Apache 2.0.
- **Codice**: licenza MIT, vedi [LICENSE](../LICENSE).

Le attribuzioni sono raggiungibili da ogni mappa e non sono rimovibili.
