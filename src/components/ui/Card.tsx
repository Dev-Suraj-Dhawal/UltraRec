import type { HTMLAttributes } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  interactive?: boolean;
  selected?: boolean;
  loading?: boolean;
}

export function Card({
  elevated = false,
  interactive = false,
  selected = false,
  loading = false,
  className = '',
  children,
  ...rest
}: CardProps) {
  const classes = [
    'ui-card',
    elevated ? 'ui-card-elevated' : '',
    interactive ? 'ui-card-interactive ui-focusable' : '',
    selected ? 'ui-card-selected' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (loading) {
    return (
      <div className={`${classes} ui-card-skeleton`} aria-busy="true" {...rest}>
        <div className="ui-skeleton" style={{ height: 14, width: '45%' }} />
        <div className="ui-skeleton" style={{ height: 12, width: '80%' }} />
      </div>
    );
  }

  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
