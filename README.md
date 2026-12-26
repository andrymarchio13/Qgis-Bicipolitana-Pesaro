# Bicipolitana di Pesaro

La rete ciclabile di Pesaro come una metropolitana: uno schema delle linee e un navigatore che
calcola percorsi veri e guida chi pedala. Parte dai dati del progetto QGIS `Pesaro2026.qgz`.

**[Apri il sito](https://andrymarchio13.github.io/Qgis-Bicipolitana-Pesaro/)**

> Progetto universitario, non è un servizio ufficiale del Comune di Pesaro.

## Cosa fa

- **Schema della rete**: 15 linee, 43 fermate e 58,64 km, con ricerca, zoom e stampa in A3.
- **Schede delle linee**: fermate, lunghezza, tempo stimato e coincidenze.
- **Percorsi**: fino a cinque proposte, con quattro criteri: Bicipolitana, più veloce, più
  tranquillo, più sicuro.
- **Guida GPS**: indicazioni a voce, ricalcolo se cambi strada, riepilogo all'arrivo.
- **Lungo la strada**: fontanelle, parcheggi, noleggi, meteo, vento e qualità dell'aria.
- **Uso fuori rete**: il calcolo avviene nel browser, senza server e senza account.

## Avvio

Serve Node.js 22 (dalla 22.12).

```bash
npm install
npm run dev      # sviluppo
npm test         # test
npm run build    # versione da pubblicare, in dist/
```

Ogni push su `main` esegue i controlli e pubblica il sito su GitHub Pages.

## Come funziona

QGIS → script Python (controllo, conversione, grafo) → file statici → app React con MapLibre

| Cartella | Contenuto |
|---|---|
| `data/raw/` | progetto QGIS e GeoPackage originali |
| `data/tracciati/` | linee ridisegnate, usate dall'app |
| `scripts/` | preparazione dei dati, delle fermate e della voce |
| `src/` | applicazione |
| `tests/` | test automatici |

Per aggiornare i dati, modifica i GeoPackage in QGIS ed esegui `npm run data`. Servono Python e
`pip install geopandas shapely pyproj pyogrio`.

## Limiti

- I nomi delle fermate non sono ufficiali: vengono dalla via più vicina.
- Le linee 12 e 13 sono da confermare: non compaiono sulla mappa 2024 del Comune.
- Tempi e livelli di sicurezza sono stime, e le pendenze non sono considerate.
- Non ci sono dati in tempo reale su chiusure, lavori o traffico.
- Il servizio meteo è gratuito solo per usi non commerciali.

## Documentazione

- [Dettagli tecnici](docs/dettagli-tecnici.md): grafo, calcolo dei percorsi, configurazione, test
- [Tracciati](docs/tracciati.md): come sono state ridisegnate le linee, con le fonti
- [Controllo dei dati](docs/data_audit_report.md): anomalie trovate nei dati originali

## Licenze

- **Codice**: [MIT](LICENSE).
- **Dati**: rete dal progetto GIS `Pesaro2026`, con il Comune di Pesaro come fonte; strade, servizi
  e tracciati © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
- **Mappa**: [OpenFreeMap](https://openfreemap.org) e [OpenMapTiles](https://openmaptiles.org).
- **Voce, carattere, icone**: Kokoro-82M (Apache 2.0), Titillium Web (OFL 1.1), Lucide (ISC).
