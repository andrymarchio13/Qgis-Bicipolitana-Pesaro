/** Pannello "Mostra sulla mappa". */
import type { IconName } from '../../config/icons';
import { Icon } from '../UI';
import { useAppStore, type LayerVisibility } from '../../store/useAppStore';

const ROWS: { key: keyof LayerVisibility; label: string; icon: IconName }[] = [
  { key: 'linee', label: 'Linee Bicipolitana', icon: 'route' },
  { key: 'ciclabili', label: 'Altre piste ciclabili (OSM)', icon: 'bike' },
  { key: 'servizi', label: 'Servizi', icon: 'layers' },
  { key: 'fontanelle', label: 'Fontanelle', icon: 'droplet' },
  { key: 'parcheggi', label: 'Parcheggi bici', icon: 'parking' },
  { key: 'officine', label: 'Officine e negozi', icon: 'wrench' },
  { key: 'noleggio', label: 'Noleggio', icon: 'key' },
  { key: 'parchi', label: 'Parchi e aree picnic', icon: 'trees' },
  { key: 'belvedere', label: 'Belvedere', icon: 'eye' },
  { key: 'ostacoli', label: 'Ostacoli', icon: 'fence' },
  { key: 'segnalazioni', label: 'Le mie segnalazioni', icon: 'pin' },
];

export function FiltersPanel(): JSX.Element {
  const layers = useAppStore((s) => s.layers);
  const toggleLayer = useAppStore((s) => s.toggleLayer);
  const onlyAlongRoute = useAppStore((s) => s.onlyAlongRoute);
  const toggleOnlyAlongRoute = useAppStore((s) => s.toggleOnlyAlongRoute);
  const hasRoute = useAppStore((s) => s.routes.length > 0);

  return (
    <section className="panel-section">
      <h2 className="panel-title">Mostra sulla mappa</h2>
      <div>
        {ROWS.map((row) => (
          <label key={row.key} className="toggle-row">
            <input
              type="checkbox"
              checked={layers[row.key]}
              onChange={() => toggleLayer(row.key)}
            />
            <Icon name={row.icon} size={18} />
            <span>{row.label}</span>
          </label>
        ))}
      </div>

      {/*
        Filtro trasversale: non accende o spegne una categoria, restringe
        tutte quelle accese a cio' che si incontra davvero. Resta visibile
        anche senza percorso, spiegando che serve un percorso per agire:
        nasconderlo lo renderebbe una funzione che nessuno scopre.
      */}
      <label className="toggle-row toggle-row--separated">
        <input
          type="checkbox"
          checked={onlyAlongRoute}
          onChange={toggleOnlyAlongRoute}
          disabled={!hasRoute}
        />
        <Icon name="navigation" size={18} />
        <span>
          Solo lungo il percorso
          <small className="toggle-row__hint">
            {hasRoute
              ? 'Nasconde i punti a più di 200 m dal percorso scelto'
              : 'Disponibile quando hai calcolato un percorso'}
          </small>
        </span>
      </label>
    </section>
  );
}
