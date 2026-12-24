/** Componenti di interfaccia riutilizzabili. */
import type { ReactNode } from 'react';

import { NOT_AVAILABLE } from '../../config';
import type { IconName } from '../../config/icons';
import { lineStyle } from '../../config/lineStyle';
import { Icon } from './Icon';

export { Icon };

export interface LineBadgeProps {
  id: string;
  size?: 'sm' | 'md' | 'lg';
}

/** Sigla della linea: stesso colore e stessa forma su schema, mappa ed elenchi. */
export function LineBadge({ id, size = 'md' }: LineBadgeProps): JSX.Element {
  const { color, ink } = lineStyle(id);
  return (
    <span
      className={`line-badge line-badge--${size}`}
      style={{ background: color, color: ink }}
      role="img"
      aria-label={`Linea ${id}`}
    >
      {id}
    </span>
  );
}

export interface NoticeProps {
  variant?: 'info' | 'warning' | 'danger';
  icon?: IconName;
  children: ReactNode;
}

const NOTICE_ICON = { info: 'info', warning: 'warning', danger: 'octagon-x' } as const;

export function Notice({ variant = 'info', icon, children }: NoticeProps): JSX.Element {
  return (
    <div className={`notice notice--${variant}`} role={variant === 'danger' ? 'alert' : 'status'}>
      <Icon name={icon ?? NOTICE_ICON[variant]} />
      <div>{children}</div>
    </div>
  );
}

/** Valore che può mancare nel dataset: mai "undefined" a schermo. */
export function Value({ children }: { children: ReactNode }): JSX.Element {
  const isEmpty =
    children === null ||
    children === undefined ||
    children === '' ||
    (typeof children === 'number' && !Number.isFinite(children));
  if (isEmpty) return <span className="muted">{NOT_AVAILABLE}</span>;
  return <>{children}</>;
}

export function Spinner({ label }: { label: string }): JSX.Element {
  return (
    <div className="spinner" role="status" aria-live="polite">
      <span className="spinner__wheel" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function EstimateChip(): JSX.Element {
  return (
    <span className="chip" title="I tempi sono stimati a velocità media costante, non misurati">
      tempo stimato
    </span>
  );
}
