import React from 'react';
import { cn } from '../../lib/cn';

export type Tone = 'neutral' | 'ok' | 'warning' | 'danger' | 'info';

const toneClass: Record<Tone, string> = {
  neutral: 'border-status-neutral-line bg-status-neutral-soft text-status-neutral',
  ok: 'border-status-ok-line bg-status-ok-soft text-status-ok',
  warning: 'border-status-warning-line bg-status-warning-soft text-status-warning',
  danger: 'border-status-danger-line bg-status-danger-soft text-status-danger',
  info: 'border-status-info-line bg-status-info-soft text-status-info',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  /** Small dot before the text; colour always comes with the text. */
  dot?: boolean;
}

export const Badge = ({ tone = 'neutral', dot = false, className, children, ...props }: BadgeProps) => (
  <span
    className={cn(
      'inline-flex h-6 items-center gap-1.5 rounded-md border px-2 text-xs font-medium whitespace-nowrap',
      toneClass[tone],
      className,
    )}
    {...props}
  >
    {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
    {children}
  </span>
);
