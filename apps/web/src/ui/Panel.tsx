import type { HTMLAttributes } from 'react';

export interface PanelProps extends HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'aside';
  /** A lighter surface, for a panel inside a panel. */
  raised?: boolean;
  /** Translucent glass with a thin gold border, for cards on the lounge background. */
  glass?: boolean;
}

/** The surface for lobby blocks, settings, scoreboards and modal bodies. */
export function Panel({
  as: Tag = 'section',
  raised = false,
  glass = false,
  className = '',
  ...props
}: PanelProps) {
  const surface = glass
    ? 'glass'
    : `border border-panel-border ${raised ? 'bg-panel-raised' : 'bg-panel'}`;
  return <Tag className={`rounded-2xl p-4 ${surface} ${className}`} {...props} />;
}
