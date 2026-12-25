# Come sono tracciate le linee

Nel rilievo originale (`data/raw/`) le linee erano approssimate: in più punti uscivano dalla strada
o tagliavano gli incroci, e il navigatore ci mandava chi pedala. Sono state ridisegnate in
`data/tracciati/Linee_bicipolitana_2026.gpkg`. L'originale non è stato toccato.

## Criteri

1. Ogni tratto coincide con una strada o una ciclabile di OpenStreetMap: niente segmenti nel vuoto.
2. Il percorso è quello della mappa ufficiale 2024, confrontato con le relazioni OpenStreetMap
   delle linee, dove esistono.
3. Dove le fonti non bastano resta il percorso del rilievo originale, riportato sulla strada, e la
   linea è segnata da confermare.
4. Sui sensi unici e nelle rotatorie ogni verso ha la sua corsia. Quella di ritorno (campo `tipo`:
   "altro senso") serve al calcolo del percorso e non conta nella lunghezza.

## Linea per linea

| Linea | km prima | km ora | In progetto o in realizzazione (mappa 2024) | Che cosa è cambiato |
|---|---|---|---|---|
| 1 | 3,83 | 3,83 | – | Passa da Viale del Risorgimento e dalla ciclabile delle mura, non più da Viale XXIV Maggio. |
| 2 | 6,25 | 6,30 | – | Sulla ciclabile del lungomare fino a Fosso Sejore. |
| 3 | 9,54 | 7,53 | – | Segue il Foglia. Tolta la coda per Torraccia, Via degli Abeti, Strada di Montefeltro e Strada della Fornace Vecchia: non c'è né sulla mappa ufficiale né su OpenStreetMap. |
| 4 | 2,58 | 2,57 | – |  |
| 5 | 6,21 | 6,23 | 667 m | Il ramo del Campus arriva a Via Guido d'Arezzo e Borgheria. |
| 6 | 1,15 | 1,36 | – | Da Via Fratelli Dandolo e Via Pantano si unisce alla Linea 5. |
| 7 | 5,35 | 5,45 | 527 m | Tracciato diretto da Via Milazzo e Via Nanterre, prolungato fino a Via dei Canonici. |
| 8 | 1,80 | 1,82 | – | Parte da Piazzale Falcone e Borsellino e finisce in Via Guido d'Arezzo. Tolta la coda nel parco sportivo. |
| 9 | 2,25 | 2,28 | – |  |
| 10 | 2,44 | 2,36 | 531 m |  |
| 11 | 2,64 | 2,60 | – |  |
| 12 | 1,53 | 0,96 | – | Non è sulla mappa ufficiale né su OpenStreetMap. Tolto il tratto cieco di Via Liri. **Da confermare.** |
| 13 | 6,15 | 6,09 | – | Non è sulla mappa ufficiale né su OpenStreetMap: segue in gran parte la Linea A. **Da confermare.** |
| A | 6,26 | 6,24 | 3.166 m | Attraversa la ferrovia nel sottopasso vero. |
| B | 3,03 | 3,02 | 638 m | Percorre Via Sandro Pertini e la rotatoria della Celletta nel verso giusto. |

I metri "in progetto" sono letti sulla legenda della mappa del 2024: da allora qualche tratto può
essere stato completato. Nel calcolo del percorso, su strade a scorrimento, quei tratti valgono come
strada con le auto e il percorso lo scrive.

## Fonti

- Comune di Pesaro, [Bicipolitana](https://www.comune.pesaro.pu.it/viabilitaemobilita/citta-della-bicicletta/bicipolitana/)
  e [Pesaro Citymap Bicycle 2024](https://www.comune.pesaro.pu.it/fileadmin/user_upload/COMUNE_PESARO/AREE_TEMATICHE/VIABILITA_MOBILITA/Pagine/Bici/Bicipolitana/mappa/CityMap_BICYCLE_24.jpg).
  La mappa è protetta da diritto d'autore: è stata consultata, non copiata nel progetto.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Relazioni: 1 = 3412718, 2 = 3421225,
  3 = 3467915, 4 = 3407008, 5 = 3468876, 6 = 3419920, 7 = 3430780, 8 = 3516203, 9 = 3413624,
  10 = 3580711, 11 = 3432987, A = 17948049, B = 17949499. Per 12 e 13 non ce n'è una.
