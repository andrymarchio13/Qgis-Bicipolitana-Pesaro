/** Pagine di testo: il progetto e la provenienza dei dati, la privacy. */
import type { ReactNode } from 'react';

import { SiteFooter } from '../components/Layout/SiteFooter';
import { Icon, LineBadge } from '../components/UI';
import { REPORT_ISSUE_URL } from '../config';
import { PATTERN_LABEL, lineStyle, type LinePattern } from '../config/lineStyle';
import { LineSwatch } from '../features/network/LineStroke';
import { STATIONS } from '../features/network/network';
import { useAppStore } from '../store/useAppStore';
import type { LayerDates } from '../types';
import { formatDate } from '../utils/format';

const formatNumber = (value: number): string => value.toLocaleString('it-IT');

/** Una linea d'esempio per ciascuna trama. */
const PATTERN_EXAMPLES: Record<LinePattern, string> = {
  pieno: '1',
  filetto: '5',
  tratti: '8',
  punti: '3',
};

function DocumentPage({ children }: { children: ReactNode }): JSX.Element {
  return (
    <main className="page">
      <article className="document">{children}</article>
      <SiteFooter />
    </main>
  );
}

export function AboutPage(): JSX.Element {
  const metadata = useAppStore((s) => s.data?.metadata);
  const lines = useAppStore((s) => s.data?.lines);
  const totalKm = lines?.reduce((sum, line) => sum + line.lengthKm, 0);

  return (
    <DocumentPage>
      <h1>Il progetto</h1>
      <p className="document__lead">
        La Bicipolitana di Pesaro letta come una rete di trasporto: linee, fermate, coincidenze e
        tempi, a partire da un rilievo realizzato in QGIS.
      </p>
      <p>
        Il sito nasce come progetto di Geomatica all’Università degli Studi di Urbino Carlo Bo. Ha
        scopo didattico e <strong>non è un servizio ufficiale del Comune di Pesaro</strong>: prima
        di partire, la segnaletica sulla strada vale più di ciò che è scritto qui.
      </p>

      <h2>Che cosa contengono i dati</h2>
      {metadata ? (
        <dl className="figures">
          <Figure value={formatNumber(metadata.counts.lines)} label="linee" />
          {totalKm ? (
            <Figure value={`${totalKm.toLocaleString('it-IT', { maximumFractionDigits: 0 })} km`} label="di tracciato" />
          ) : null}
          <Figure value={formatNumber(metadata.counts.servizi)} label="servizi" />
          <Figure value={formatNumber(metadata.counts.ostacoli)} label="ostacoli" />
          <Figure value={formatNumber(metadata.counts.svago)} label="punti di interesse" />
        </dl>
      ) : null}
      <p>
        I chilometri sommano le linee una per una: i tratti percorsi da due linee contano due
        volte.
      </p>

      <h2>Come si legge lo schema</h2>
      <p>
        Lo schema semplifica le distanze e raddrizza le curve. Ogni linea si riconosce in tre modi:
        dalla sigla, dal colore e dalla trama, così resta distinguibile anche per chi non percepisce
        bene i colori.
      </p>
      <ul className="pattern-key">
        {(Object.keys(PATTERN_EXAMPLES) as LinePattern[]).map((pattern) => (
          <li key={pattern}>
            <LineBadge id={PATTERN_EXAMPLES[pattern]} size="sm" />
            <LineSwatch look={lineStyle(PATTERN_EXAMPLES[pattern])} />
            <span>{PATTERN_LABEL[pattern]}</span>
          </li>
        ))}
      </ul>
      <p>
        Le {STATIONS.length} fermate non esistono come tali nei dati: sono i capolinea, gli incroci
        fra linee e alcuni punti intermedi dei tracciati, chiamati con il nome della via più vicina
        su OpenStreetMap. Anche i colori sono una scelta grafica di questo sito.
      </p>

      <h2>Come sono stimati i tempi</h2>
      <p>
        I tempi valgono per una velocità costante
        {metadata ? ` di ${metadata.estimates.cyclingSpeedKmh} km/h` : ''}. Nel calcolo dei
        percorsi il fondo stradale li corregge, quando OpenStreetMap lo dichiara. Pendenze,
        semafori, traffico e meteo non entrano nella stima.
      </p>

      <h2>Limiti</h2>
      <ul>
        <li>Chiusure e cantieri non compaiono: nessuna fonte in tempo reale è collegata al sito.</li>
        <li>
          Il percorso «più sicuro» è tale secondo i dati disponibili. È un’indicazione, non una
          garanzia.
        </li>
        <li>Nei dati mancano i nomi ufficiali delle linee e il loro stato di realizzazione.</li>
        {metadata?.excludedFeatures.map((feature) => (
          <li key={feature.feature}>
            Un elemento{feature.line ? ` della linea ${feature.line}` : ''} è escluso:{' '}
            {feature.reason}.
          </li>
        ))}
      </ul>

      {metadata ? (
        <>
          <h2>Fonti</h2>
          <ul>
            {metadata.sources.map((source) => (
              <li key={source}>{source}</li>
            ))}
          </ul>
          {metadata.layerDates ? <DataDates dates={metadata.layerDates} /> : null}
          <p className="muted">
            Sistema di riferimento: {metadata.crsOriginal} all’origine, {metadata.webCrs} sul web. Sfondo
            della mappa: OpenFreeMap, OpenMapTiles. Meteo: Open-Meteo.
            La voce della guida è sintetica, generata con il modello libero Kokoro.
          </p>
        </>
      ) : null}

      <ReportSection />
    </DocumentPage>
  );
}

