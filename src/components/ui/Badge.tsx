import type { HTMLAttributes } from 'react';

export type BadgeVariant = 'neutral' | 'accent' | 'live' | 'warn' | 'ok';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

export function Badge({
  variant = 'neutral',
  dot = false,
  className = '',
  children,
  ...rest
}: BadgeProps) {
  return (
    <span className={['ui-badge', `ui-badge-${variant}`, className].filter(Boolean).join(' ')} {...rest}>
      {dot && <span className="ui-badge-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}
