import type { HTMLAttributes } from 'react';

export interface PanelProps extends HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'aside';
  /** A lighter surface, for a panel inside a panel. */
  raised?: boolean;
}

/** The surface for lobby blocks, settings, scoreboards and modal bodies. */
export function Panel({
  as: Tag = 'section',
  raised = false,
  className = '',
  ...props
}: PanelProps) {
  return (
    <Tag
      className={`rounded-2xl border border-panel-border p-4 ${raised ? 'bg-panel-raised' : 'bg-panel'} ${className}`}
      {...props}
    />
  );
}