export function PrivacyPage(): JSX.Element {
  return (
    <DocumentPage>
      <h1>Privacy</h1>
      <p className="document__lead">
        Il sito non ha account, non ha un server proprio e non raccoglie dati personali.
      </p>

      <h2>La tua posizione</h2>
      <p>
        Il sito chiede la posizione solo quando usi «La mia posizione», ordini i servizi per
        distanza o avvii la navigazione. Resta nel browser per la durata della sessione e{' '}
        <strong>non viene memorizzata</strong>. Se neghi il permesso puoi scegliere i punti sulla
        mappa.
      </p>
      <p>
        Il percorso in bicicletta si calcola sul dispositivo. Fa eccezione il tratto a piedi fra il
        tuo punto e la rete ciclabile: le due coordinate di quel collegamento vanno al servizio
        pedonale di OpenStreetMap, senza nulla che ti identifichi.
      </p>

      <h2>Servizi esterni</h2>
      <p>Come per ogni richiesta web, questi servizi ricevono il tuo indirizzo IP:</p>
      <ul>
        <li>GitHub Pages, che ospita il sito e registra gli indirizzi IP per motivi di sicurezza;</li>
        <li>OpenFreeMap, per lo sfondo della mappa (OpenStreetMap, se il primo non risponde);</li>
        <li>
          Nominatim (OpenStreetMap Foundation), solo quando chiedi di cercare fra tutti gli
          indirizzi: riceve il testo cercato. I suggerimenti mentre scrivi restano sul dispositivo;
        </li>
        <li>
          Valhalla (FOSSGIS, per OpenStreetMap), per il tratto a piedi: riceve i due punti da
          collegare;
        </li>
        <li>Open-Meteo, per meteo e qualità dell’aria.</li>
      </ul>
      <p>
        Se un servizio non risponde, la ricerca continua sui dati del progetto e il collegamento a
        piedi viene indicato in linea d’aria.
      </p>

      <h2>Memoria del browser</h2>
      <p>
        Il browser conserva i file del sito e i dati della rete, per farli funzionare anche senza
        connessione; fra questi, la voce che legge i percorsi scelti. Ricorda anche se hai spento la
        voce. Le segnalazioni che scrivi restano solo sul tuo dispositivo, finché non le esporti
        tu. Per cancellare tutto basta svuotare i dati del sito.
      </p>
    </DocumentPage>
  );
}

function DataDates({ dates }: { dates: LayerDates }): JSX.Element {
  return (
    <>
      <h2>A quando sono aggiornati i dati</h2>
      <ul>
        <li>
          Linee: {formatDate(dates.linee)}, sulla mappa del Comune del 2024. I tratti allora in
          progetto potrebbero essere già aperti.
        </li>
        <li>Strade: {formatDate(dates.strade)}.</li>
        <li>Fontanelle, officine, parcheggi e noleggi: {formatDate(dates.servizi)}.</li>
        <li>Ostacoli: {formatDate(dates.ostacoli)}.</li>
        <li>Parchi e belvedere: {formatDate(dates.svago)}.</li>
      </ul>
    </>
  );
}

function Figure({ value, label }: { value: string; label: string }): JSX.Element {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function ReportSection(): JSX.Element | null {
  // Senza un canale configurato non c'e' niente da proporre.
  if (!REPORT_ISSUE_URL) return null;

  return (
    <>
      <h2>Segnala un errore nei dati</h2>
      <p>
        Percorso interrotto, ostacolo mancante, fontanella guasta: descrivi il problema e, se puoi,
        indica il punto. Non servono dati personali.
      </p>
      <p>
        <a className="btn btn--ghost" href={REPORT_ISSUE_URL} target="_blank" rel="noopener noreferrer">
          <Icon name="warning" size={18} /> Apri il modulo di segnalazione
        </a>
      </p>
    </>
  );
}
