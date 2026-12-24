import { NavLink } from 'react-router-dom';

import type { IconName } from '../../config/icons';
import { Icon } from '../UI';

const NAV: readonly { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Rete', icon: 'route', end: true },
  { to: '/percorso', label: 'Percorso', icon: 'navigation' },
  { to: '/servizi', label: 'Servizi', icon: 'droplet' },
  { to: '/info', label: 'Progetto', icon: 'info' },
];

/** Il marchio e' un interscambio: due linee che si incontrano in una fermata. */
export function BrandMark(): JSX.Element {
  return (
    <svg className="brand__mark" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M4 14H20L34 28V44" stroke="#34c0fa" strokeWidth="7" strokeLinejoin="round" />
      <path d="M4 34H20L34 20V4" stroke="#ffd327" strokeWidth="7" strokeLinejoin="round" />
      <circle cx="27" cy="24" r="8.5" fill="#fff" stroke="currentColor" strokeWidth="4.5" />
    </svg>
  );
}

export function SiteHeader(): JSX.Element {
  return (
    <header className="site-header">
      <NavLink to="/" className="brand">
        <BrandMark />
        <span className="brand__name">Bicipolitana di Pesaro</span>
      </NavLink>
      <nav className="site-nav" aria-label="Navigazione principale">
        {NAV.map(({ to, label, icon, end }) => (
          <NavLink key={to} to={to} end={end}>
            <Icon name={icon} className="site-nav__icon" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
