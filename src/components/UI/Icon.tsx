import { createElement } from 'react';

import { ICONS, type IconName } from '../../config/icons';

export interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

/** Icona decorativa: il significato sta sempre nel testo o nell'etichetta accanto. */
export function Icon({ name, size = 20, className }: IconProps): JSX.Element {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name].map(([tag, attributes], index) => createElement(tag, { ...attributes, key: index }))}
    </svg>
  );
}
